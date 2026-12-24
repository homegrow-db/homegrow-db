from uuid import UUID

from fastapi import APIRouter, HTTPException, Query

from app.models import ChemicalProfile, ProfileRevision
from app.profile_schemas import ProfileInput, ProfileRead, ProfileUpdate
from app.routers.sources import DB, Actor, errors
from app.services.assertions import check_strain
from app.services.chemical_profiles import query, read, write
from app.services.sources import one

router = APIRouter(
    prefix="/strains/{strain_id}/chemical-profiles", tags=["Chemical profiles"], responses=errors
)


@router.get("")
async def profiles(strain_id: UUID, db: DB, user: Actor) -> list[ProfileRead]:
    await check_strain(db, user, strain_id)
    rows = await db.execute(
        query(user)
        .where(ChemicalProfile.strain_id == strain_id)
        .order_by(ProfileRevision.created_at.desc(), ChemicalProfile.id)
    )
    return [read(row) for row in rows]


@router.post("", status_code=201)
async def create(strain_id: UUID, data: ProfileInput, db: DB, user: Actor) -> ProfileRead:
    return await write(db, user, strain_id, data)


@router.get("/{profile_id}")
async def detail(strain_id: UUID, profile_id: UUID, db: DB, user: Actor) -> ProfileRead:
    return read(
        await one(
            db, query(user).where(ChemicalProfile.strain_id == strain_id, ChemicalProfile.id == profile_id)
        )
    )


@router.get("/{profile_id}/history")
async def history(strain_id: UUID, profile_id: UUID, db: DB, user: Actor) -> list[ProfileRead]:
    rows = await db.execute(
        query(user, history=True)
        .where(ChemicalProfile.strain_id == strain_id, ChemicalProfile.id == profile_id)
        .order_by(ProfileRevision.version.desc())
    )
    result = [read(row) for row in rows]
    if not result:
        raise HTTPException(404, "Not found")
    return result


@router.put("/{profile_id}")
async def correct(
    strain_id: UUID, profile_id: UUID, data: ProfileUpdate, db: DB, user: Actor
) -> ProfileRead:
    return await write(db, user, strain_id, data, profile_id, data.expected_version)


@router.delete("/{profile_id}", status_code=204)
async def remove(
    strain_id: UUID, profile_id: UUID, db: DB, user: Actor, expected_version: int = Query(gt=0)
):
    await write(db, user, strain_id, key=profile_id, expected=expected_version)
