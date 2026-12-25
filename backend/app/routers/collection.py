from uuid import UUID

from fastapi import APIRouter

from app.routers.sources import DB, Actor, errors
from app.services import collection as service
from app.services.assertions import check_strain

router = APIRouter(prefix="/strains/{strain_id}/collection", tags=["Collection"], responses=errors)


@router.get("")
async def collection(strain_id: UUID, db: DB, user: Actor) -> service.Archive:
    await check_strain(db, user, strain_id)
    return await service.read(db, user, strain_id)


@router.post("", status_code=201)
async def add_object(strain_id: UUID, data: service.ObjectInput, db: DB, user: Actor) -> service.ObjectRead:
    return await service.create(db, user, strain_id, data)


@router.post("/observations", status_code=201)
async def add_observation(
    strain_id: UUID, data: service.ObservationInput, db: DB, user: Actor
) -> service.ObservationRead:
    return await service.create(db, user, strain_id, data)


@router.post("/{key}/archive")
async def archive_object(
    strain_id: UUID, key: UUID, data: service.Reason, db: DB, user: Actor
) -> service.Archive:
    return await service.archive(db, user, strain_id, key, data)


@router.post("/observations/{key}/archive")
async def archive_observation(
    strain_id: UUID, key: UUID, data: service.Reason, db: DB, user: Actor
) -> service.Archive:
    return await service.archive(db, user, strain_id, key, data, True)


@router.get("/links")
async def links(strain_id: UUID, db: DB, user: Actor) -> service.Links:
    await check_strain(db, user, strain_id)
    return await service.links(db, user, strain_id)


@router.get("/grows/{grow_id}/specimens")
async def specimens(strain_id: UUID, grow_id: UUID, db: DB, user: Actor) -> list[service.SpecimenLink]:
    return await service.specimens(db, user, strain_id, grow_id)
