from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator

Title = Annotated[str, Field(min_length=1, max_length=300)]
Statement = Annotated[str, Field(min_length=1, max_length=12000)]
Locator = Annotated[str, Field(max_length=500)]
Kind = Literal["literature", "manufacturer", "lab_report", "user_assertion", "other"]
Visibility = Literal["private", "public"]
Version = Annotated[int, Field(strict=True, gt=0)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class SourceFields(Input):
    source_type: Kind | None = None
    title: Title | None = None
    url: HttpUrl | None = None
    document_ref: Locator | None = None
    locator: Locator | None = None
    notes: Statement | None = None
    retrieved_at: date | None = None


class SourceCreate(SourceFields):
    title: Title
    source_type: Kind
    visibility: Visibility = "private"

    @model_validator(mode="after")
    def check_reference(self):
        if self.url and (self.url.username or self.url.password):
            raise ValueError("Credentials in URL")
        if self.visibility == "public" and (
            self.document_ref or self.notes or not self.url or self.source_type == "user_assertion"
        ):
            raise ValueError("Public sources require a public URL and no private fields")
        if self.source_type != "user_assertion" and not (self.url or self.document_ref):
            raise ValueError("URL or document reference required")
        return self


class SourcePatch(SourceFields):
    expected_version: Version


class SourceRead(SourceCreate):
    withdrawn_at: datetime | None = None
    id: UUID
    version: int
    created_at: datetime


Effect = Literal["calming", "sedation", "anxiety", "sleep", "inflammation", "nociception"]
Polarity = Literal["reported", "denied"]


class ClaimFields(Input):
    effect: Effect | None = None
    polarity: Polarity | None = None

    @model_validator(mode="after")
    def pair(self):
        if bool(self.effect) != bool(self.polarity):
            raise ValueError("Select both endpoint and polarity")
        return self


class AssertionCreate(ClaimFields):
    source_id: UUID
    raw_statement: Statement
    locator: Locator | None = None
    source_version: Version | None = None


class AssertionPatch(ClaimFields):
    expected_version: Version
    raw_statement: Statement | None = None
    locator: Locator | None = None
    source_version: Version | None = None


class AssertionRead(AssertionCreate):
    id: UUID
    version: int
    source_version: int
    source_title: str
    created_at: datetime
    review_status: Literal["unreviewed"]


class Link(Input):
    assertion_id: UUID
