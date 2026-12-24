"""Private, source-pinned strain provenance."""

import sqlalchemy as sa

from alembic import op

revision = "a15203dc8f71"
down_revision = "fb74be1cae25"


def upgrade():
    op.create_table(
        "origins",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
        ),
        sa.Column("strain_id", sa.Uuid(), sa.ForeignKey("strains.id"), nullable=False, index=True),
        sa.Column(
            "revision_id", sa.Uuid(), sa.ForeignKey("assertion_versions.id"), nullable=False, index=True
        ),
        sa.Column("hypothesis", sa.String(), nullable=False, index=True),
        sa.Column("period", sa.String()),
        sa.Column("comment", sa.String()),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("reviews", sa.JSON(), nullable=False),
        sa.Column("withdrawn", sa.Boolean(), nullable=False),
    )
    op.create_table(
        "origin_slots",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "origin_id",
            sa.Uuid(),
            sa.ForeignKey("origins.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("strain_id", sa.Uuid(), sa.ForeignKey("strains.id"), index=True),
        sa.Column("external", sa.String()),
        sa.Column("role", sa.String()),
        sa.UniqueConstraint("origin_id", "position"),
        sa.CheckConstraint("strain_id IS NULL OR external IS NULL"),
    )


def downgrade():
    if op.get_bind().execute(sa.text("SELECT 1 FROM origins LIMIT 1")).first():
        raise RuntimeError("Refusing to discard provenance")
    op.drop_table("origin_slots")
    op.drop_table("origins")
