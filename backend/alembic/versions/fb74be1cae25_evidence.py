"""Curated evidence, claim tags and source withdrawals."""

import sqlalchemy as sa

from alembic import op

revision = "fb74be1cae25"
down_revision = "a6c841ad90f3"


def upgrade() -> None:
    op.create_table(
        "source_withdrawals",
        sa.Column("source_id", sa.Uuid(), nullable=False),
        sa.Column("withdrawn_at", sa.DateTime(), nullable=False),
        sa.Column("actor_id", sa.Uuid(), nullable=True),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["source_id"], ["sources.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("source_id"),
    )
    op.create_table(
        "claim_tags",
        sa.Column("revision_id", sa.Uuid(), nullable=False),
        sa.Column("effect", sa.String(), nullable=False),
        sa.Column("polarity", sa.String(), nullable=False),
        sa.ForeignKeyConstraint(["revision_id"], ["assertion_versions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("revision_id"),
    )
    op.create_index(op.f("ix_claim_tags_effect"), "claim_tags", ["effect"], unique=False)
    op.create_table(
        "evidence_records",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("compound_id", sa.Uuid(), nullable=False),
        sa.Column("source_version_id", sa.Uuid(), nullable=False),
        sa.Column("catalog_version", sa.String(), nullable=False),
        sa.Column("curator_id", sa.Uuid(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(), nullable=False),
        sa.Column("withdrawn_at", sa.DateTime(), nullable=True),
        sa.Column("release_key", sa.String(length=120), nullable=True),
        sa.Column("effect", sa.String(), nullable=False),
        sa.Column("study_type", sa.String(), nullable=False),
        sa.Column("material", sa.String(), nullable=False),
        sa.Column("direction", sa.String(), nullable=False),
        sa.Column("locator", sa.String(), nullable=False),
        sa.Column("population", sa.String(), nullable=False),
        sa.Column("endpoint", sa.String(), nullable=False),
        sa.Column("summary", sa.String(), nullable=False),
        sa.Column("limitations", sa.String(), nullable=False),
        sa.Column("translation", sa.JSON(), nullable=True),
        sa.Column("secondary", sa.Boolean(), nullable=False),
        sa.Column("context_only", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["compound_id"],
            ["compounds.id"],
        ),
        sa.ForeignKeyConstraint(["curator_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(
            ["source_version_id"],
            ["source_versions.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("release_key"),
    )
    op.create_index(
        op.f("ix_evidence_records_compound_id"), "evidence_records", ["compound_id"], unique=False
    )
    op.create_index(op.f("ix_evidence_records_effect"), "evidence_records", ["effect"], unique=False)
    op.create_index(
        op.f("ix_evidence_records_source_version_id"),
        "evidence_records",
        ["source_version_id"],
        unique=False,
    )


def downgrade() -> None:
    for table in ("claim_tags", "source_withdrawals", "evidence_records"):
        if op.get_bind().execute(sa.text(f"SELECT 1 FROM {table} LIMIT 1")).first():
            raise RuntimeError("Refusing to discard evidence data")
    op.drop_index(op.f("ix_evidence_records_source_version_id"), table_name="evidence_records")
    op.drop_index(op.f("ix_evidence_records_effect"), table_name="evidence_records")
    op.drop_index(op.f("ix_evidence_records_compound_id"), table_name="evidence_records")
    op.drop_table("evidence_records")
    op.drop_index(op.f("ix_claim_tags_effect"), table_name="claim_tags")
    op.drop_table("claim_tags")
    op.drop_table("source_withdrawals")
