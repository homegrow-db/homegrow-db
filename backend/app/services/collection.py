"""Private collection inventory references. Quantities remain exclusively in seeds."""

import re
from datetime import date, datetime
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import Field, field_validator, model_validator
from sqlalchemy import select

from app.models import CollectionObject as Item
from app.models import Grow, Observation, Seed, Source, SourceVersion
from app.services.assertions import check_strain
from app.services.provenance import lock
from app.services.sources import source_row, visible
from app.source_schemas import Input, Statement, Title, Version

PARENT = {"accession": None, "lot": "accession", "specimen": "lot"}


class Citation(Input):
    source_id: UUID | None = None
    source_version: Version | None = None
    notes: Statement | None = None

    @model_validator(mode="after")
    def pair(self):
        if bool(self.source_id) != bool(self.source_version):
            raise ValueError("Incomplete source")
        return self

    @field_validator("observed", "acquired", check_fields=False)
    @classmethod
    def precision(cls, v):
        if v is not None:
            if not re.fullmatch(r"[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?", v):
                raise ValueError("Use YYYY, YYYY-MM or YYYY-MM-DD")
            date.fromisoformat(v + {4: "-01-01", 7: "-01", 10: ""}[len(v)])
        return v


class ObjectInput(Citation):
    kind: Literal["accession", "lot", "specimen"]
    label: Title
    parent_id: UUID | None = None
    acquired: str | None = None
    seed_id: UUID | None = None
    grow_id: UUID | None = None

    @model_validator(mode="after")
    def kind_fields(self):
        if (
            bool(PARENT[self.kind]) != bool(self.parent_id)
            or (self.kind != "lot" and self.seed_id)
            or (self.kind != "specimen" and self.grow_id)
            or (self.kind == "specimen" and self.acquired)
        ):
            raise ValueError("Invalid collection level")
        return self


class ObservationInput(Citation):
    target_id: UUID
    trait: Title
    value_type: Literal["text", "number", "category", "missing"]
    value: Statement | None = None
    unit: Title | None = None
    vocabulary: list[Title] | None = Field(None, min_length=2, max_length=100)
    observed: str | None = None
    observer: Title | None = None
    method: Title
    basis: Literal["direct", "source"]

    @model_validator(mode="after")
    def typed_value(self):
        if (self.basis == "source" and not self.source_id) or (
            self.basis == "direct" and not self.observer
        ):
            raise ValueError("Missing source or observer")
        if (self.value_type == "missing") != (self.value is None):
            raise ValueError("Missing values must be explicit")
        if self.value_type == "number":
            if not self.unit or not re.fullmatch(r"[+-]?[0-9]{1,60}([.,][0-9]{1,60})?", self.value):
                raise ValueError("Decimal and unit required")
        elif self.unit:
            raise ValueError("Unexpected unit")
        if self.value_type == "category":
            if (
                not self.vocabulary
                or len(set(self.vocabulary)) != len(self.vocabulary)
                or self.value not in self.vocabulary
            ):
                raise ValueError("Invalid category")
        elif self.vocabulary:
            raise ValueError("Unexpected vocabulary")
        return self


class Metadata(Input):
    id: UUID
    created_at: datetime
    archived_at: datetime | None
    archive_reason: Statement | None
    source_title: str | None
    source_withdrawn: bool

    @model_validator(mode="after")
    def archive_pair(self):
        if bool(self.archived_at) != bool(self.archive_reason):
            raise ValueError("Invalid archive status")
        return self


class ObjectRead(Metadata, ObjectInput):
    strain_id: UUID


class ObservationRead(Metadata, ObservationInput):
    pass


class Archive(Input):
    objects: list[ObjectRead]
    observations: list[ObservationRead]


class Reason(Input):
    reason: Statement


def fields(data):
    return data.model_dump(exclude={"source_id", "source_version"})


async def read(db, user, strain_id=None):
    async def rows(model, schema):
        q = (
            select(model, SourceVersion, Source)
            .outerjoin(SourceVersion, SourceVersion.id == model.source_version_id)
            .outerjoin(Source, Source.id == SourceVersion.source_id)
            .where(model.user_id == user.id, visible(user))
            .order_by(model.created_at, model.id)
        )
        if model == Observation:
            q = q.join(Item, Item.id == Observation.target_id).where(Item.user_id == user.id)
        if strain_id:
            q = q.where(Item.strain_id == strain_id)
        return [
            schema(
                **{k: getattr(row, k) for k in schema.model_fields if hasattr(model, k)},
                source_id=v.source_id if v else None,
                source_version=v.version if v else None,
                source_title=v.title if v else None,
                source_withdrawn=bool(s and s.withdrawal),
            )
            for row, v, s in await db.execute(q)
        ]

    return Archive(
        objects=await rows(Item, ObjectRead), observations=await rows(Observation, ObservationRead)
    )


async def target(db, user, sid, key):
    obj = await db.scalar(
        select(Item).where(Item.user_id == user.id, Item.strain_id == sid, Item.id == key)
    )
    if not obj:
        raise HTTPException(404, "Unknown object")
    if obj.archived_at:
        raise HTTPException(409, "Archived object")
    return obj


async def create(db, user, sid, data):
    await lock(db, user)
    await check_strain(db, user, sid)
    version = None
    if data.source_id:
        src, version = await source_row(db, user, data.source_id, data.source_version)
        if src.withdrawal:
            raise HTTPException(409, "Withdrawn source")
    payload = dict(user_id=user.id, source_version_id=version.id if version else None, **fields(data))
    if isinstance(data, ObjectInput):
        if data.parent_id:
            parent = await target(db, user, sid, data.parent_id)
            if parent.kind != PARENT[data.kind]:
                raise HTTPException(422, "Invalid parent")
        for model, key in ((Seed, data.seed_id), (Grow, data.grow_id)):
            if key and not await db.scalar(
                select(model.id).where(model.id == key, model.user_id == user.id, model.strain_id == sid)
            ):
                raise HTTPException(404, "Unknown reference")
        if data.seed_id and await db.scalar(
            select(Item.id).where(
                Item.seed_id == data.seed_id, Item.user_id == user.id, Item.archived_at.is_(None)
            )
        ):
            raise HTTPException(409, "Seed already assigned")
        obj = Item(strain_id=sid, **payload)
        schema = ObjectRead
    else:
        await target(db, user, sid, data.target_id)
        obj = Observation(**payload)
        schema = ObservationRead
    db.add(obj)
    await db.flush()
    return schema(
        **data.model_dump(),
        id=obj.id,
        created_at=obj.created_at,
        archived_at=None,
        archive_reason=None,
        source_title=version.title if version else None,
        source_withdrawn=False,
        **({"strain_id": sid} if schema == ObjectRead else {}),
    )


async def archive(db, user, sid, key, reason, observation=False):
    await lock(db, user)
    if observation:
        obj = await db.scalar(
            select(Observation)
            .join(Item)
            .where(
                Observation.id == key,
                Observation.user_id == user.id,
                Item.user_id == user.id,
                Item.strain_id == sid,
                Observation.archived_at.is_(None),
            )
        )
        if not obj:
            raise HTTPException(404, "Unknown observation")
    else:
        obj = await target(db, user, sid, key)
        if await db.scalar(
            select(Item.id).where(
                Item.parent_id == key, Item.user_id == user.id, Item.archived_at.is_(None)
            )
        ):
            raise HTTPException(409, "Active children")
    obj.archive_reason = reason.reason
    obj.archived_at = datetime.utcnow()
    await db.flush()
    return await read(db, user, sid)


def validate_backup(archive, payload, sources):
    items = {o.id: o for o in archive.objects}
    if len(items) != len(archive.objects) or len({o.id for o in archive.observations}) != len(
        archive.observations
    ):
        raise ValueError("Duplicate collection identity")
    strains = {s["id"] for s in payload["strains"]}
    seeds = {s["id"]: s["strain_id"] for s in payload.get("seeds", [])}
    grows = {s["id"]: s["strain_id"] for s in payload.get("grows", [])}
    assigned = set()
    for row in [*archive.objects, *archive.observations]:
        if row.source_id and row.source_version > len(sources.get(row.source_id, [])):
            raise ValueError("Invalid collection source")
    for obj in archive.objects:
        sid = str(obj.strain_id)
        if (
            sid not in strains
            or (obj.seed_id and seeds.get(str(obj.seed_id)) != sid)
            or (obj.grow_id and grows.get(str(obj.grow_id)) != sid)
        ):
            raise ValueError("Invalid collection reference")
        if obj.seed_id and not obj.archived_at:
            if obj.seed_id in assigned:
                raise ValueError("Duplicate lot")
            assigned.add(obj.seed_id)
        if obj.parent_id:
            parent = items.get(obj.parent_id)
            if (
                not parent
                or parent.strain_id != obj.strain_id
                or parent.kind != PARENT[obj.kind]
                or (parent.archived_at and not obj.archived_at)
            ):
                raise ValueError("Invalid hierarchy")
    if any(v.target_id not in items for v in archive.observations):
        raise ValueError("Unknown observation target")


async def restore(db, user, archive, maps, revisions):
    ids = {}

    def values(row, schema):
        data = row.model_dump(
            include=set(schema.model_fields)
            - {"source_id", "source_version", "parent_id", "seed_id", "grow_id", "target_id"}
        )
        return dict(
            **data,
            user_id=user.id,
            source_version_id=revisions[row.source_id, row.source_version] if row.source_id else None,
            created_at=row.created_at,
            archived_at=row.archived_at,
            archive_reason=row.archive_reason,
        )

    for kind in PARENT:
        pending = {}
        for obj in archive.objects:
            if obj.kind != kind:
                continue
            row = Item(
                **values(obj, ObjectInput),
                strain_id=maps["strains"][str(obj.strain_id)],
                parent_id=ids.get(obj.parent_id),
                seed_id=maps["seeds"].get(str(obj.seed_id)),
                grow_id=maps["grows"].get(str(obj.grow_id)),
            )
            db.add(row)
            pending[obj.id] = row
        await db.flush()
        ids.update({key: v.id for key, v in pending.items()})
    for obs in archive.observations:
        db.add(Observation(**values(obs, ObservationInput), target_id=ids[obs.target_id]))
    await db.flush()


async def protect(db, user, kind, key):
    column = {"seed": Item.seed_id, "grow": Item.grow_id, "strain": Item.strain_id}[kind]
    q = select(Item.id).where(Item.user_id == user.id)
    if kind == "seed":
        # The legacy ORM also deletes grows associated with a deleted seed batch.
        q = q.where(
            (column == key)
            | Item.grow_id.in_(select(Grow.id).where(Grow.seed_id == key, Grow.user_id == user.id))
        )
    else:
        q = q.where(column == key)
    if await db.scalar(q.limit(1)):
        raise HTTPException(409, "Collection reference")


class SeedLink(Input):
    id: UUID
    quantity: int
    purchase_date: date | None
    source: str | None


class GrowLink(Input):
    id: UUID
    name: str
    start_date: date


class Links(Input):
    seeds: list[SeedLink]
    grows: list[GrowLink]


async def links(db, user, sid):
    seeds = await db.scalars(
        select(Seed)
        .where(Seed.user_id == user.id, Seed.strain_id == sid)
        .order_by(Seed.created_at, Seed.id)
    )
    grows = await db.scalars(
        select(Grow)
        .where(Grow.user_id == user.id, Grow.strain_id == sid)
        .order_by(Grow.start_date.desc(), Grow.id)
    )
    return Links(
        seeds=[SeedLink.model_validate(s, from_attributes=True) for s in seeds],
        grows=[GrowLink.model_validate(g, from_attributes=True) for g in grows],
    )


class SpecimenLink(Input):
    id: UUID
    label: str


async def specimens(db, user, sid, grow_id):
    await check_strain(db, user, sid)
    if not await db.scalar(
        select(Grow.id).where(Grow.user_id == user.id, Grow.strain_id == sid, Grow.id == grow_id)
    ):
        raise HTTPException(404, "Unknown grow")
    rows = await db.execute(
        select(Item.id, Item.label)
        .where(
            Item.user_id == user.id,
            Item.strain_id == sid,
            Item.kind == "specimen",
            Item.grow_id == grow_id,
            Item.archived_at.is_(None),
        )
        .order_by(Item.label, Item.id)
    )
    return [SpecimenLink(id=key, label=label) for key, label in rows]
