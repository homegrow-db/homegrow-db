from uuid import UUID

from fastapi import APIRouter, HTTPException, Query

from app.models import Assertion, AssertionVersion, Source, StrainAssertion
from app.routers.sources import DB, Actor, errors
from app.schemas import PaginatedResponse
from app.services.assertions import (
    assertion_query,
    assertion_read,
    assertion_row,
    change_link,
    check_strain,
    write_assertion,
)
from app.services.sources import page, source_row
from app.source_schemas import AssertionCreate, AssertionPatch, AssertionRead, Link

router = APIRouter(tags=["Assertions"], responses=errors)


@router.get("/assertions")
async def assertions(
    db: DB,
    user: Actor,
    source_id: UUID | None = None,
    active_only: bool = False,
    q: str = Query("", max_length=300),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
) -> PaginatedResponse[AssertionRead]:
    query = assertion_query(user)
    if active_only:
        query = query.where(~Source.withdrawal.has())
    if source_id:
        await source_row(db, user, source_id)
        query = query.where(Source.id == source_id)
    if q:
        query = query.where(AssertionVersion.raw_statement.icontains(q, autoescape=True))
    return await page(
        db, query.order_by(AssertionVersion.created_at.desc(), Assertion.id), assertion_read, skip, limit
    )


@router.post("/assertions", status_code=201)
async def create(data: AssertionCreate, db: DB, user: Actor) -> AssertionRead:
    return await write_assertion(db, user, data)


@router.get("/assertions/{key}")
async def get(key: UUID, db: DB, user: Actor) -> AssertionRead:
    return assertion_read(await assertion_row(db, user, key))


@router.patch("/assertions/{key}")
async def correct(key: UUID, data: AssertionPatch, db: DB, user: Actor) -> AssertionRead:
    return await write_assertion(db, user, data, key)


@router.get("/assertions/{key}/history")
async def history(key: UUID, db: DB, user: Actor) -> list[AssertionRead]:
    query = (
        assertion_query(user, history=True)
        .where(Assertion.id == key)
        .order_by(AssertionVersion.version.desc())
    )
    result = [assertion_read(row) for row in await db.execute(query)]
    if not result:
        raise HTTPException(404, "Not found")
    return result


@router.get("/strains/{strain_id}/assertions")
async def linked(strain_id: UUID, db: DB, user: Actor) -> list[AssertionRead]:
    await check_strain(db, user, strain_id)
    query = (
        assertion_query(user)
        .join(StrainAssertion, StrainAssertion.assertion_id == Assertion.id)
        .where(StrainAssertion.user_id == user.id, StrainAssertion.strain_id == strain_id)
    )
    return [
        assertion_read(row)
        for row in await db.execute(query.order_by(AssertionVersion.created_at.desc()))
    ]


@router.post("/strains/{strain_id}/assertions", status_code=201)
async def link(strain_id: UUID, data: Link, db: DB, user: Actor) -> AssertionRead:
    return await change_link(db, user, strain_id, data.assertion_id)


@router.delete("/strains/{strain_id}/assertions/{key}", status_code=204)
async def unlink(strain_id: UUID, key: UUID, db: DB, user: Actor):
    await change_link(db, user, strain_id, key, remove=True)
