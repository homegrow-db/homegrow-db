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
    Source,
    SourceVersion,
    Strain,
    StrainAssertion,
)
from app.services.assertions import assertion_query, assertion_read
from app.services.sources import source_query, source_read
from app.source_schemas import AssertionRead, Input, SourceRead


class Assignment(Input):
    strain_id: UUID
    assertion_id: UUID


class Event(Input):
    object_id: UUID
    strain_id: UUID | None
    action: Literal["source", "assertion", "link", "unlink"]
    version: int
    created_at: datetime


class Archive(Input):
    sources: list[SourceRead]
    assertions: list[AssertionRead]
    links: list[Assignment]
    events: list[Event]


async def export_sources(db, user):
    statements = [assertion_read(row) for row in await db.execute(assertion_query(user, history=True))]
    refs = {a.source_id for a in statements}
    query = source_query(user).where((Source.user_id == user.id) | Source.id.in_(refs))
    sources = [source_read(row) for row in await db.execute(query)]
    refs.update(s.id for s in sources)
    ids = {a.id for a in statements}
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
        select(AuditEvent).where(AuditEvent.user_id == user.id, AuditEvent.object_id.in_(ids | refs))
    )
    return Archive(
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
    archive = Archive.model_validate(payload["references"])
    sources = groups(archive.sources)
    statements = groups(archive.assertions)
    strains = {UUID(s["id"]) for s in payload["strains"]}
    for versions in sources.values():
        if len({s.visibility for s in versions}) != 1:
            raise ValueError("Mixed visibility")
    for versions in statements.values():
        if len({a.source_id for a in versions}) != 1:
            raise ValueError("Mixed references")
        for a in versions:
            if not 1 <= a.source_version <= len(sources.get(a.source_id, [])):
                raise ValueError("Missing version")
    seen = set()
    for link in archive.links:
        pair = (link.strain_id, link.assertion_id)
        if pair in seen or link.strain_id not in strains or link.assertion_id not in statements:
            raise ValueError("Invalid assignment")
        seen.add(pair)
    for e in archive.events:
        table = sources if e.action == "source" else statements
        if not 1 <= e.version <= len(table.get(e.object_id, [])):
            raise ValueError("Invalid event")
    return archive


async def restore_sources(db, user, archive, strain_map):
    sources, statements, revisions = {}, {}, {}
    for key, versions in groups(archive.sources).items():
        # Reuse an existing curated reference only when all archived versions match.
        if versions[0].visibility == "public":
            query = source_query(user).where(Source.id == key, Source.user_id.is_(None))
            existing = {v.version: (source_read((s, v)), v.id) for s, v in await db.execute(query)}
            if all(v.version in existing and existing[v.version][0] == v for v in versions):
                sources[key] = key
                for v in versions:
                    revisions[key, v.version] = existing[v.version][1]
                continue
        sources[key] = uuid4()
        db.add(Source(id=sources[key], user_id=user.id, version=len(versions)))
        await db.flush()
        for v in versions:
            revisions[key, v.version] = uuid4()
            data = v.model_dump(exclude={"id", "visibility", "url"})
            db.add(
                SourceVersion(
                    id=revisions[key, v.version],
                    source_id=sources[key],
                    url=str(v.url) if v.url else None,
                    **data,
                )
            )
    await db.flush()
    for key, versions in groups(archive.assertions).items():
        statements[key] = uuid4()
        db.add(Assertion(id=statements[key], user_id=user.id, version=len(versions)))
        await db.flush()
        for v in versions:
            db.add(
                AssertionVersion(
                    assertion_id=statements[key],
                    version=v.version,
                    source_version_id=revisions[v.source_id, v.source_version],
                    raw_statement=v.raw_statement,
                    locator=v.locator,
                    created_at=v.created_at,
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
    for e in archive.events:
        table = sources if e.action == "source" else statements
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
        "sources": len(sources),
        "assertions": len(statements),
        "strain_assertions": len(archive.links),
    }
