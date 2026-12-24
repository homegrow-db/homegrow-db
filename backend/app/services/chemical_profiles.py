from datetime import date
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    AnalyteDefinition,
    Compound,
    Seed,
    Source,
    SourceVersion,
    Strain,
    User,
)
from app.models import ChemicalProfile as Profile
from app.models import ProfileRevision as Revision
from app.models import ProfileValue as Value
from app.profile_schemas import (
    POSITIVE,
    Basis,
    Finding,
    ProfileInput,
    ProfileRead,
    Scope,
    State,
    Unit,
    quantity_key,
)
from app.services.assertions import check_strain
from app.services.sources import advance, audit, one, source_row, visible
from app.source_schemas import Kind


def query(user, history=False):
    stmt = (
        select(Profile, Revision, SourceVersion)
        .join(Revision, Revision.profile_id == Profile.id)
        .join(SourceVersion, SourceVersion.id == Revision.source_version_id)
        .join(Source, Source.id == SourceVersion.source_id)
        .join(Strain, Strain.id == Profile.strain_id)
        .where(Profile.user_id == user.id, Strain.user_id == user.id, visible(user))
    )
    return stmt if history else stmt.where(Profile.version == Revision.version, Revision.removed.is_(False))


def read(row):
    head, rev, source = row
    values = []
    for val in rev.values:
        if val.definition and val.definition.revision_id != rev.id:
            raise HTTPException(404, "Unknown analyte")
        values.append(
            Finding(
                analyte=val.definition.name if val.definition else None,
                **{k: getattr(val, k) for k in Finding.model_fields if k != "analyte"},
            )
        )
    return ProfileRead(
        id=head.id,
        strain_id=head.strain_id,
        version=rev.version,
        created_at=rev.created_at,
        source_id=source.source_id,
        source_version=source.version,
        source_title=source.title,
        source_kind=source.source_type,
        removed=rev.removed,
        values=values,
        **{
            k: getattr(rev, k)
            for k in ProfileInput.model_fields
            if k not in ("source_id", "source_version", "values")
        },
    )


async def insert_revision(db, head, source_key, data, version, removed=False, created_at=None):
    fields = data.model_dump(
        include=set(ProfileInput.model_fields) - {"source_id", "source_version", "values"}
    )
    rev = Revision(
        profile_id=head.id, source_version_id=source_key, version=version, removed=removed, **fields
    )
    if created_at:
        rev.created_at = created_at
    db.add(rev)
    await db.flush()
    for pos, v in enumerate(data.values):
        definition = AnalyteDefinition(name=v.analyte, revision_id=rev.id) if v.analyte else None
        db.add(
            Value(
                revision_id=rev.id,
                position=pos,
                definition=definition,
                value_key=quantity_key(v.value) if v.value else None,
                **v.model_dump(exclude={"analyte"}),
            )
        )
    await db.flush()


async def write(db, user, strain_id, data=None, key=None, expected=None):
    await check_strain(db, user, strain_id)
    removed = data is None
    if key:
        row = await one(db, query(user).where(Profile.strain_id == strain_id, Profile.id == key))
        head = row[0]
        if removed:
            data = read(row)
    owner, source = await source_row(db, user, data.source_id, data.source_version)
    if owner.withdrawal and not removed:
        raise HTTPException(422, "Withdrawn source")
    try:
        data.check_source(source.source_type)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    ids = {v.compound_id for v in data.values if v.compound_id}
    if ids and set(await db.scalars(select(Compound.id).where(Compound.id.in_(ids)))) != ids:
        raise HTTPException(404, "Unknown compound")
    if key:
        await advance(db, head, expected)
    else:
        head = Profile(user_id=user.id, strain_id=strain_id)
        db.add(head)
        await db.flush()
    await insert_revision(db, head, source.id, data, head.version, removed)
    audit(db, user, "profile_remove" if removed else "profile", head.id, head.version, strain_id)
    await db.flush()
    if not removed:
        return read(await one(db, query(user).where(Profile.id == head.id)))


async def filter_strains(
    db: AsyncSession,
    user: User,
    *,
    ids: list[UUID],
    match: Literal["all", "any"],
    family: bool,
    scope: Scope | None,
    source_kind: Kind | None,
    source_id: UUID | None,
    state: State | None,
    since: date | None,
    missing: bool,
    stock: bool,
    minimum: str | None,
    maximum: str | None,
    unit: Unit | None,
    basis: Basis | None,
    matrix: str | None,
):
    """Apply identical predicates to the result page and total. Never pool separate samples."""
    clauses = []
    if stock:
        clauses.append(
            select(Seed.id)
            .where(Seed.user_id == user.id, Seed.strain_id == Strain.id, Seed.quantity > 0)
            .exists()
        )
    ranged = minimum is not None or maximum is not None
    if not any(
        (ids, scope, source_kind, source_id, state, since, missing, ranged, unit, basis, matrix, family)
    ):
        return clauses
    stmt = query(user).where(~Source.withdrawal.has()).with_only_columns(Profile.strain_id, maintain_column_froms=True).correlate(None)
    if missing:
        if any((ids, scope, source_kind, source_id, state, since, ranged, unit, basis, matrix, family)):
            raise HTTPException(422, "Missing profiles conflicts with profile filters")
        return clauses + [~Strain.id.in_(stmt)]
    if ids and set(await db.scalars(select(Compound.id).where(Compound.id.in_(ids)))) != set(ids):
        raise HTTPException(422, "Unknown compound")
    if family and not ids:
        raise HTTPException(422, "Select a compound family")
    if ranged and (
        len(ids) != 1
        or family
        or not unit
        or not matrix
        or not matrix.strip()
        or basis in (None, "unknown")
        or state not in (None, "quantified")
    ):
        raise HTTPException(422, "Range requires one exact compound, unit, matrix and comparable basis")
    if minimum and maximum and quantity_key(minimum) > quantity_key(maximum):
        raise HTTPException(422, "Invalid range")
    stmt = stmt.join(Value, Value.revision_id == Revision.id)
    for col, val in [
        (Revision.scope, scope),
        (SourceVersion.source_type, source_kind),
        (Source.id, source_id),
        (Value.result_state, state),
        (Value.unit, unit),
        (Revision.basis, basis),
        (Revision.matrix, matrix),
    ]:
        if val is not None:
            stmt = stmt.where(col == val)
    if since:
        stmt = stmt.where(Revision.profile_date >= since)
    if ranged:
        stmt = stmt.where(Value.result_state == "quantified")
        if minimum:
            stmt = stmt.where(Value.value_key >= quantity_key(minimum))
        if maximum:
            stmt = stmt.where(Value.value_key <= quantity_key(maximum))
    if ids:
        if not state:
            stmt = stmt.where(Value.result_state.in_(POSITIVE))
        identity = Value.compound_id
        if family:
            stmt = stmt.join(Compound, Compound.id == Value.compound_id)
            identity = func.coalesce(Compound.parent_compound_id, Compound.id)
            ids = (
                select(func.coalesce(Compound.parent_compound_id, Compound.id))
                .where(Compound.id.in_(ids))
                .correlate(None)
            )
            required = select(func.count(func.distinct(ids.subquery().c[0]))).scalar_subquery()
        else:
            required = len(set(ids))
        stmt = stmt.where(identity.in_(ids))
        if match == "all":
            stmt = stmt.group_by(Profile.strain_id, Profile.id).having(
                func.count(func.distinct(identity)) == required
            )
    return clauses + [Strain.id.in_(stmt)]
