"""Public, version-pinned literature only. No ranking or transfer to a strain."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models import Compound, EvidenceRecord, Source, SourceVersion
from app.services.sources import source_row, write_source
from app.source_schemas import Effect, Input, SourceCreate, Statement, Title, Version

Study = Literal["controlled_human", "observational", "animal", "in_vitro", "unclear"]
Material = Literal["isolate", "defined_combination", "essential_oil", "extract", "cannabis_flower"]
Direction = Literal["supports", "null", "opposes", "mixed", "unclear"]
RELEASE = "d4-e1"


class Fields(Input):
    effect: Effect
    study_type: Study
    material: Material
    direction: Direction
    locator: Title
    population: Title
    endpoint: Title
    summary: Statement
    limitations: Statement
    secondary: bool = False
    context_only: bool = False


class Submission(Fields):
    source_id: UUID
    source_version: Version


class Card(Submission):
    id: UUID
    compound_id: UUID
    source_title: str
    url: str
    reviewed_at: datetime
    catalog_version: str
    translation: dict[str, str] | None
    transfer_to_strain: Literal["not_established"] = "not_established"


class Candidate(Fields):
    title: str
    url: str
    translation: dict[str, str]


class Preview(BaseModel):
    version: str
    items: list[Candidate]


def candidate(pmid, title, effect, study, material, direction, de, en, context=False):
    keys = ("population", "endpoint", "summary", "limitations")
    return Candidate(
        title=title,
        url=f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
        locator="Abstract",
        effect=effect,
        study_type=study,
        material=material,
        direction=direction,
        context_only=context,
        **dict(zip(keys, de)),
        translation=dict(zip(keys, en)),
    )


SPINDLE = "Spindle et al. (2024) · D-limonene and acute THC effects"
KURODA = "Kuroda et al. (2005) · Linalool, autonomic activity and mood"
START = {
    "d-limonene": [
        candidate(
            38498958,
            SPINDLE,
            "anxiety",
            "controlled_human",
            "defined_combination",
            "supports",
            (
                "20 gesunde Erwachsene, Teilgruppe mit 12 Personen",
                "Akute subjektive Angst und Nervosität",
                "In einem Kombinationsarm fielen bestimmte Bewertungen unter THC und D-Limonen niedriger aus als unter THC allein.",
                "Der signifikante Vergleich betraf die kleinere Teilgruppe. Keine Prüfung einer Sorte oder einer Behandlung.",
            ),
            (
                "20 healthy adults, subgroup of 12",
                "Acute self-reported anxiety and nervousness",
                "In one combination arm, some ratings were lower with THC plus D-limonene than with THC alone.",
                "The significant comparison involved the smaller subgroup. Neither a strain nor a treatment was tested.",
            ),
        ),
        candidate(
            38498958,
            SPINDLE,
            "anxiety",
            "controlled_human",
            "isolate",
            "null",
            (
                "Gesunde Erwachsene derselben Studie",
                "D-Limonen allein gegenüber Placebo",
                "Bei den untersuchten pharmakodynamischen Endpunkten zeigte sich kein Unterschied zu Placebo.",
                "Dieser Vergleich betrifft den Einzelstoff. Er ist keine unabhängige zweite Studie.",
            ),
            (
                "Healthy adults in the same study",
                "D-limonene alone versus placebo",
                "The pharmacodynamic outcomes measured did not differ from placebo.",
                "This comparison concerns the isolate and is part of the same study.",
            ),
        ),
    ],
    "linalool": [
        candidate(
            18824339,
            "Linck et al. (2009) · Inhaled linalool-induced sedation in mice",
            "sedation",
            "animal",
            "isolate",
            "supports",
            (
                "Mäuse",
                "Sedierungsbezogene Verhaltensmaße",
                "Die Autoren berichten sedierungsbezogene Veränderungen im Mausmodell.",
                "Tierexperiment mit Linalool. Keine Aussage über menschliche Entspannung oder die Wirkung einer Sorte.",
            ),
            (
                "Mice",
                "Sedation-related behaviour",
                "The authors reported sedation-related changes in a mouse model.",
                "Animal study of linalool. It does not establish human relaxation or strain effects.",
            ),
        ),
        candidate(
            15976995,
            KURODA,
            "calming",
            "controlled_human",
            "isolate",
            "mixed",
            (
                "24 gesunde Freiwillige im Gesamtprojekt",
                "Kurzfristiges Befinden und autonome Reaktionen auf Geruch",
                "Nur für (R)-(−)-Linalool wurden die beschriebenen Veränderungen von Herzfrequenz und Befinden beobachtet. Für die S-Form zeigte sich nicht derselbe Befund.",
                "Nur als Kontext angezeigt. Unspezifiziertes Linalool lässt keinen Rückschluss auf das Enantiomer zu.",
            ),
            (
                "24 healthy volunteers across the project",
                "Short-term mood and autonomic responses to odour",
                "Only (R)-(−)-linalool showed the reported heart rate and mood changes. The S form did not show the same result.",
                "Context only. Unspecified linalool does not identify an enantiomer.",
            ),
            True,
        ),
    ],
}


def active():
    return (
        select(EvidenceRecord, SourceVersion)
        .join(SourceVersion, SourceVersion.id == EvidenceRecord.source_version_id)
        .join(Source, Source.id == SourceVersion.source_id)
        .where(
            Source.user_id.is_(None),
            ~Source.withdrawal.has(),
            SourceVersion.source_type == "literature",
            EvidenceRecord.withdrawn_at.is_(None),
        )
    )


def card(row):
    e, s = row
    return Card(
        id=e.id,
        compound_id=e.compound_id,
        source_id=s.source_id,
        source_version=s.version,
        source_title=s.title,
        url=s.url,
        reviewed_at=e.reviewed_at,
        catalog_version=e.catalog_version,
        translation=e.translation,
        **{k: getattr(e, k) for k in Fields.model_fields},
    )


async def compound(db, key):
    c = await db.scalar(
        select(Compound)
        .join(SourceVersion, Compound.source_version_id == SourceVersion.id)
        .join(Source, Source.id == SourceVersion.source_id)
        .where(Compound.id == key, Source.user_id.is_(None))
    )
    if not c:
        raise HTTPException(404, "Unknown compound")
    return c


async def save(db, user, c, data, source, release_key=None):
    e = EvidenceRecord(
        compound_id=c.id,
        catalog_version=c.catalog_version,
        curator_id=user.id,
        source_version_id=source.id,
        release_key=release_key,
        translation=getattr(data, "translation", None),
        **data.model_dump(include=set(Fields.model_fields)),
    )
    db.add(e)
    try:
        await db.flush()
    except IntegrityError as exc:
        raise HTTPException(409, "Concurrent approval") from exc
    return card((e, source))


async def approve(db, user, c, version):
    if version != RELEASE or c.slug not in START:
        raise HTTPException(409, "Review this release first")
    refs = {}
    for i, draft in enumerate(START[c.slug]):
        key = f"{RELEASE}/{c.slug}/{i}"
        if await db.scalar(select(EvidenceRecord.id).where(EvidenceRecord.release_key == key)):
            continue
        if draft.url not in refs:
            s = await write_source(
                db,
                user,
                SourceCreate(
                    title=draft.title, url=draft.url, visibility="public", source_type="literature"
                ),
            )
            refs[draft.url] = (await source_row(db, user, s.id, s.version))[1]
        await save(db, user, c, draft, refs[draft.url], key)
