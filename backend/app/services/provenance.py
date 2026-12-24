"""Documentary relationships only. A hypothesis is a private, named set of claims."""

from datetime import datetime
from graphlib import CycleError, TopologicalSorter
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import Field, model_validator
from sqlalchemy import select, update

from app.models import AssertionVersion, Origin, OriginSlot, Source, Strain, User
from app.services.assertions import assertion_query, assertion_read, check_strain
from app.services.sources import one
from app.source_schemas import AssertionRead, Input, Kind, Statement, Title, Version


class Slot(Input):
    strain_id: UUID | None = None
    external: Title | None = None
    role: Title | None = None

    @model_validator(mode="after")
    def exclusive(self):
        if self.strain_id and self.external:
            raise ValueError("Choose either an external or a local reference")
        return self


class SlotRead(Slot):
    id: UUID


class Claim(Input):
    assertion_id: UUID
    assertion_version: Version
    hypothesis: Title
    period: Title | None = None
    comment: Statement | None = None
    parents: list[Slot] = Field(min_length=1, max_length=32)


class Review(Input):
    expected_version: Version
    decision: Literal["reviewed", "disputed", "withdrawn"]
    scope: Title
    reason: Statement


class Decision(Review):
    created_at: datetime


class Record(Claim):
    id: UUID
    strain_id: UUID
    created_at: datetime
    parents: list[SlotRead] = Field(min_length=1, max_length=32)
    reviews: list[Decision]

    @property
    def withdrawn(self):
        return bool(self.reviews and self.reviews[-1].decision == "withdrawn")


class Detail(Record):
    statement: AssertionRead
    source_withdrawn: bool
    source_kind: Kind


def query(user):
    return (
        assertion_query(user, history=True)
        .add_columns(Origin, Source)
        .join(Origin, Origin.revision_id == AssertionVersion.id)
        .where(Origin.user_id == user.id)
    )


def record(row):
    _, v, _, o, _ = row
    return Record(
        id=o.id,
        strain_id=o.strain_id,
        assertion_id=v.assertion_id,
        assertion_version=v.version,
        hypothesis=o.hypothesis,
        comment=o.comment,
        period=o.period,
        created_at=o.created_at,
        reviews=o.reviews,
        parents=[SlotRead.model_validate(p, from_attributes=True) for p in o.parents],
    )


def detail(row):
    return Detail(
        **record(row).model_dump(),
        statement=assertion_read(row[:3]),
        source_kind=row[2].source_type,
        source_withdrawn=bool(row[4].withdrawal),
    )


def validate_graph(edges):
    graph = TopologicalSorter()
    for child, parent in edges:
        if parent:
            graph.add(child, parent)
    graph.prepare()


async def lock(db, user):
    # Acquire SQLite's write lock (or the owner's row lock) before reading any edges.
    await db.execute(
        update(User)
        .where(User.id == user.id)
        .values(username=User.username)
        .execution_options(synchronize_session=False)
    )


async def create(db, user, strain_id, data):
    await lock(db, user)
    await check_strain(db, user, strain_id)
    ids = {p.strain_id for p in data.parents if p.strain_id}
    if (
        ids
        and set(await db.scalars(select(Strain.id).where(Strain.user_id == user.id, Strain.id.in_(ids))))
        != ids
    ):
        raise HTTPException(404, "Unknown reference")
    _, revision, _ = await one(
        db,
        assertion_query(user).where(
            AssertionVersion.assertion_id == data.assertion_id,
            AssertionVersion.version == data.assertion_version,
            ~Source.withdrawal.has(),
        ),
    )
    edges = (
        await db.execute(
            select(Origin.strain_id, OriginSlot.strain_id)
            .join(OriginSlot, OriginSlot.origin_id == Origin.id)
            .where(Origin.user_id == user.id, Origin.hypothesis == data.hypothesis, ~Origin.withdrawn)
        )
    ).all()
    try:
        validate_graph([*edges, *[(strain_id, p) for p in ids]])
    except CycleError as exc:
        raise HTTPException(409, "Provenance cycle") from exc
    obj = Origin(
        user_id=user.id,
        strain_id=strain_id,
        revision_id=revision.id,
        hypothesis=data.hypothesis,
        period=data.period,
        comment=data.comment,
        parents=[OriginSlot(position=i, **p.model_dump()) for i, p in enumerate(data.parents)],
    )
    db.add(obj)
    await db.flush()
    return detail(await one(db, query(user).where(Origin.id == obj.id)))


async def review(db, user, strain_id, key, data):
    await lock(db, user)
    row = await one(
        db,
        query(user)
        .where(Origin.id == key, Origin.strain_id == strain_id)
        .execution_options(populate_existing=True),
    )
    obj = row[3]
    if obj.withdrawn or data.expected_version != len(obj.reviews) + 1:
        raise HTTPException(409, "Version conflict")
    obj.reviews = [
        *obj.reviews,
        Decision(**data.model_dump(), created_at=datetime.utcnow()).model_dump(mode="json"),
    ]
    obj.withdrawn = data.decision == "withdrawn"
    await db.flush()
    return detail(row)
