"""Private chemical profiles and exact reported measurements."""

from alembic import op
import sqlalchemy as sa

revision = "a6c841ad90f3"
down_revision = "51c024ead1ac"


def upgrade() -> None:
    op.create_table(
        "chemical_profiles",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("strain_id", sa.Uuid(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["strain_id"], ["strains.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_chemical_profiles_strain_id"), "chemical_profiles", ["strain_id"], unique=False
    )
    op.create_index(op.f("ix_chemical_profiles_user_id"), "chemical_profiles", ["user_id"], unique=False)
    op.create_table(
        "chemical_profile_revisions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("source_version_id", sa.Uuid(), nullable=False),
        sa.Column("scope", sa.String(), nullable=False),
        sa.Column("sample_ref", sa.String(), nullable=True),
        sa.Column("lot_ref", sa.String(), nullable=True),
        sa.Column("original_label", sa.String(), nullable=True),
        sa.Column("profile_date", sa.Date(), nullable=True),
        sa.Column("matrix", sa.String(), nullable=True),
        sa.Column("basis", sa.String(), nullable=True),
        sa.Column("laboratory", sa.String(), nullable=True),
        sa.Column("report_id", sa.String(), nullable=True),
        sa.Column("method", sa.String(), nullable=True),
        sa.Column("context", sa.String(), nullable=True),
        sa.Column("removed", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint(
            "(scope='strain_reference' AND sample_ref IS NULL AND lot_ref IS NULL) OR (scope='sample' AND sample_ref IS NOT NULL AND lot_ref IS NULL) OR (scope='material_lot' AND lot_ref IS NOT NULL AND sample_ref IS NULL)"
        ),
        sa.ForeignKeyConstraint(["profile_id"], ["chemical_profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["source_version_id"],
            ["source_versions.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("profile_id", "version"),
    )
    op.create_index(
        op.f("ix_chemical_profile_revisions_source_version_id"),
        "chemical_profile_revisions",
        ["source_version_id"],
        unique=False,
    )
    op.create_table(
        "analyte_definitions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("revision_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.ForeignKeyConstraint(["revision_id"], ["chemical_profile_revisions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "profile_values",
        sa.Column("revision_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("compound_id", sa.Uuid(), nullable=True),
        sa.Column("analyte_id", sa.Uuid(), nullable=True),
        sa.Column("result_state", sa.String(), nullable=False),
        sa.Column("original_result", sa.String(), nullable=True),
        sa.Column("value", sa.String(), nullable=True),
        sa.Column("value_key", sa.String(), nullable=True),
        sa.Column("unit", sa.String(), nullable=True),
        sa.Column("lod", sa.String(), nullable=True),
        sa.Column("loq", sa.String(), nullable=True),
        sa.CheckConstraint("(compound_id IS NULL) <> (analyte_id IS NULL)"),
        sa.ForeignKeyConstraint(["analyte_id"], ["analyte_definitions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["compound_id"],
            ["compounds.id"],
        ),
        sa.ForeignKeyConstraint(["revision_id"], ["chemical_profile_revisions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("revision_id", "position"),
        sa.UniqueConstraint("revision_id", "compound_id"),
    )
    op.create_index(op.f("ix_profile_values_compound_id"), "profile_values", ["compound_id"], unique=False)


def downgrade() -> None:
    if op.get_bind().execute(sa.text("SELECT 1 FROM chemical_profiles LIMIT 1")).first():
        raise RuntimeError("Refusing to discard chemical profiles")
    op.drop_index(op.f("ix_profile_values_compound_id"), table_name="profile_values")
    op.drop_table("profile_values")
    op.drop_table("analyte_definitions")
    op.drop_index(
        op.f("ix_chemical_profile_revisions_source_version_id"), table_name="chemical_profile_revisions"
    )
    op.drop_table("chemical_profile_revisions")
    op.drop_index(op.f("ix_chemical_profiles_user_id"), table_name="chemical_profiles")
    op.drop_index(op.f("ix_chemical_profiles_strain_id"), table_name="chemical_profiles")
    op.drop_table("chemical_profiles")
