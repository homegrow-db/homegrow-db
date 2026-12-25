"""collection archive

Revision ID: 877263d3abc4
Revises: a15203dc8f71
Create Date: 2026-12-24 15:29:58.669466

"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "877263d3abc4"
down_revision: Union[str, Sequence[str], None] = "a15203dc8f71"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def shared():
    return [
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), index=True, nullable=False),
        sa.Column("source_version_id", sa.Uuid(), sa.ForeignKey("source_versions.id")),
        sa.Column("notes", sa.String()),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("archived_at", sa.DateTime()),
        sa.Column("archive_reason", sa.String()),
    ]


def upgrade() -> None:
    op.create_table(
        "collection_objects",
        *shared(),
        sa.Column("strain_id", sa.Uuid(), sa.ForeignKey("strains.id"), index=True, nullable=False),
        sa.Column("parent_id", sa.Uuid(), sa.ForeignKey("collection_objects.id"), index=True),
        sa.Column("seed_id", sa.Uuid(), sa.ForeignKey("seeds.id"), index=True),
        sa.Column("grow_id", sa.Uuid(), sa.ForeignKey("grows.id"), index=True),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("label", sa.String(), nullable=False),
        sa.Column("acquired", sa.String()),
        sa.CheckConstraint(
            "(kind='accession' AND parent_id IS NULL AND seed_id IS NULL AND grow_id IS NULL) OR "
            "(kind='lot' AND parent_id IS NOT NULL AND grow_id IS NULL) OR "
            "(kind='specimen' AND parent_id IS NOT NULL AND seed_id IS NULL AND acquired IS NULL)"
        ),
        sa.CheckConstraint("parent_id IS NULL OR parent_id != id"),
    )
    op.create_table(
        "collection_observations",
        *shared(),
        sa.Column(
            "target_id", sa.Uuid(), sa.ForeignKey("collection_objects.id"), index=True, nullable=False
        ),
        sa.Column("trait", sa.String(), nullable=False),
        sa.Column("value_type", sa.String(), nullable=False),
        sa.Column("value", sa.String()),
        sa.Column("unit", sa.String()),
        sa.Column("vocabulary", sa.JSON()),
        sa.Column("observed", sa.String()),
        sa.Column("observer", sa.String()),
        sa.Column("method", sa.String(), nullable=False),
        sa.Column("basis", sa.String(), nullable=False),
    )


def downgrade() -> None:
    if op.get_bind().execute(sa.text("SELECT 1 FROM collection_objects LIMIT 1")).first():
        raise RuntimeError("Refusing to discard collection data")
    op.drop_table("collection_observations")
    op.drop_table("collection_objects")
