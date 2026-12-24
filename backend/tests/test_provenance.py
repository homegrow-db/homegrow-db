from uuid import UUID

from sqlalchemy import select

from app.backup import build_backup, restore_backup
from app.models import Strain, User
from tests.test_search_explain import research as research


async def test_origins(research, session):
    call, _, a, ref = research
    b = (await call("/strains", {"name": "Synthetic"}, 201))["id"]
    statement = await call("/assertions", dict(source_id=ref["id"], raw_statement="Example"), 201)
    path = f"/strains/{a}/provenance"
    other = f"/strains/{b}/provenance"
    data = dict(
        assertion_id=statement["id"],
        assertion_version=1,
        hypothesis="A",
        parents=[{"strain_id": b}, {}, {}, {"external": "Synthetic"}],
    )
    await call(path, data, 404, actor=1)
    await call(path, dict(data, parents=[{}, {"strain_id": a}]), 409)
    assert not await call(path)
    entry = await call(path, data, 201)
    assert len({p["id"] for p in entry["parents"]}) == 4
    reverse = dict(data, parents=[{"strain_id": a}])
    await call(other, reverse, 409)
    await call(other, dict(reverse, hypothesis="B"), 201)
    await call("/strains/" + b, method="DELETE", status=409)
    review = dict(expected_version=1, decision="disputed", scope="Document", reason="Contradiction")
    await call(path + "/" + entry["id"] + "/review", review)
    await call(path + "/" + entry["id"] + "/review", review, 409)
    await call(
        "/assertions/" + statement["id"], dict(expected_version=1, raw_statement="Updated"), method="PATCH"
    )
    assert (await call(path))[0]["statement"]["raw_statement"] == "Example"
    owner = await session.scalar(
        select(User).join(Strain, Strain.user_id == User.id).where(Strain.id == UUID(a))
    )
    await session.commit()
    await restore_backup(session, owner, await build_backup(session, owner))
    rows = [
        r
        for s in (await call("/strains"))["items"]
        for r in await call("/strains/" + s["id"] + "/provenance")
    ]
    restored = next(r for r in rows if r["hypothesis"] == "A")
    assert restored["reviews"][0]["decision"] == "disputed"
    assert restored["parents"][0]["strain_id"] != b
    assert restored["statement"]["raw_statement"] == "Example"


async def test_parallel_cycle(tmp_path):
    import asyncio

    from fastapi import HTTPException
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.database import Base
    from app.services.assertions import write_assertion
    from app.services.provenance import Claim, create
    from app.services.sources import write_source
    from app.source_schemas import AssertionCreate, SourceCreate

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'parallel.db'}")
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        sessions = async_sessionmaker(engine, expire_on_commit=False)
        async with sessions.begin() as db:
            user = User(username="demo", email="demo@example.org", hashed_password="-")
            db.add(user)
            await db.flush()
            a, b = [Strain(name=n, user_id=user.id) for n in ("A", "B")]
            db.add_all([a, b])
            source = await write_source(db, user, SourceCreate(title="Demo", source_type="user_assertion"))
            statement = await write_assertion(
                db, user, AssertionCreate(source_id=source.id, raw_statement="Demo")
            )

        async def submit(child, parent):
            try:
                async with sessions.begin() as db:
                    actor = await db.get(User, user.id)
                    await create(
                        db,
                        actor,
                        child,
                        Claim(
                            assertion_id=statement.id,
                            assertion_version=1,
                            hypothesis="A",
                            parents=[{"strain_id": parent}],
                        ),
                    )
                return 201
            except HTTPException as error:
                return error.status_code

        assert sorted(await asyncio.gather(submit(a.id, b.id), submit(b.id, a.id))) == [201, 409]
    finally:
        await engine.dispose()


async def test_reference_permissions_and_withdrawal(research):
    call, _, a, ref = research
    path = f"/strains/{a}/provenance"
    other = await call("/strains", {"name": "Private"}, 201, actor=1)
    statement = await call("/assertions", dict(source_id=ref["id"], raw_statement="Demo"), 201)
    data = dict(assertion_id=statement["id"], assertion_version=1, hypothesis="A", parents=[{}])
    await call(path, dict(data, parents=[{}, {"strain_id": other["id"]}]), 404)
    await call(path, dict(data, parents=[{"strain_id": a, "external": "X"}]), 422)
    await call(path, status=404, actor=1)
    assert not await call(path)
    entry = await call(path, data, 201)
    await call(path, dict(data, hypothesis="B"), 201)
    assert len(await call(path, limit=1, skip=1)) == 1
    assert (await call(path, hypothesis="A"))[0]["id"] == entry["id"]
    review = dict(expected_version=1, decision="withdrawn", scope="Document", reason="Replaced")
    await call(path + "/" + entry["id"] + "/review", review)
    await call(path + "/" + entry["id"] + "/review", dict(review, expected_version=2), 409)
    await call("/sources/" + ref["id"] + "/withdraw", {"expected_version": 1}, 204)
    await call(path, data, 404)
    assert all(r["source_withdrawn"] for r in await call(path))


async def test_portable_archive(research, session, tmp_path):
    import io
    import json
    import zipfile

    import pytest
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.backup import BackupValidationError
    from app.database import Base
    from app.services.provenance import detail, query
    from tests.test_sources import repack

    call, _, a, ref = research
    statement = await call("/assertions", dict(source_id=ref["id"], raw_statement="Demo"), 201)
    path = f"/strains/{a}/provenance"
    await call(
        path,
        dict(
            assertion_id=statement["id"],
            assertion_version=1,
            hypothesis="A",
            parents=[{"external": "External"}],
        ),
        201,
    )
    owner = await session.scalar(
        select(User).join(Strain, Strain.user_id == User.id).where(Strain.id == UUID(a))
    )
    await session.commit()
    backup = await build_backup(session, owner)
    payload = json.loads(zipfile.ZipFile(io.BytesIO(backup)).read("backup.json"))
    slot = payload["references"]["origins"][0]["parents"][0]
    slot.update(strain_id=a, external=None)
    with pytest.raises(BackupValidationError):
        await restore_backup(session, owner, repack(payload))
    assert len(await call(path)) == 1
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'restore.db'}")
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        async with async_sessionmaker(engine, expire_on_commit=False)() as db:
            user = User(username="new", email="new@example.org", hashed_password="-")
            db.add(user)
            await db.flush()
            await restore_backup(db, user, backup)
            entry = detail((await db.execute(query(user))).one())
            assert entry.parents[0].external == "External"
            assert entry.statement.raw_statement == "Demo"
            assert entry.strain_id != UUID(a)
    finally:
        await engine.dispose()
