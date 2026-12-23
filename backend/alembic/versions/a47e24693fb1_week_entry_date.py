"""Preserve old week numbers until the actual journal date is known."""
from alembic import op
from sqlalchemy import inspect

from app.grow_migration import add_week_entry_date

revision = "a47e24693fb1"
down_revision = "f3576ae841dc"


def upgrade() -> None:
    add_week_entry_date(op.get_bind())


def downgrade() -> None:
    if inspect(op.get_bind()).has_table("grow_weeks"):
        op.drop_column("grow_weeks", "entry_date")
