from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models import Source, SourceVersion, SourceWithdrawal, User
from app.schemas import PaginatedResponse
from app.services.sources import (
    page,
    source_query,
    source_read,
    source_row,
    write_source,
)
from app.source_schemas import Input, SourceCreate, SourcePatch, SourceRead, Version


class Approval(Input):
    expected_version: Version


DB = Annotated[AsyncSession, Depends(get_db)]
Actor = Annotated[User, Depends(get_current_user)]
errors = {
    404: {"description": "Unknown or inaccessible"},
    409: {"description": "Version or link conflict"},
}
router = APIRouter(prefix="/sources", tags=["Sources"], responses=errors)


@router.get("")
async def sources(
    db: DB,
    user: Actor,
    q: str = Query("", max_length=300),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
) -> PaginatedResponse[SourceRead]:
    query = source_query(user).where(SourceVersion.version == Source.version)
    if q:
        query = query.where(SourceVersion.title.icontains(q, autoescape=True))
    return await page(db, query.order_by(SourceVersion.title, Source.id), source_read, skip, limit)


@router.post("", status_code=201)
async def create(data: SourceCreate, db: DB, user: Actor) -> SourceRead:
    return await write_source(db, user, data)


@router.get("/{key}")
async def get(key: UUID, db: DB, user: Actor) -> SourceRead:
    return source_read(await source_row(db, user, key))


@router.patch("/{key}")
async def correct(key: UUID, data: SourcePatch, db: DB, user: Actor) -> SourceRead:
    return await write_source(db, user, data, key)


@router.get("/{key}/history")
async def history(key: UUID, db: DB, user: Actor) -> list[SourceRead]:
    rows = await db.execute(
        source_query(user).where(Source.id == key).order_by(SourceVersion.version.desc())
    )
    result = [source_read(row) for row in rows]
    if not result:
        raise HTTPException(404, "Not found")
    return result


@router.post("/{key}/withdraw", status_code=204)
async def withdraw(key: UUID, data: Approval, db: DB, user: Actor):
    obj, _ = await source_row(db, user, key)
    if obj.user_id is None and not user.is_superuser:
        raise HTTPException(403, "Curators only")
    if obj.version != data.expected_version or obj.withdrawal:
        raise HTTPException(409, "Version conflict")
    obj.withdrawal = SourceWithdrawal(actor_id=user.id)
    try:
        await db.flush()
    except IntegrityError as exc:
        raise HTTPException(409, "Version conflict") from exc
