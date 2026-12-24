"""Reviewed release candidates only. No remote imports or strain assignments."""

import re
import unicodedata
from uuid import UUID, uuid5

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.compound_schemas import Alias, Aroma, CompoundDetail, Reference, Review
from app.models import (
    CatalogRelease,
    Compound,
    CompoundAlias,
    CompoundAroma,
    SourceVersion,
)
from app.services.sources import write_source
from app.source_schemas import SourceCreate

VERSION = "d4-v1"
NAMESPACE = UUID("bc1e8719-1671-4b6e-86db-84aece9071da")
OCCURRENCE = Reference(
    title="Cannabinoids, Phenolics, Terpenes and Alkaloids of Cannabis",
    url="https://pmc.ncbi.nlm.nih.gov/articles/PMC8125862/",
)
AROMA = Reference(title="The Cannabis Terpenes", url="https://pmc.ncbi.nlm.nih.gov/articles/PMC7763918/")


def record(
    entry,
    slug,
    de,
    en,
    kind,
    specificity,
    aliases=(),
    subclass=None,
    aroma=None,
    scope="compound",
    parent=None,
    reference=OCCURRENCE,
):
    return CompoundDetail(
        id=uuid5(NAMESPACE, slug),
        slug=slug,
        entry=entry,
        catalog_version=VERSION,
        name_de=de,
        name_en=en,
        chemical_class=kind,
        specificity=specificity,
        subclass=subclass,
        parent_compound_id=uuid5(NAMESPACE, parent) if parent else None,
        reference=reference,
        aliases=[Alias(language=lang, name=name) for lang, name in aliases],
        aroma=Aroma(term=aroma, scope=scope, reference=AROMA) if aroma else None,
    )


# The generic identity is a separate reporting level, not a 26th D4 finding.
CANDIDATE = Review(
    version=VERSION,
    items=[
        record(
            "generic",
            "limonene",
            "Limonen",
            "Limonene",
            "monoterpene",
            "unspecified",
            aroma="citrus",
            scope="limonene",
            reference=AROMA,
        ),
        record(
            "T01",
            "beta-myrcene",
            "β-Myrcen",
            "β-Myrcene",
            "monoterpene",
            "isomer",
            [("de", "Myrcen"), ("en", "Myrcene")],
            aroma="musk_hops",
        ),
        record(
            "T02",
            "d-limonene",
            "D-Limonen",
            "D-Limonene",
            "monoterpene",
            "isomer",
            [("de", "(R)-(+)-Limonen"), ("en", "(R)-(+)-Limonene")],
            aroma="citrus",
            scope="limonene",
            parent="limonene",
        ),
        record(
            "T03",
            "alpha-pinene",
            "α-Pinen",
            "α-Pinene",
            "monoterpene",
            "partial",
            aroma="pine",
            scope="pinene",
        ),
        record(
            "T04",
            "beta-pinene",
            "β-Pinen",
            "β-Pinene",
            "monoterpene",
            "partial",
            aroma="pine",
            scope="pinene",
        ),
        record("T05", "terpinolene", "Terpinolen", "Terpinolene", "monoterpene", "unspecified"),
        record(
            "T06",
            "e-beta-ocimene",
            "(E)-β-Ocimen",
            "(E)-β-Ocimene",
            "monoterpene",
            "isomer",
            [("de", "trans-β-Ocimen"), ("en", "trans-β-Ocimene")],
        ),
        record(
            "T07",
            "z-beta-ocimene",
            "(Z)-β-Ocimen",
            "(Z)-β-Ocimene",
            "monoterpene",
            "isomer",
            [("de", "cis-β-Ocimen"), ("en", "cis-β-Ocimene")],
        ),
        record(
            "T08",
            "e-beta-caryophyllene",
            "(E)-β-Caryophyllen",
            "(E)-β-Caryophyllene",
            "sesquiterpene",
            "partial",
            [("de", "trans-β-Caryophyllen"), ("en", "trans-β-Caryophyllene")],
            aroma="pepper",
            scope="beta_caryophyllene",
        ),
        record(
            "T09",
            "alpha-humulene",
            "α-Humulen",
            "α-Humulene",
            "sesquiterpene",
            "partial",
            [("de", "α-Caryophyllen"), ("en", "α-Caryophyllene")],
        ),
        record(
            "T10",
            "caryophyllene-oxide",
            "Caryophyllenoxid",
            "Caryophyllene oxide",
            "sesquiterpenoid",
            "unspecified",
            subclass="oxide",
            aroma="lemon_balm",
        ),
        record(
            "T11",
            "linalool",
            "Linalool",
            "Linalool",
            "monoterpenoid",
            "unspecified",
            subclass="alcohol",
            aroma="floral",
        ),
        record(
            "T12",
            "alpha-terpineol",
            "α-Terpineol",
            "α-Terpineol",
            "monoterpenoid",
            "partial",
            subclass="alcohol",
        ),
        record(
            "T13",
            "terpinen-4-ol",
            "Terpinen-4-ol",
            "Terpinen-4-ol",
            "monoterpenoid",
            "unspecified",
            subclass="alcohol",
        ),
        record(
            "T14", "geraniol", "Geraniol", "Geraniol", "monoterpenoid", "unspecified", subclass="alcohol"
        ),
        record("T15", "borneol", "Borneol", "Borneol", "monoterpenoid", "unspecified", subclass="alcohol"),
        record(
            "T16",
            "fenchol",
            "Fenchylalkohol",
            "Fenchyl alcohol",
            "monoterpenoid",
            "unspecified",
            [("und", "Fenchol")],
            subclass="alcohol",
        ),
        record("T17", "camphene", "Camphen", "Camphene", "monoterpene", "unspecified"),
        record(
            "T18",
            "delta-3-carene",
            "Δ3-Caren",
            "Δ3-Carene",
            "monoterpene",
            "partial",
            [("de", "3-Caren"), ("en", "3-Carene")],
        ),
        record("T19", "guaiol", "Guaiol", "Guaiol", "sesquiterpenoid", "unspecified", subclass="alcohol"),
        record(
            "T20",
            "alpha-bisabolol",
            "α-Bisabolol",
            "α-Bisabolol",
            "sesquiterpenoid",
            "partial",
            subclass="alcohol",
        ),
        record(
            "T21",
            "nerolidol",
            "Nerolidol",
            "Nerolidol",
            "sesquiterpenoid",
            "unspecified",
            subclass="alcohol",
        ),
        record(
            "T22",
            "e-beta-farnesene",
            "(E)-β-Farnesen",
            "(E)-β-Farnesene",
            "sesquiterpene",
            "isomer",
            reference=AROMA,
        ),
        record("T23", "gamma-terpinene", "γ-Terpinen", "γ-Terpinene", "monoterpene", "partial"),
        record(
            "T24",
            "cineole-1-8",
            "1,8-Cineol",
            "1,8-Cineole",
            "monoterpenoid",
            "partial",
            [("und", "Eucalyptol")],
            subclass="ether",
        ),
        record("T25", "phytol", "Phytol", "Phytol", "diterpenoid", "unspecified", subclass="alcohol"),
    ],
)


def normalize(value: str) -> str:
    value = (
        unicodedata.normalize("NFKC", value)
        .casefold()
        .translate(str.maketrans({"α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "−": "-"}))
    )
    return re.sub(r"[\s()‐‑–-]+", "", value)


async def approve(db, user, version):
    if version != VERSION:
        raise HTTPException(409, "Review the current release")
    if await db.get(CatalogRelease, VERSION):
        return
    try:
        db.add(CatalogRelease(version=VERSION, approved_by=user.id))
        await db.flush()
    except IntegrityError as exc:
        raise HTTPException(409, "Concurrent catalog import") from exc
    refs = {}
    for ref in (OCCURRENCE, AROMA):
        source = await write_source(
            db,
            user,
            SourceCreate(
                title=ref.title,
                url=ref.url,
                source_type="literature",
                visibility="public",
                locator="§ 4.1–4.2" if ref == AROMA else None,
            ),
        )
        refs[ref.title] = await db.scalar(
            select(SourceVersion.id).where(
                SourceVersion.source_id == source.id, SourceVersion.version == source.version
            )
        )
    for item in CANDIDATE.items:
        fields = item.model_dump(exclude={"aliases", "reference", "aroma"})
        db.add(
            Compound(
                **fields,
                source_version_id=refs[item.reference.title],
                aliases=[CompoundAlias(**a.model_dump()) for a in item.aliases],
            )
        )
        await db.flush()
        if item.aroma:
            db.add(
                CompoundAroma(
                    compound_id=item.id,
                    term=item.aroma.term,
                    scope=item.aroma.scope,
                    source_version_id=refs[item.aroma.reference.title],
                )
            )
    await db.flush()
