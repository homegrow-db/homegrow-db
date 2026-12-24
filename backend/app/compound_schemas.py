from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, HttpUrl

Specificity = Literal["isomer", "partial", "mixture", "unspecified"]
ChemicalClass = Literal["monoterpene", "sesquiterpene", "monoterpenoid", "sesquiterpenoid", "diterpenoid"]


class Alias(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    name: str
    language: Literal["de", "en", "und"]
    conflict: bool = False


class Reference(BaseModel):
    id: UUID | None = None
    version: int | None = None
    title: str
    url: HttpUrl


class Aroma(BaseModel):
    term: Literal["musk_hops", "citrus", "pine", "pepper", "lemon_balm", "floral"]
    scope: Literal["compound", "limonene", "pinene", "beta_caryophyllene"]
    reference: Reference


class CompoundRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    slug: str
    catalog_version: str
    entry: str
    name_de: str
    name_en: str
    chemical_class: ChemicalClass
    subclass: Literal["alcohol", "oxide", "ether"] | None = None
    specificity: Specificity
    parent_compound_id: UUID | None = None
    aliases: list[Alias]
    cas: str | None = None
    pubchem_cid: int | None = None
    inchikey: str | None = None


class CompoundDetail(CompoundRead):
    reference: Reference
    aroma: Aroma | None = None


class Review(BaseModel):
    version: str
    items: list[CompoundDetail]


class Approval(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: str
