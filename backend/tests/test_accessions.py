from uuid import UUID

from sqlalchemy import select

from app.backup import build_backup, restore_backup
from app.models import Strain, User
from tests.test_search_explain import research as research


async def test_collection_identity(research, session):
    call, _, sid, ref = research
    path = f"/strains/{sid}/collection"
    seed = await call("/seeds", dict(strain_id=sid, quantity=7, purchase_date="2020-05-01"), 201)
    assert (await call(path))["objects"] == []
    a = await call(
        path,
        dict(kind="accession", label="Demo", acquired="2019", source_id=ref["id"], source_version=1),
        201,
    )
    lot = dict(kind="lot", label="Demo", parent_id=a["id"], seed_id=seed["id"])
    row = await call(path, lot, 201)
    assert a["id"] != row["id"] and row["acquired"] is None
    await call(path, dict(lot, label="Duplicate"), 409)
    await call(path, dict(kind="specimen", label="Bad", parent_id=a["id"]), 422)
    await call(path, status=404, actor=1)
    await call("/seeds/" + seed["id"], method="DELETE", status=409)
    await call("/strains/" + sid, method="DELETE", status=409)
    assert len((await call(path))["objects"]) == 2
    specimen = await call(path, dict(kind="specimen", label="Demo", parent_id=row["id"]), 201)
    assert (await call("/seeds/" + seed["id"]))["quantity"] == 7
    observation = dict(
        target_id=row["id"],
        trait="Test",
        value_type="number",
        value="0.00100",
        unit="mm",
        observed="2021-06",
        method="Synthetic",
        observer="Robin",
        basis="direct",
    )
    await call(path + "/observations", observation, 201)
    owner = await session.scalar(
        select(User).join(Strain, Strain.user_id == User.id).where(Strain.id == UUID(sid))
    )
    await session.commit()
    await restore_backup(session, owner, await build_backup(session, owner))
    new = (await call("/strains"))["items"][0]["id"]
    result = await call(f"/strains/{new}/collection")
    by_kind = {r["kind"]: r for r in result["objects"]}
    assert len(by_kind) == 3 and by_kind["specimen"]["parent_id"] == by_kind["lot"]["id"]
    assert by_kind["specimen"]["id"] != specimen["id"]
    assert (await call("/seeds/" + by_kind["lot"]["seed_id"]))["quantity"] == 7
    assert len(result["observations"]) == 1
    assert result["observations"][0]["target_id"] == by_kind["lot"]["id"]
    assert result["observations"][0]["value"] == "0.00100"


async def test_collection_validation(research):
    call, _, sid, ref = research
    path = f"/strains/{sid}/collection"
    other = await call("/strains", dict(name="Other"), 201, actor=1)
    foreign = f"/strains/{other['id']}/collection"
    data = dict(kind="accession", label="A")
    await call(path, dict(data, acquired="2025-02-29"), 422)
    a = await call(path, data, 201)
    await call(foreign, dict(kind="lot", parent_id=a["id"], label="B"), 404, actor=1)
    await call(foreign, dict(data, source_id=ref["id"], source_version=1), 404, actor=1)
    obs = dict(
        target_id=a["id"],
        trait="Label",
        method="Read",
        basis="source",
        source_id=ref["id"],
        source_version=1,
    )
    route = path + "/observations"
    await call(route, dict(obs, value_type="number", value="NaN", unit="cm"), 422)
    await call(route, dict(obs, value_type="number", value="1"), 422)
    await call(route, dict(obs, value_type="category", value="Y", vocabulary=["A", "B"]), 422)
    await call(route, dict(obs, value_type="missing", value="0"), 422)
    await call(route, dict(obs, value_type="missing"), 201)
    await call(route, dict(obs, value_type="category", value="B", vocabulary=["A", "B"]), 201)
    await call(path + "/" + a["id"] + "/archive", dict(reason="Test"), 200)
    await call(path, dict(kind="lot", parent_id=a["id"], label="B"), 409)
    assert (await call(path))["objects"][0]["archived_at"]


async def test_multiple_specimens_per_grow(research):
    call, _, sid, ref = research
    path = f"/strains/{sid}/collection"
    seed = await call("/seeds", dict(strain_id=sid, quantity=4), 201)
    grow = await call(
        "/grows", dict(name="Synthetic", strain_id=sid, start_date="2025-01-01", seed_id=seed["id"]), 201
    )
    a = await call(path, dict(kind="accession", label="Demo"), 201)
    lot = await call(path, dict(kind="lot", label="Group", parent_id=a["id"]), 201)
    for label in ["One", "Two"]:
        await call(path, dict(kind="specimen", parent_id=lot["id"], label=label, grow_id=grow["id"]), 201)
    await call(path + "/" + lot["id"] + "/archive", dict(reason="Test"), 409)
    await call("/grows/" + grow["id"], status=409, method="DELETE")
    await call("/seeds/" + seed["id"], status=409, method="DELETE")
    linked = path + "/grows/" + grow["id"] + "/specimens"
    assert [o["label"] for o in await call(linked)] == ["One", "Two"]
    await call(linked, status=404, actor=1)
    result = await call(path)
    assert len([r for r in result["objects"] if r["grow_id"] == grow["id"]]) == 2
    assert (await call("/seeds/" + seed["id"]))["quantity"] == 4
    other = await call("/strains", dict(name="Demo"), 201)
    await call(
        path,
        dict(
            kind="lot",
            label="Cross",
            parent_id=a["id"],
            seed_id=(await call("/seeds", dict(strain_id=other["id"]), 201))["id"],
        ),
        404,
    )


async def test_second_database_and_invalid_backup(research, session, tmp_path):
    import io
    import json
    import zipfile

    import pytest
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.backup import BackupValidationError
    from app.database import Base
    from app.services.collection import links, read
    from tests.test_sources import repack

    call, _, sid, ref = research
    path = f"/strains/{sid}/collection"
    seed = await call("/seeds", dict(strain_id=sid, quantity=10), 201)
    grow = await call("/grows", dict(name="Demo", strain_id=sid, start_date="2025-01-01"), 201)
    a = await call(path, dict(kind="accession", label="Original"), 201)
    b = await call(path, dict(kind="lot", label="B", parent_id=a["id"], seed_id=seed["id"]), 201)
    for label in ["S1", "S2"]:
        await call(path, dict(kind="specimen", label=label, parent_id=b["id"], grow_id=grow["id"]), 201)
    obs = await call(
        path + "/observations",
        dict(
            target_id=b["id"],
            basis="source",
            source_id=ref["id"],
            source_version=1,
            trait="Archived",
            value_type="text",
            value="Test",
            method="Synthetic",
        ),
        201,
    )
    await call(path + "/observations/" + obs["id"] + "/archive", dict(reason="Correction"))
    user = await session.scalar(
        select(User).join(Strain, Strain.user_id == User.id).where(Strain.id == UUID(sid))
    )
    await session.commit()
    backup = await build_backup(session, user)
    payload = json.loads(zipfile.ZipFile(io.BytesIO(backup)).read("backup.json"))
    assert payload["version"] == 6
    inventory = payload["references"].pop("inventory")
    payload["version"] = 5
    with pytest.raises(BackupValidationError):
        await restore_backup(session, user, repack(payload))
    payload["version"] = 6
    payload["references"]["inventory"] = inventory
    inventory["observations"][0]["target_id"] = ref["id"]
    with pytest.raises(BackupValidationError):
        await restore_backup(session, user, repack(payload))
    assert len((await call(path))["objects"]) == 4
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'target.db'}")
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        async with async_sessionmaker(engine, expire_on_commit=False)() as db:
            actor = User(username="new", email="new@example.org", hashed_password="-")
            db.add(actor)
            await db.flush()
            await restore_backup(db, actor, backup)
            result = await read(db, actor)
            lot = next(o for o in result.objects if o.kind == "lot")
            refs = await links(db, actor, lot.strain_id)
            assert refs.seeds[0].quantity == 10 and refs.seeds[0].id == lot.seed_id
            assert len([o for o in result.objects if o.grow_id == refs.grows[0].id]) == 2
            assert result.observations[0].target_id == lot.id
            assert result.observations[0].archive_reason == "Correction"
            assert result.observations[0].source_id != UUID(ref["id"])
            assert result.observations[0].source_title == ref["title"]
    finally:
        await engine.dispose()


async def test_concurrent_lot_assignment(tmp_path):
    import asyncio

    from fastapi import HTTPException
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.database import Base
    from app.models import Seed
    from app.services.collection import ObjectInput, create, read

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'lots.db'}")
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        factory = async_sessionmaker(engine, expire_on_commit=False)
        async with factory.begin() as db:
            user = User(username="demo", email="demo@example.org", hashed_password="-")
            db.add(user)
            await db.flush()
            strain = Strain(name="A", user_id=user.id)
            db.add(strain)
            await db.flush()
            seed = Seed(user_id=user.id, strain_id=strain.id, quantity=9)
            db.add(seed)
            accession = await create(db, user, strain.id, ObjectInput(kind="accession", label="Demo"))

        async def submit(label):
            try:
                async with factory.begin() as db:
                    actor = await db.get(User, user.id)
                    await create(
                        db,
                        actor,
                        strain.id,
                        ObjectInput(kind="lot", label=label, parent_id=accession.id, seed_id=seed.id),
                    )
                return 201
            except HTTPException as error:
                return error.status_code

        assert sorted(await asyncio.gather(submit("A"), submit("B"))) == [201, 409]
        async with factory() as db:
            assert len((await read(db, user, strain.id)).objects) == 2
            assert (await db.get(Seed, seed.id)).quantity == 9
    finally:
        await engine.dispose()
