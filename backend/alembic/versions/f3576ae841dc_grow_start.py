"""Remember the first grow start independently of later status changes."""
from alembic import op

from app.grow_migration import add_grow_start_flag

revision = "f3576ae841dc"
down_revision = "64c82ef2923a"


def upgrade() -> None:
    add_grow_start_flag(op.get_bind())


def downgrade() -> None:
    op.drop_column("grows", "has_started")
