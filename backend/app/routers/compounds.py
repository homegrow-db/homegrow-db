from datetime import datetime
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
from app.models import (
    Compound,
    CompoundAroma,
    EvidenceRecord,
    Source,
    SourceVersion,
    User,
)
from app.routers.sources import DB, Actor
from app.schemas import PaginatedResponse
from app.services import evidence as ev
from app.services.compound_catalog import CANDIDATE, approve, normalize
from app.services.sources import source_row
from app.source_schemas import Effect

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


@router.get("/{compound_id}/evidence")
async def evidence_cards(
    compound_id: UUID, db: DB, user: Actor, effect: Effect | None = None, study_type: ev.Study | None = None
) -> list[ev.Card]:
    await ev.compound(db, compound_id)
    stmt = ev.active().where(EvidenceRecord.compound_id == compound_id)
    if effect:
        stmt = stmt.where(EvidenceRecord.effect == effect)
    if study_type:
        stmt = stmt.where(EvidenceRecord.study_type == study_type)
    return [
        ev.card(r) for r in await db.execute(stmt.order_by(EvidenceRecord.reviewed_at, EvidenceRecord.id))
    ]


@router.get("/{compound_id}/evidence/review")
async def evidence_review(compound_id: UUID, db: DB, admin: Admin) -> ev.Preview:
    c = await ev.compound(db, compound_id)
    published = await db.scalar(
        select(EvidenceRecord.id).where(EvidenceRecord.release_key.like(f"{ev.RELEASE}/{c.slug}/%"))
    )
    return ev.Preview(version=ev.RELEASE, items=[] if published else ev.START.get(c.slug, []))


@router.post("/{compound_id}/evidence/approve", status_code=204)
async def approve_evidence(compound_id: UUID, data: Approval, db: DB, admin: Admin):
    await ev.approve(db, admin, await ev.compound(db, compound_id), data.version)


@router.post("/{compound_id}/evidence", status_code=201)
async def add_evidence(compound_id: UUID, data: ev.Submission, db: DB, admin: Admin) -> ev.Card:
    c = await ev.compound(db, compound_id)
    owner, revision = await source_row(db, admin, data.source_id, data.source_version)
    if owner.user_id or owner.withdrawal or revision.source_type != "literature" or not revision.url:
        raise HTTPException(422, "Active public literature required")
    return await ev.save(db, admin, c, data, revision)


@router.delete("/{compound_id}/evidence/{record_id}", status_code=204)
async def withdraw_evidence(compound_id: UUID, record_id: UUID, db: DB, admin: Admin):
    row = (
        await db.execute(
            ev.active().where(EvidenceRecord.id == record_id, EvidenceRecord.compound_id == compound_id)
        )
    ).first()
    if not row:
        raise HTTPException(404, "Not found")
    row[0].withdrawn_at = datetime.utcnow()
    await db.flush()
