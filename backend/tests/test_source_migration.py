import sqlite3
from datetime import date

from alembic.config import Config
from sqlalchemy import create_engine, inspect

from alembic import command
from app import models
from app.database import Base

NEW = {
    "collection_objects", "collection_observations",
    "origins", "origin_slots",
    "claim_tags","source_withdrawals","evidence_records",
    "chemical_profiles", "chemical_profile_revisions", "profile_values", "analyte_definitions",
    "compound_releases", "compounds", "compound_aliases", "compound_aroma_assertions",
    "sources",
    "source_versions",
    "assertions",
    "assertion_versions",
    "strain_assertions",
    "audit_events",
}


def test_additive_upgrade(tmp_path):
    path = tmp_path / "synthetic.db"
    engine = create_engine(f"sqlite:///{path}")
    Base.metadata.create_all(
        engine, tables=[t for t in Base.metadata.sorted_tables if t.name not in NEW]
    )
    with engine.begin() as conn:
        assert conn.exec_driver_sql("pragma foreign_keys").scalar() == 1
        conn.execute(
            models.User.__table__.insert().values(
                username="test", email="test@example.org", hashed_password="-"
            )
        )
        user = conn.execute(models.User.__table__.select()).first()
        conn.execute(models.Strain.__table__.insert().values(user_id=user.id, name="Test"))
        strain = conn.execute(models.Strain.__table__.select()).first()
        conn.execute(
            models.Seed.__table__.insert().values(user_id=user.id, strain_id=strain.id, quantity=7)
        )
        conn.execute(
            models.Grow.__table__.insert().values(
                user_id=user.id, strain_id=strain.id, name="Test", start_date=date(2026, 1, 1)
            )
        )
        seed_id = conn.execute(models.Seed.__table__.select()).first().id
        grow_id = conn.execute(models.Grow.__table__.select()).first().id
    config = Config("alembic.ini")
    config.set_main_option("sqlalchemy.url", f"sqlite+aiosqlite:///{path}")
    command.stamp(config, "a47e24693fb1")
    command.upgrade(config, "head")
    assert NEW <= set(inspect(engine).get_table_names())
    with sqlite3.connect(path) as db:
        assert db.execute(
            "select quantity from seeds join strains on strains.id=seeds.strain_id join grows on grows.strain_id=strains.id"
        ).fetchall() == [(7,)]
        assert db.execute("SELECT id FROM seeds").fetchall() == [(seed_id.hex,)]
        assert db.execute("SELECT id FROM grows").fetchall() == [(grow_id.hex,)]
        assert db.execute("SELECT count(*) FROM collection_objects").fetchone() == (0,)
        assert db.execute("pragma foreign_key_check").fetchall() == []
    command.downgrade(config, "a47e24693fb1")
    assert not NEW.intersection(inspect(engine).get_table_names())


async def test_unversioned_docker_startup(tmp_path, monkeypatch):
    from sqlalchemy.ext.asyncio import create_async_engine

    from app import main

    db = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'docker.db'}")
    monkeypatch.setattr(main, "engine", db)
    async with db.begin() as conn:
        old = [t for t in Base.metadata.sorted_tables if t.name not in NEW]
        await conn.run_sync(lambda c: Base.metadata.create_all(c, tables=old))
    await main.on_startup()
    await main.on_startup()
    async with db.connect() as conn:
        tables = await conn.run_sync(lambda c: set(inspect(c).get_table_names()))
        assert NEW <= tables
        assert "alembic_version" not in tables
        assert (await conn.exec_driver_sql("pragma foreign_keys")).scalar() == 1
    await db.dispose()
