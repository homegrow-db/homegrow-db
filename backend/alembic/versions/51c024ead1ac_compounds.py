"""Add the reviewed compound catalog without populating it."""

from alembic import op
import sqlalchemy as sa

revision = "51c024ead1ac"
down_revision = "d360531af2d1"


def upgrade() -> None:
    op.create_table(
        "compound_releases",
        sa.Column("version", sa.String(length=48), nullable=False),
        sa.Column("approved_at", sa.DateTime(), nullable=False),
        sa.Column("approved_by", sa.Uuid(), nullable=True),
        sa.ForeignKeyConstraint(["approved_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("version"),
    )
    op.create_table(
        "compounds",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("slug", sa.String(length=100), nullable=False),
        sa.Column("catalog_version", sa.String(length=48), nullable=False),
        sa.Column("entry", sa.String(), nullable=False),
        sa.Column("name_de", sa.String(), nullable=False),
        sa.Column("name_en", sa.String(), nullable=False),
        sa.Column("chemical_class", sa.String(), nullable=False),
        sa.Column("subclass", sa.String(), nullable=True),
        sa.Column("specificity", sa.String(), nullable=False),
        sa.Column("parent_compound_id", sa.Uuid(), nullable=True),
        sa.Column("cas", sa.String(), nullable=True),
        sa.Column("pubchem_cid", sa.Integer(), nullable=True),
        sa.Column("inchikey", sa.String(), nullable=True),
        sa.Column("source_version_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(
            ["catalog_version"],
            ["compound_releases.version"],
        ),
        sa.ForeignKeyConstraint(
            ["parent_compound_id"],
            ["compounds.id"],
        ),
        sa.ForeignKeyConstraint(
            ["source_version_id"],
            ["source_versions.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug"),
    )
    op.create_table(
        "compound_aliases",
        sa.Column("compound_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("language", sa.String(length=8), nullable=False),
        sa.Column("conflict", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(["compound_id"], ["compounds.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("compound_id", "name", "language"),
    )
    op.create_table(
        "compound_aroma_assertions",
        sa.Column("compound_id", sa.Uuid(), nullable=False),
        sa.Column("term", sa.String(length=64), nullable=False),
        sa.Column("scope", sa.String(), nullable=False),
        sa.Column("source_version_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(["compound_id"], ["compounds.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["source_version_id"],
            ["source_versions.id"],
        ),
        sa.PrimaryKeyConstraint("compound_id", "term"),
    )


def downgrade() -> None:
    if op.get_bind().execute(sa.text("SELECT 1 FROM compound_releases LIMIT 1")).first():
        raise RuntimeError("Refusing to discard imported compounds")
    op.drop_table("compound_aroma_assertions")
    op.drop_table("compound_aliases")
    op.drop_table("compounds")
    op.drop_table("compound_releases")
