"""Add optional strain flowering type."""
from alembic import op
import sqlalchemy as sa

revision = "64c82ef2923a"
down_revision = "43c6f60e699a"


def upgrade() -> None:
    columns = sa.inspect(op.get_bind()).get_columns("strains")
    if not any(column["name"] == "flowering_type" for column in columns):
        op.add_column("strains", sa.Column("flowering_type", sa.String(16)))


def downgrade() -> None:
    op.drop_column("strains", "flowering_type")
