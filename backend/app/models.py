import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import JSON, CheckConstraint, UniqueConstraint, Boolean, Date, DateTime, Enum, Float, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class SeedStatus(StrEnum):
    storage = "storage"
    germinating = "germinating"
    seedling = "seedling"
    vegetative = "vegetative"
    flowering = "flowering"
    harvested = "harvested"
    discarded = "discarded"


class GrowStatus(StrEnum):
    planned = "planned"
    ongoing = "ongoing"
    completed = "completed"
    failed = "failed"


class GrowEventType(StrEnum):
    seed_sowing = "seed_sowing"
    germination = "germination"
    seedling = "seedling"
    vegetative = "vegetative"
    flowering_start = "flowering_start"
    flowering = "flowering"
    harvest = "harvest"
    drying = "drying"
    curing = "curing"
    note = "note"


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), primary_key=True, default=uuid.uuid4
    )
    email: Mapped[str] = mapped_column(unique=True, index=True)
    username: Mapped[str] = mapped_column(unique=True, index=True)
    hashed_password: Mapped[str]
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_superuser: Mapped[bool] = mapped_column(Boolean, default=False)
    totp_secret: Mapped[str | None] = mapped_column(nullable=True)
    totp_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    language: Mapped[str] = mapped_column(default="en")
    avatar_path: Mapped[str | None] = mapped_column(nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    strains: Mapped[list["Strain"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    seeds: Mapped[list["Seed"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    grows: Mapped[list["Grow"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    grow_events: Mapped[list["GrowEvent"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    grow_weeks: Mapped[list["GrowWeek"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    grow_harvests: Mapped[list["GrowHarvest"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    images: Mapped[list["GrowImage"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class Strain(Base):
    __tablename__ = "strains"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), ForeignKey("users.id"), nullable=False
    )
    name: Mapped[str] = mapped_column(index=True)
    breeder: Mapped[str | None]
    genetics: Mapped[str | None]
    flowering_type: Mapped[str | None] = mapped_column(String(16))
    genetic_origin: Mapped[str | None] = mapped_column(Text)
    effects: Mapped[str | None] = mapped_column(Text)
    aroma: Mapped[str | None] = mapped_column(Text)
    thc_content: Mapped[float | None] = mapped_column(Float)
    cbd_content: Mapped[float | None] = mapped_column(Float)
    flowering_weeks: Mapped[int | None] = mapped_column(Integer)
    description: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    user: Mapped["User"] = relationship(back_populates="strains")
    seeds: Mapped[list["Seed"]] = relationship(back_populates="strain", cascade="all, delete-orphan")
    grows: Mapped[list["Grow"]] = relationship(back_populates="strain", cascade="all, delete-orphan")
    images: Mapped[list["GrowImage"]] = relationship(
        back_populates="strain", cascade="all, delete-orphan"
    )


class Seed(Base):
    __tablename__ = "seeds"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), ForeignKey("users.id"), nullable=False
    )
    strain_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), ForeignKey("strains.id"), nullable=False
    )
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[SeedStatus] = mapped_column(
        Enum(SeedStatus, name="seed_status"), default=SeedStatus.storage
    )
    purchase_date: Mapped[date | None] = mapped_column(Date)
    source: Mapped[str | None]
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    user: Mapped["User"] = relationship(back_populates="seeds")
    strain: Mapped["Strain"] = relationship(back_populates="seeds")
    grows: Mapped[list["Grow"]] = relationship(back_populates="seed", cascade="all, delete-orphan")
    images: Mapped[list["GrowImage"]] = relationship(
        back_populates="seed", cascade="all, delete-orphan"
    )


class Grow(Base):
    __tablename__ = "grows"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), ForeignKey("users.id"), nullable=False
    )
    strain_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), ForeignKey("strains.id"), nullable=False
    )
    seed_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(), ForeignKey("seeds.id")
    )
    name: Mapped[str]
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date)
    has_started: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[GrowStatus] = mapped_column(
        Enum(GrowStatus, name="grow_status"), default=GrowStatus.planned
    )
    medium: Mapped[str | None]
    lighting: Mapped[str | None]
    nutrients: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    user: Mapped["User"] = relationship(back_populates="grows")
    strain: Mapped["Strain"] = relationship(back_populates="grows")
    seed: Mapped["Seed | None"] = relationship(back_populates="grows")
    events: Mapped[list["GrowEvent"]] = relationship(
        back_populates="grow", cascade="all, delete-orphan"
    )
    images: Mapped[list["GrowImage"]] = relationship(
        back_populates="grow", cascade="all, delete-orphan"
    )
    weeks: Mapped[list["GrowWeek"]] = relationship(
        back_populates="grow", cascade="all, delete-orphan"
    )
    harvest: Mapped["GrowHarvest | None"] = relationship(
        back_populates="grow", cascade="all, delete-orphan", uselist=False
    )


class GrowWeek(Base):
    __tablename__ = "grow_weeks"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(), primary_key=True, default=uuid.uuid4)
    grow_id: Mapped[uuid.UUID] = mapped_column(Uuid(), ForeignKey("grows.id"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(), ForeignKey("users.id"), nullable=False)
    entry_date: Mapped[date | None] = mapped_column(Date)
    week_number: Mapped[int] = mapped_column(Integer)
    notes: Mapped[str | None] = mapped_column(Text)
    fertilizer: Mapped[str | None]
    watering: Mapped[str | None]
    light_intensity: Mapped[str | None]
    light_cycle: Mapped[str | None]
    temperature: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    grow: Mapped["Grow"] = relationship(back_populates="weeks")
    user: Mapped["User"] = relationship()
    images: Mapped[list["GrowImage"]] = relationship(back_populates="grow_week", cascade="all, delete-orphan")


class GrowHarvest(Base):
    __tablename__ = "grow_harvests"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(), primary_key=True, default=uuid.uuid4)
    grow_id: Mapped[uuid.UUID] = mapped_column(Uuid(), ForeignKey("grows.id"), nullable=False, unique=True)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(), ForeignKey("users.id"), nullable=False)
    harvest_date: Mapped[date] = mapped_column(Date, default=date.today)
    weight: Mapped[float | None] = mapped_column(Float)
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    grow: Mapped["Grow"] = relationship(back_populates="harvest")
    user: Mapped["User"] = relationship()
    images: Mapped[list["GrowImage"]] = relationship(back_populates="grow_harvest", cascade="all, delete-orphan")


class GrowEvent(Base):
    __tablename__ = "grow_events"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), ForeignKey("users.id"), nullable=False
    )
    grow_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(), ForeignKey("grows.id"), nullable=False
    )
    event_date: Mapped[date] = mapped_column(Date, default=date.today)
    event_type: Mapped[GrowEventType] = mapped_column(
        Enum(GrowEventType, name="grow_event_type"), default=GrowEventType.note
    )
    description: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    user: Mapped["User"] = relationship(back_populates="grow_events")
    grow: Mapped["Grow"] = relationship(back_populates="events")
    images: Mapped[list["GrowImage"]] = relationship(
        back_populates="grow_event", cascade="all, delete-orphan"
    )


class AppSetting(Base):
    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(primary_key=True)
    value: Mapped[str]


class GrowImage(Base):
    __tablename__ = "grow_images"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(), ForeignKey("users.id"), nullable=False)
    grow_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(), ForeignKey("grows.id"))
    grow_event_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(), ForeignKey("grow_events.id"))
    grow_week_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(), ForeignKey("grow_weeks.id"))
    grow_harvest_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(), ForeignKey("grow_harvests.id"))
    strain_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(), ForeignKey("strains.id"))
    seed_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(), ForeignKey("seeds.id"))
    file_path: Mapped[str]
    file_name: Mapped[str]
    file_size: Mapped[int] = mapped_column(Integer)
    mime_type: Mapped[str]
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    user: Mapped["User"] = relationship(back_populates="images")
    grow: Mapped["Grow | None"] = relationship(back_populates="images")
    grow_event: Mapped["GrowEvent | None"] = relationship(back_populates="images")
    grow_week: Mapped["GrowWeek | None"] = relationship(back_populates="images")
    grow_harvest: Mapped["GrowHarvest | None"] = relationship(back_populates="images")
    strain: Mapped["Strain | None"] = relationship(back_populates="images")
    seed: Mapped["Seed | None"] = relationship(back_populates="images")


class Source(Base):
    __tablename__ = "sources"
    withdrawal: Mapped["SourceWithdrawal | None"] = relationship(lazy="joined")
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    # Only curated public references have no owner. Visibility is immutable.
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(default=1)


class SourceVersion(Base):
    __tablename__ = "source_versions"
    __table_args__ = (UniqueConstraint("source_id", "version"),)
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    source_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sources.id", ondelete="CASCADE"))
    version: Mapped[int]
    title: Mapped[str]
    source_type: Mapped[str]
    url: Mapped[str | None]
    document_ref: Mapped[str | None]
    locator: Mapped[str | None]
    notes: Mapped[str | None]
    retrieved_at: Mapped[date | None]
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)


class Assertion(Base):
    __tablename__ = "assertions"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(default=1)


class AssertionVersion(Base):
    __tablename__ = "assertion_versions"
    tag: Mapped["ClaimTag | None"] = relationship(lazy="joined")
    __table_args__ = (UniqueConstraint("assertion_id", "version"),)
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    assertion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assertions.id", ondelete="CASCADE"))
    version: Mapped[int]
    source_version_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("source_versions.id"), index=True)
    raw_statement: Mapped[str]
    locator: Mapped[str | None]
    review_status: Mapped[str] = mapped_column(default="unreviewed")
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)


class StrainAssertion(Base):
    __tablename__ = "strain_assertions"
    __table_args__ = (UniqueConstraint("strain_id", "assertion_id"),)
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    strain_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("strains.id", ondelete="CASCADE"))
    assertion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assertions.id", ondelete="CASCADE"))


class AuditEvent(Base):
    __tablename__ = "audit_events"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    action: Mapped[str]
    object_id: Mapped[uuid.UUID]
    version: Mapped[int]
    strain_id: Mapped[uuid.UUID | None]
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)


class CatalogRelease(Base):
    __tablename__ = "compound_releases"
    version: Mapped[str] = mapped_column(String(48), primary_key=True)
    approved_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    approved_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


class Compound(Base):
    __tablename__ = "compounds"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(100), unique=True)
    catalog_version: Mapped[str] = mapped_column(ForeignKey("compound_releases.version"))
    entry: Mapped[str]
    name_de: Mapped[str]
    name_en: Mapped[str]
    chemical_class: Mapped[str]
    subclass: Mapped[str | None]
    specificity: Mapped[str]
    parent_compound_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("compounds.id"))
    cas: Mapped[str | None]
    pubchem_cid: Mapped[int | None]
    inchikey: Mapped[str | None]
    source_version_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("source_versions.id"))
    aliases: Mapped[list["CompoundAlias"]] = relationship(order_by="CompoundAlias.name", lazy="selectin")


class CompoundAlias(Base):
    __tablename__ = "compound_aliases"
    compound_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("compounds.id", ondelete="CASCADE"), primary_key=True)
    name: Mapped[str] = mapped_column(String(150), primary_key=True)
    language: Mapped[str] = mapped_column(String(8), primary_key=True)
    conflict: Mapped[bool] = mapped_column(default=False)


class CompoundAroma(Base):
    __tablename__ = "compound_aroma_assertions"
    compound_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("compounds.id", ondelete="CASCADE"), primary_key=True)
    term: Mapped[str] = mapped_column(String(64), primary_key=True)
    scope: Mapped[str]
    source_version_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("source_versions.id"))


class ChemicalProfile(Base):
    __tablename__ = "chemical_profiles"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    strain_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("strains.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(default=1)


class ProfileRevision(Base):
    __tablename__ = "chemical_profile_revisions"
    __table_args__ = (
        UniqueConstraint("profile_id", "version"),
        CheckConstraint("(scope='strain_reference' AND sample_ref IS NULL AND lot_ref IS NULL) OR "
                        "(scope='sample' AND sample_ref IS NOT NULL AND lot_ref IS NULL) OR "
                        "(scope='material_lot' AND lot_ref IS NOT NULL AND sample_ref IS NULL)"),
    )
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    profile_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chemical_profiles.id", ondelete="CASCADE"))
    version: Mapped[int]
    source_version_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("source_versions.id"), index=True)
    scope: Mapped[str]
    sample_ref: Mapped[str | None]
    lot_ref: Mapped[str | None]
    original_label: Mapped[str | None]
    profile_date: Mapped[date | None]
    matrix: Mapped[str | None]
    basis: Mapped[str | None]
    laboratory: Mapped[str | None]
    report_id: Mapped[str | None]
    method: Mapped[str | None]
    context: Mapped[str | None]
    removed: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    values: Mapped[list["ProfileValue"]] = relationship(order_by="ProfileValue.position",lazy="selectin")


class AnalyteDefinition(Base):
    __tablename__ = "analyte_definitions"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    revision_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chemical_profile_revisions.id",ondelete="CASCADE"))
    name: Mapped[str]


class ProfileValue(Base):
    __tablename__ = "profile_values"
    __table_args__ = (
        CheckConstraint("(compound_id IS NULL) <> (analyte_id IS NULL)"),
        UniqueConstraint("revision_id","compound_id"),
    )
    revision_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chemical_profile_revisions.id",ondelete="CASCADE"), primary_key=True)
    position: Mapped[int] = mapped_column(primary_key=True)
    compound_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("compounds.id"), index=True)
    analyte_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("analyte_definitions.id",ondelete="CASCADE"))
    definition: Mapped[AnalyteDefinition | None] = relationship(lazy="joined")
    result_state: Mapped[str]
    original_result: Mapped[str | None]
    value: Mapped[str | None]
    value_key: Mapped[str | None]
    unit: Mapped[str | None]
    lod: Mapped[str | None]
    loq: Mapped[str | None]


class ClaimTag(Base):
    __tablename__ = "claim_tags"
    revision_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assertion_versions.id", ondelete="CASCADE"), primary_key=True)
    effect: Mapped[str] = mapped_column(index=True)
    polarity: Mapped[str]


class SourceWithdrawal(Base):
    __tablename__ = "source_withdrawals"
    source_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sources.id", ondelete="CASCADE"), primary_key=True)
    withdrawn_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


class EvidenceRecord(Base):
    __tablename__ = "evidence_records"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    compound_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("compounds.id"), index=True)
    source_version_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("source_versions.id"), index=True)
    catalog_version: Mapped[str]
    curator_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    withdrawn_at: Mapped[datetime | None]
    release_key: Mapped[str | None] = mapped_column(String(120), unique=True)
    effect: Mapped[str] = mapped_column(index=True)
    study_type: Mapped[str]
    material: Mapped[str]
    direction: Mapped[str]
    locator: Mapped[str]
    population: Mapped[str]
    endpoint: Mapped[str]
    summary: Mapped[str]
    limitations: Mapped[str]
    # Optional translated display strings for the reviewed bilingual starter cards.
    translation: Mapped[dict | None] = mapped_column(JSON)
    secondary: Mapped[bool] = mapped_column(default=False)
    context_only: Mapped[bool] = mapped_column(default=False)


class Origin(Base):
    __tablename__ = "origins"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    strain_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("strains.id"), index=True)
    revision_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assertion_versions.id"), index=True)
    hypothesis: Mapped[str] = mapped_column(index=True)
    period: Mapped[str | None]
    comment: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    reviews: Mapped[list[dict]] = mapped_column(JSON, default=list)
    withdrawn: Mapped[bool] = mapped_column(default=False)
    parents: Mapped[list["OriginSlot"]] = relationship(lazy="selectin", order_by="OriginSlot.position")


class OriginSlot(Base):
    __tablename__ = "origin_slots"
    __table_args__ = (
        UniqueConstraint("origin_id", "position"),
        CheckConstraint("strain_id IS NULL OR external IS NULL"),
    )
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    origin_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("origins.id", ondelete="CASCADE"), index=True)
    position: Mapped[int]
    strain_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("strains.id"), index=True)
    external: Mapped[str | None]
    role: Mapped[str | None]


class CollectionObject(Base):
    __tablename__ = "collection_objects"
    __table_args__ = (
        CheckConstraint(
            "(kind='accession' AND parent_id IS NULL AND seed_id IS NULL AND grow_id IS NULL) OR "
            "(kind='lot' AND parent_id IS NOT NULL AND grow_id IS NULL) OR "
            "(kind='specimen' AND parent_id IS NOT NULL AND seed_id IS NULL AND acquired IS NULL)"
        ),
        CheckConstraint("parent_id IS NULL OR parent_id != id"),
    )
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    strain_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("strains.id"), index=True)
    kind: Mapped[str]
    label: Mapped[str]
    parent_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("collection_objects.id"), index=True)
    seed_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("seeds.id"), index=True)
    grow_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("grows.id"), index=True)
    acquired: Mapped[str | None]
    notes: Mapped[str | None]
    source_version_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("source_versions.id"))
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    archived_at: Mapped[datetime | None]
    archive_reason: Mapped[str | None]


class Observation(Base):
    __tablename__ = "collection_observations"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    target_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("collection_objects.id"), index=True)
    source_version_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("source_versions.id"))
    trait: Mapped[str]
    value_type: Mapped[str]
    value: Mapped[str | None]
    unit: Mapped[str | None]
    vocabulary: Mapped[list[str] | None] = mapped_column(JSON)
    observed: Mapped[str | None]
    observer: Mapped[str | None]
    method: Mapped[str]
    basis: Mapped[str]
    notes: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    archived_at: Mapped[datetime | None]
    archive_reason: Mapped[str | None]
