"""Portable references. An import can never publish data or claim someone else's IDs."""

from collections import defaultdict
from datetime import datetime
from typing import Literal
from uuid import UUID, uuid4

from sqlalchemy import select

from app.models import (
    Assertion,
    AssertionVersion,
    AuditEvent,
    ChemicalProfile,
    ClaimTag,
    Origin,
    OriginSlot,
    Source,
    SourceVersion,
    SourceWithdrawal,
    Strain,
    StrainAssertion,
)
from app.profile_schemas import ProfileRead
from app.services import collection, provenance
from app.services.assertions import assertion_query, assertion_read
from app.services.chemical_profiles import insert_revision
from app.services.chemical_profiles import query as profile_query
from app.services.chemical_profiles import read as read_profile
from app.services.sources import source_query, source_read
from app.source_schemas import AssertionRead, Input, SourceRead


class Assignment(Input):
    strain_id: UUID
    assertion_id: UUID


class Event(Input):
    object_id: UUID
    strain_id: UUID | None
    action: Literal["source", "assertion", "link", "unlink", "profile", "profile_remove"]
    version: int
    created_at: datetime


class Archive(Input):
    sources: list[SourceRead]
    assertions: list[AssertionRead]
    links: list[Assignment]
    events: list[Event]
    profiles: list[ProfileRead]
    origins: list[provenance.Record]
    inventory: collection.Archive


async def export_sources(db, user):
    statements = [assertion_read(row) for row in await db.execute(assertion_query(user, history=True))]
    profiles = [read_profile(row) for row in await db.execute(profile_query(user, history=True))]
    refs = {a.source_id for a in statements} | {p.source_id for p in profiles}
    inventory = await collection.read(db, user)
    refs.update(row.source_id for row in [*inventory.objects, *inventory.observations] if row.source_id)
    query = source_query(user).where((Source.user_id == user.id) | Source.id.in_(refs))
    sources = [source_read(row) for row in await db.execute(query)]
    refs.update(s.id for s in sources)
    ids = {a.id for a in statements}
    profile_ids = {p.id for p in profiles}
    links = await db.scalars(
        select(StrainAssertion)
        .join(Strain)
        .where(
            StrainAssertion.user_id == user.id,
            Strain.user_id == user.id,
            StrainAssertion.assertion_id.in_(ids),
        )
    )
    events = await db.scalars(
        select(AuditEvent).where(
            AuditEvent.user_id == user.id, AuditEvent.object_id.in_(ids | refs | profile_ids)
        )
    )
    return Archive(
        inventory=inventory,
        origins=[provenance.record(row) for row in await db.execute(provenance.query(user))],
        profiles=profiles,
        sources=sources,
        assertions=statements,
        links=[Assignment.model_validate(v, from_attributes=True) for v in links],
        events=[Event.model_validate(v, from_attributes=True) for v in events],
    ).model_dump(mode="json")


def groups(rows):
    by_id = defaultdict(list)
    for row in sorted(rows, key=lambda x: x.version):
        versions = by_id[row.id]
        if row.version != len(versions) + 1:
            raise ValueError("Invalid version chain")
        versions.append(row)
    return by_id


def validate_archive(payload):
    references = payload["references"]
    if payload["version"] == 2:
        if "profiles" in references:
            raise ValueError("Unexpected profile section")
        references = {**references, "profiles": []}
    if payload["version"] < 5:
        if references.get("origins"):
            raise ValueError("Unexpected provenance")
        references = {**references, "origins": []}
    if payload["version"] < 6:
        if references.get("inventory", {}).get("objects") or references.get("inventory", {}).get(
            "observations"
        ):
            raise ValueError("Unexpected collection")
        references = {**references, "inventory": {"objects": [], "observations": []}}
    archive = Archive.model_validate(references)
    sources = groups(archive.sources)
    collection.validate_backup(archive.inventory, payload, sources)
    statements = groups(archive.assertions)
    strains = {UUID(s["id"]) for s in payload["strains"]}
    for versions in sources.values():
        if len({(s.visibility, s.withdrawn_at) for s in versions}) != 1:
            raise ValueError("Mixed visibility")
    for versions in statements.values():
        if len({a.source_id for a in versions}) != 1:
            raise ValueError("Mixed references")
        for a in versions:
            if not 1 <= a.source_version <= len(sources.get(a.source_id, [])):
                raise ValueError("Missing version")
            if a.effect and sources[a.source_id][a.source_version - 1].source_type not in (
                "manufacturer",
                "user_assertion",
            ):
                raise ValueError("Invalid tagged source")
    edges = defaultdict(list)
    keys = set()
    for o in archive.origins:
        if (
            o.id in keys
            or o.strain_id not in strains
            or o.assertion_version > len(statements.get(o.assertion_id, []))
        ):
            raise ValueError("Invalid origin")
        keys.add(o.id)
        for i, r in enumerate(o.reviews, 1):
            if r.expected_version != i or (r.decision == "withdrawn" and i != len(o.reviews)):
                raise ValueError("Invalid review history")
        for slot in o.parents:
            if slot.id in keys or (slot.strain_id and slot.strain_id not in strains):
                raise ValueError("Invalid parent")
            keys.add(slot.id)
            if not o.withdrawn:
                edges[o.hypothesis].append((o.strain_id, slot.strain_id))
    for group in edges.values():
        provenance.validate_graph(group)
    profiles = groups(archive.profiles)
    for versions in profiles.values():
        for v in versions:
            if (
                v.strain_id not in strains
                or v.strain_id != versions[0].strain_id
                or (v.removed and v != versions[-1])
            ):
                raise ValueError("Invalid profile history")
            if v.source_version > len(sources.get(v.source_id, [])):
                raise ValueError("Unknown profile source")
            v.check_source(sources[v.source_id][v.source_version - 1].source_type)
    seen = set()
    for link in archive.links:
        pair = (link.strain_id, link.assertion_id)
        if pair in seen or link.strain_id not in strains or link.assertion_id not in statements:
            raise ValueError("Invalid assignment")
        seen.add(pair)
    for e in archive.events:
        table = (
            profiles if e.action.startswith("profile") else sources if e.action == "source" else statements
        )
        if not 1 <= e.version <= len(table.get(e.object_id, [])):
            raise ValueError("Invalid event")
    return archive


async def restore_sources(db, user, archive, maps):
    strain_map = maps["strains"]
    sources, statements, revisions = {}, {}, {}
    for key, versions in groups(archive.sources).items():
        # Reuse an existing curated reference only when all archived versions match.
        if versions[0].visibility == "public":
            query = source_query(user).where(Source.id == key, Source.user_id.is_(None))
            existing = {v.version: (source_read((s, v)), v.id) for s, v in await db.execute(query)}
            if all(
                v.version in existing
                and (not v.withdrawn_at or existing[v.version][0].withdrawn_at)
                and existing[v.version][0].model_copy(update={"withdrawn_at": v.withdrawn_at}) == v
                for v in versions
            ):
                sources[key] = key
                for v in versions:
                    revisions[key, v.version] = existing[v.version][1]
                continue
        sources[key] = uuid4()
        db.add(Source(id=sources[key], user_id=user.id, version=len(versions)))
        await db.flush()
        if versions[0].withdrawn_at:
            db.add(SourceWithdrawal(source_id=sources[key], withdrawn_at=versions[0].withdrawn_at))
        for v in versions:
            revisions[key, v.version] = uuid4()
            data = v.model_dump(exclude={"id", "visibility", "url", "withdrawn_at"})
            db.add(
                SourceVersion(
                    id=revisions[key, v.version],
                    source_id=sources[key],
                    url=str(v.url) if v.url else None,
                    **data,
                )
            )
    await db.flush()
    await collection.restore(db, user, archive.inventory, maps, revisions)
    assertion_versions = {}
    for key, versions in groups(archive.assertions).items():
        statements[key] = uuid4()
        db.add(Assertion(id=statements[key], user_id=user.id, version=len(versions)))
        await db.flush()
        for v in versions:
            assertion_versions[key, v.version] = uuid4()
            db.add(
                AssertionVersion(
                    id=assertion_versions[key, v.version],
                    assertion_id=statements[key],
                    tag=ClaimTag(effect=v.effect, polarity=v.polarity) if v.effect else None,
                    version=v.version,
                    source_version_id=revisions[v.source_id, v.source_version],
                    raw_statement=v.raw_statement,
                    locator=v.locator,
                    created_at=v.created_at,
                )
            )
    await db.flush()
    for o in archive.origins:
        db.add(
            Origin(
                user_id=user.id,
                strain_id=strain_map[str(o.strain_id)],
                revision_id=assertion_versions[o.assertion_id, o.assertion_version],
                created_at=o.created_at,
                hypothesis=o.hypothesis,
                comment=o.comment,
                period=o.period,
                withdrawn=o.withdrawn,
                reviews=[r.model_dump(mode="json") for r in o.reviews],
                parents=[
                    OriginSlot(
                        position=i,
                        strain_id=strain_map[str(slot.strain_id)] if slot.strain_id else None,
                        external=slot.external,
                        role=slot.role,
                    )
                    for i, slot in enumerate(o.parents)
                ],
            )
        )
    for link in archive.links:
        db.add(
            StrainAssertion(
                user_id=user.id,
                strain_id=strain_map[str(link.strain_id)],
                assertion_id=statements[link.assertion_id],
            )
        )
    profiles = {}
    for key, versions in groups(archive.profiles).items():
        head = ChemicalProfile(
            user_id=user.id, strain_id=strain_map[str(versions[0].strain_id)], version=len(versions)
        )
        db.add(head)
        await db.flush()
        profiles[key] = head.id
        for v in versions:
            await insert_revision(
                db, head, revisions[v.source_id, v.source_version], v, v.version, v.removed, v.created_at
            )
    for e in archive.events:
        table = (
            profiles if e.action.startswith("profile") else sources if e.action == "source" else statements
        )
        db.add(
            AuditEvent(
                user_id=user.id,
                object_id=table[e.object_id],
                action=e.action,
                strain_id=strain_map.get(str(e.strain_id)),
                version=e.version,
                created_at=e.created_at,
            )
        )
    await db.flush()
    return {
        "collection_objects": len(archive.inventory.objects),
        "observations": len(archive.inventory.observations),
        "origins": len(archive.origins),
        "chemical_profiles": len(profiles),
        "sources": len(sources),
        "assertions": len(statements),
        "strain_assertions": len(archive.links),
    }
