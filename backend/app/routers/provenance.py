from uuid import UUID

from fastapi import APIRouter, Query

from app.models import Origin
from app.routers.sources import DB, Actor, errors
from app.services import provenance as service
from app.services.assertions import check_strain

router = APIRouter(prefix="/strains/{strain_id}/provenance", tags=["Provenance"], responses=errors)


@router.get("")
async def origins(
    strain_id: UUID,
    db: DB,
    user: Actor,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    hypothesis: str | None = None,
) -> list[service.Detail]:
    await check_strain(db, user, strain_id)
    stmt = service.query(user).where(Origin.strain_id == strain_id)
    if hypothesis is not None:
        stmt = stmt.where(Origin.hypothesis == hypothesis)
    return [
        service.detail(row)
        for row in await db.execute(
            stmt.order_by(Origin.created_at.desc(), Origin.id).offset(skip).limit(limit)
        )
    ]


@router.post("", status_code=201)
async def document(strain_id: UUID, data: service.Claim, db: DB, user: Actor) -> service.Detail:
    return await service.create(db, user, strain_id, data)


@router.post("/{key}/review")
async def decide(strain_id: UUID, key: UUID, data: service.Review, db: DB, user: Actor) -> service.Detail:
    return await service.review(db, user, strain_id, key, data)
