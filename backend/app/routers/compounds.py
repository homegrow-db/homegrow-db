from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select

from app.compound_schemas import (
    Approval,
    Aroma,
    ChemicalClass,
    CompoundDetail,
    CompoundRead,
    Reference,
    Review,
    Specificity,
)
from app.dependencies import get_current_superuser
from app.models import Compound, CompoundAroma, Source, SourceVersion, User
from app.routers.sources import DB, Actor
from app.schemas import PaginatedResponse
from app.services.compound_catalog import CANDIDATE, approve, normalize

Admin = Annotated[User, Depends(get_current_superuser)]
router = APIRouter(prefix="/compounds", tags=["Compounds"])


def published():
    return (
        select(Compound, SourceVersion)
        .join(SourceVersion, Compound.source_version_id == SourceVersion.id)
        .join(Source, Source.id == SourceVersion.source_id)
        .where(Source.user_id.is_(None))
    )


@router.get("")
async def catalog(
    db: DB,
    user: Actor,
    search: str = Query("", max_length=150),
    specificity: Specificity | None = None,
    chemical_class: ChemicalClass | None = None,
    family_id: UUID | None = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
) -> PaginatedResponse[CompoundRead]:
    query = published()
    if specificity:
        query = query.where(Compound.specificity == specificity)
    if chemical_class:
        query = query.where(Compound.chemical_class == chemical_class)
    if family_id:
        query = query.where((Compound.id == family_id) | (Compound.parent_compound_id == family_id))
    # Small, bounded release. Apply identical Unicode folding to both languages and aliases.
    rows = (await db.scalars(query.order_by(Compound.entry))).all()
    if search.strip():
        term = normalize(search)
        rows = [
            r
            for r in rows
            if term
            and any(
                term in normalize(name)
                for name in [r.name_de, r.name_en, r.slug, *(a.name for a in r.aliases if not a.conflict)]
            )
        ]
    return PaginatedResponse[CompoundRead](
        items=[CompoundRead.model_validate(r) for r in rows[skip : skip + limit]],
        total=len(rows),
        skip=skip,
        limit=limit,
    )


@router.get("/review")
async def review(admin: Admin) -> Review:
    return CANDIDATE


@router.post("/import", status_code=204)
async def publish(data: Approval, db: DB, admin: Admin):
    await approve(db, admin, data.version)


def reference(v):
    return Reference(id=v.source_id, version=v.version, title=v.title, url=v.url)


@router.get("/{compound_id}")
async def detail(compound_id: UUID, db: DB, user: Actor) -> CompoundDetail:
    row = (await db.execute(published().where(Compound.id == compound_id))).first()
    if not row:
        raise HTTPException(404, "Not found")
    compound, source = row
    aroma_row = (
        await db.execute(
            select(CompoundAroma, SourceVersion)
            .join(SourceVersion, CompoundAroma.source_version_id == SourceVersion.id)
            .join(Source, Source.id == SourceVersion.source_id)
            .where(CompoundAroma.compound_id == compound_id, Source.user_id.is_(None))
        )
    ).first()
    aroma = None
    if aroma_row:
        descriptor, ref = aroma_row
        aroma = Aroma(term=descriptor.term, scope=descriptor.scope, reference=reference(ref))
    return CompoundDetail(
        **CompoundRead.model_validate(compound).model_dump(), reference=reference(source), aroma=aroma
    )
