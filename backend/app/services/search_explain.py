"""Owner-scoped endpoint search. No inference from strain text, quantity or ancestry."""

import re
import unicodedata
from collections import defaultdict
from typing import Literal
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import func, select

from app.models import (
    Assertion,
    AssertionVersion,
    ChemicalProfile,
    ClaimTag,
    Compound,
    EvidenceRecord,
    ProfileRevision,
    ProfileValue,
    Source,
    SourceVersion,
    Strain,
    StrainAssertion,
)
from app.profile_schemas import POSITIVE, Scope, State
from app.services.assertions import assertion_query
from app.services.chemical_profiles import query as profile_query
from app.services.evidence import Card, Study, active, card
from app.source_schemas import Effect, Kind, Polarity

TERMS = {
    "calming": r"beruhig(?:ung|t|en|end\w*)|entspann(?:ung|t\w*|end\w*)|ruhig\w*|calm(?:ing|s|ed)?|relax(?:ed|ing|ation)?|soothing",
    "sleep": r"schlaf\w*|einschlaf\w*|sleep\w*|insomnia",
    "sedation": r"sedier\w*|sedativ\w*|sedation|sedative|sedating|drowsiness",
    "anxiety": r"angst\w*|ängst\w*|anxi(?:ety|ous|olytic)",
    "inflammation": r"entzünd\w*|inflammation|inflammatory",
    "nociception": r"schmerz\w*|nozizeption|pain|nociception|analges\w*",
}
NEGATION = r"\b(?:nicht|nie|ohne|kein\w*|weder|ausser|not|never|no|non|without|exclude|neither|isn't|don't|doesn't|doesnt|isnt)\b"
Negation = Literal["denied", "exclude"]
Match = Literal["all", "any"]


class Reason(BaseModel):
    source_id: UUID
    source_title: str
    source_version: int
    source_kind: Kind
    scope: Scope
    assertion_id: UUID | None = None
    assertion_version: int | None = None
    statement: str | None = None
    locator: str | None = None
    polarity: Polarity | None = None
    profile_id: UUID | None = None
    profile_version: int | None = None
    sample_ref: str | None = None
    compound_id: UUID | None = None
    name_de: str | None = None
    name_en: str | None = None
    result_state: State | None = None
    evidence: list[Card] = []


class Hit(BaseModel):
    strain_id: UUID
    name: str
    reasons: list[Reason]


class Result(BaseModel):
    taxonomy_version: str = "t3-1"
    interpreted_intent: str
    interpretation_label: str
    effect: Effect | None
    candidates: list[Effect]
    needs_clarification: bool
    negated: bool
    negation: Negation | None
    compound_ids: list[UUID]
    compound_match: Match
    include_preclinical: bool
    study_type: Study | None
    source_kind: Kind | None
    total_documented: int = 0
    total_exploratory: int = 0
    documented_claim_matches: list[Hit] = []
    exploratory_compound_matches: list[Hit] = []
    insufficient_data: bool = False
    warnings: list[str] = []
    skip: int
    limit: int


def group(items, skip, limit):
    by_id = {}
    for s, reason in items:
        by_id.setdefault(s.id, Hit(strain_id=s.id, name=s.name, reasons=[])).reasons.append(reason)
    ordered = sorted(by_id.values(), key=lambda hit: (hit.name.casefold(), str(hit.strain_id)))
    return len(ordered), ordered[skip : skip + limit]


async def explain(
    db,
    user,
    q,
    effect,
    negation,
    compound_ids,
    compound_match,
    include_preclinical,
    study_type,
    source_kind,
    skip,
    limit,
):
    text = unicodedata.normalize("NFKC", q).casefold().replace("’", "'")
    choices = [k for k, p in TERMS.items() if re.search(r"\b(?:" + p + r")\b", text)]
    negated = bool(re.search(NEGATION, text))
    chosen = effect or (choices[0] if len(choices) == 1 else None)
    if not negated:
        negation = None
    ids = sorted(set(compound_ids), key=str)
    result = Result(
        interpreted_intent=f"{chosen}_information" if chosen else "clarify",
        interpretation_label=chosen or "clarify",
        effect=chosen,
        candidates=choices,
        negated=negated,
        negation=negation,
        needs_clarification=not chosen or (negated and not negation),
        compound_ids=ids,
        compound_match=compound_match,
        include_preclinical=include_preclinical,
        source_kind=source_kind,
        study_type=study_type,
        skip=skip,
        limit=limit,
    )
    if result.needs_clarification:
        return result

    # Only current, explicitly tagged revisions can be direct evidence of a reported claim.
    claims = (
        assertion_query(user)
        .add_columns(Strain, ClaimTag)
        .join(ClaimTag, ClaimTag.revision_id == AssertionVersion.id)
        .join(StrainAssertion, StrainAssertion.assertion_id == Assertion.id)
        .join(Strain, Strain.id == StrainAssertion.strain_id)
        .where(
            StrainAssertion.user_id == user.id,
            Strain.user_id == user.id,
            ClaimTag.effect == chosen,
            SourceVersion.source_type.in_(("manufacturer", "user_assertion")),
            ~Source.withdrawal.has(),
        )
    )
    positive_profiles = (
        profile_query(user)
        .join(ProfileValue, ProfileValue.revision_id == ProfileRevision.id)
        .where(
            ~Source.withdrawal.has(),
            ProfileValue.result_state.in_(POSITIVE),
            ProfileValue.compound_id.is_not(None),
        )
    )
    if ids:
        positive_profiles = positive_profiles.where(ProfileValue.compound_id.in_(ids))
        eligible = positive_profiles.with_only_columns(
            ChemicalProfile.id, maintain_column_froms=True
        ).correlate(None)
        if compound_match == "all":
            eligible = eligible.group_by(ChemicalProfile.id).having(
                func.count(func.distinct(ProfileValue.compound_id)) == len(ids)
            )
        positive_profiles = positive_profiles.where(ChemicalProfile.id.in_(eligible))
        claims = claims.where(
            Strain.id.in_(
                select(ChemicalProfile.strain_id).where(ChemicalProfile.id.in_(eligible)).correlate(None)
            )
        )
    if negation == "exclude":
        # Explicit denials only, excluding any strain with a contradictory report.
        positive = (
            claims.where(ClaimTag.polarity == "reported")
            .with_only_columns(Strain.id, maintain_column_froms=True)
            .correlate(None)
        )
        claims = claims.where(~Strain.id.in_(positive))
    if source_kind:
        claims = claims.where(SourceVersion.source_type == source_kind)
        positive_profiles = positive_profiles.where(SourceVersion.source_type == source_kind)
    claims = claims.where(ClaimTag.polarity == ("denied" if negation else "reported"))
    direct = []
    for a, v, s, strain, tag in await db.execute(claims.order_by(Assertion.id)):
        direct.append(
            (
                strain,
                Reason(
                    source_id=s.source_id,
                    source_version=s.version,
                    source_title=s.title,
                    source_kind=s.source_type,
                    scope="strain_reference",
                    assertion_id=a.id,
                    assertion_version=v.version,
                    statement=v.raw_statement,
                    locator=v.locator,
                    polarity=tag.polarity,
                ),
            )
        )
    result.total_documented, result.documented_claim_matches = group(direct, skip, limit)
    if not negation:
        studies = active().where(EvidenceRecord.effect == chosen, EvidenceRecord.context_only.is_(False))
        if study_type:
            studies = studies.where(EvidenceRecord.study_type == study_type)
        if not include_preclinical:
            studies = studies.where(EvidenceRecord.study_type.in_(("controlled_human", "observational")))
        else:
            studies = studies.where(EvidenceRecord.study_type != "unclear")
        cards = defaultdict(list)
        for row in await db.execute(studies.order_by(EvidenceRecord.source_version_id, EvidenceRecord.id)):
            cards[row[0].compound_id].append(card(row))
        indirect = []
        if cards:
            findings = (
                positive_profiles.add_columns(Strain, Compound, ProfileValue)
                .join(Compound, Compound.id == ProfileValue.compound_id)
                .where(Compound.id.in_(cards.keys()))
                .order_by(ChemicalProfile.id, Compound.id)
            )
            for p, v, s, strain, c, value in await db.execute(findings):
                indirect.append(
                    (
                        strain,
                        Reason(
                            source_id=s.source_id,
                            source_version=s.version,
                            source_title=s.title,
                            source_kind=s.source_type,
                            scope=v.scope,
                            profile_id=p.id,
                            profile_version=v.version,
                            sample_ref=v.sample_ref or v.lot_ref,
                            compound_id=c.id,
                            name_de=c.name_de,
                            name_en=c.name_en,
                            result_state=value.result_state,
                            evidence=cards[c.id],
                        ),
                    )
                )
        result.total_exploratory, result.exploratory_compound_matches = group(indirect, skip, limit)
    result.insufficient_data = not (result.total_documented or result.total_exploratory)
    if result.total_exploratory:
        result.warnings.append("transfer_not_established")
    return result
