from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, model_validator

from app.source_schemas import Input, Kind, Title, Version

Scope = Literal["strain_reference", "sample", "material_lot"]
State = Literal[
    "reported_present",
    "quantified",
    "detected_below_loq",
    "not_detected",
    "not_tested",
    "unknown",
    "invalid",
]
Unit = Literal["%", "mg/g", "mg/kg", "µg/g", "ppm", "mg/ml"]
Basis = Literal["dry_mass", "fresh_mass", "as_received", "volume", "unknown"]
Number = Annotated[str, Field(strict=True, pattern=r"^[0-9]{1,12}(\.[0-9]{1,18})?$")]
POSITIVE = ("reported_present", "quantified", "detected_below_loq")


def quantity_key(value: str) -> str:
    # Equal-width ASCII keys preserve ordering in SQLite without REAL casts.
    whole, _, fraction = value.partition(".")
    return whole.zfill(12) + fraction.ljust(18, "0")


class Finding(Input):
    compound_id: UUID | None = None
    analyte: Title | None = None
    result_state: State
    original_result: Title | None = None
    value: Number | None = None
    unit: Unit | None = None
    lod: Number | None = None
    loq: Number | None = None

    @model_validator(mode="after")
    def valid(self):
        if bool(self.compound_id) == bool(self.analyte):
            raise ValueError("Choose one compound or unresolved analyte")
        if (self.result_state == "quantified") != (self.value is not None):
            raise ValueError("Only quantified results require a value")
        if self.result_state in ("reported_present", "unknown", "not_tested", "invalid") and any(
            (self.unit, self.lod, self.loq)
        ):
            raise ValueError("No numeric fields for qualitative or invalid results")
        if any((self.value, self.lod, self.loq)) and not self.unit:
            raise ValueError("Unit required")
        if self.lod and self.loq and Decimal(self.lod) > Decimal(self.loq):
            raise ValueError("LOD exceeds LOQ")
        if self.value and any(Decimal(self.value) < Decimal(x) for x in (self.lod, self.loq) if x):
            raise ValueError("Quantified value below limit")
        if self.unit == "%" and any(Decimal(x) > 100 for x in (self.value, self.lod, self.loq) if x):
            raise ValueError("Percentage above 100")
        return self


class ProfileInput(Input):
    source_id: UUID
    source_version: Version
    scope: Scope
    sample_ref: Title | None = None
    lot_ref: Title | None = None
    original_label: Title | None = None
    profile_date: date | None = None
    matrix: Title | None = None
    basis: Basis | None = None
    laboratory: Title | None = None
    report_id: Title | None = None
    method: Title | None = None
    context: Annotated[str, Field(max_length=4000)] | None = None
    values: list[Finding] = Field(
        min_length=1,
        max_length=100,
        description="Array of findings. Each needs compound_id or analyte, and result_state. Reported decimals (value, lod, loq) must be strings. Optional original_result and unit.",
    )

    @model_validator(mode="after")
    def valid(self):
        if (self.scope == "sample") != bool(self.sample_ref) or (self.scope == "material_lot") != bool(
            self.lot_ref
        ):
            raise ValueError("Scope and sample or lot reference disagree")
        keys = [v.compound_id or v.analyte.casefold() for v in self.values]
        if len(set(keys)) != len(keys):
            raise ValueError("Duplicate analyte")
        if any(v.result_state in ("quantified", "detected_below_loq", "not_detected") for v in self.values):
            if self.scope == "strain_reference" or not self.basis or not self.matrix:
                raise ValueError("Measurement requires sample or lot, matrix and basis")
        return self

    def check_source(self, kind):
        if kind == "lab_report" and self.scope == "strain_reference":
            raise ValueError("Lab reports require a sample or lot")
        if kind != "lab_report" and any(
            v.result_state in ("quantified", "detected_below_loq", "not_detected") for v in self.values
        ):
            raise ValueError("Measurements require a laboratory source")


class ProfileUpdate(ProfileInput):
    expected_version: Version


class ProfileRead(ProfileInput):
    id: UUID
    strain_id: UUID
    version: Version
    created_at: datetime
    source_title: str
    source_kind: Kind
    removed: bool
