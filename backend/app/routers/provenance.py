from uuid import UUID

from fastapi import APIRouter, Query

from app.models import Origin
from app.routers.sources import DB, Actor, errors
from app.services import provenance as service
from app.services.assertions import check_strain
from app.services.provenance_graph import Graph, neighbourhood
from app.services.sources import one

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


@router.get("/graph")
async def graph(
    strain_id: UUID,
    db: DB,
    user: Actor,
    hypothesis: str | None = Query(None, max_length=300),
    depth: int = Query(1, ge=1, le=5),
    limit: int = Query(60, ge=1, le=99),
    cursor: int = Query(0, ge=0, le=499),
) -> Graph:
    return await neighbourhood(db, user, strain_id, hypothesis, depth, limit, cursor)


@router.get("/details/{key}")
async def origin_detail(strain_id: UUID, key: UUID, db: DB, user: Actor) -> service.Detail:
    await check_strain(db, user, strain_id)
    return service.detail(
        await one(db, service.query(user).where(Origin.strain_id == strain_id, Origin.id == key))
    )
