"""Shared by direct Docker startup and Alembic upgrades."""
from sqlalchemy import Connection, inspect, text


def add_grow_start_flag(conn: Connection) -> None:
    if any(c["name"] == "has_started" for c in inspect(conn).get_columns("grows")):
        return
    conn.execute(text("ALTER TABLE grows ADD COLUMN has_started BOOLEAN NOT NULL DEFAULT FALSE"))
    conn.execute(text("UPDATE grows SET has_started = TRUE WHERE status <> 'planned'"))


def add_week_entry_date(conn: Connection) -> None:
    inspector = inspect(conn)
    if inspector.has_table("grow_weeks") and not any(
        c["name"] == "entry_date" for c in inspector.get_columns("grow_weeks")
    ):
        conn.execute(text("ALTER TABLE grow_weeks ADD COLUMN entry_date DATE"))
