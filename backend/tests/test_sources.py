import io
import json
import uuid
import zipfile

import pytest
from sqlalchemy import select, text

from app.auth import create_access_token
from app.backup import BackupValidationError, build_backup, restore_backup
from app.models import User

SOURCE = dict(title="Synthetic reference", source_type="literature", url="https://example.org/ref")


@pytest.fixture
async def actors(session, client):
    users = [
        User(
            username=uuid.uuid4().hex,
            email=f"{uuid.uuid4()}@example.org",
            hashed_password="-",
            is_superuser=i == 0,
        )
        for i in range(2)
    ]
    session.add_all(users)
    await session.commit()

    async def call(i, method, path, status=200, **body):
        r = await client.request(
            method,
            path,
            headers={"Authorization": "Bearer " + create_access_token(users[i].id)},
            json=body or None,
        )
        assert r.status_code == status, r.text
        return r.json() if r.content else None

    return users, call


async def test_isolation(actors):
    _, call = actors
    s = await call(0, "POST", "/sources", 201, **SOURCE, document_ref="secret")
    a = await call(0, "POST", "/assertions", 201, source_id=s["id"], raw_statement="private")
    for path in ["/sources/" + s["id"], "/assertions/" + a["id"]]:
        await call(1, "GET", path, 404)
        await call(1, "GET", path + "/history", 404)
        await call(
            1,
            "PATCH",
            path,
            404,
            expected_version=1,
            **({"title": "Other"} if "sources" in path else {"raw_statement": "Other"}),
        )
    assert (await call(1, "GET", "/sources?q=Synthetic"))["total"] == 0
    await call(1, "POST", "/assertions", 404, source_id=s["id"], raw_statement="bad")
    await call(1, "POST", "/sources", 403, **SOURCE, visibility="public")
    await call(0, "POST", "/sources", 422, **SOURCE, visibility="public", document_ref="secret")
    await call(1, "POST", "/sources", 422, **{**SOURCE, "url": "javascript:alert(1)"})
    public = await call(0, "POST", "/sources", 201, **SOURCE, visibility="public")
    await call(1, "GET", "/sources/" + public["id"])
    await call(1, "PATCH", "/sources/" + public["id"], 403, expected_version=1, title="Bad")
    await call(1, "POST", "/assertions", 201, source_id=public["id"], raw_statement="secret")
    assert (await call(0, "GET", "/assertions?source_id=" + public["id"]))["total"] == 0


async def test_history_links_and_backup(actors, session):
    users, call = actors
    s = await call(0, "POST", "/sources", 201, **SOURCE)
    path = "/sources/" + s["id"]
    a = await call(0, "POST", "/assertions", 201, source_id=s["id"], raw_statement="original")
    await call(0, "PATCH", path, expected_version=1, title="Corrected")
    await call(0, "PATCH", path, 409, expected_version=1, title="stale")
    assert [v["title"] for v in await call(0, "GET", path + "/history")] == [
        "Corrected",
        SOURCE["title"],
    ]
    ap = "/assertions/" + a["id"]
    assert (await call(0, "GET", ap))["source_version"] == 1
    await call(0, "PATCH", ap, expected_version=1, raw_statement="corrected")
    await call(0, "PATCH", ap, 409, expected_version=1, raw_statement="stale")
    strain = await call(0, "POST", "/strains", 201, name="Synthetic")
    link = "/strains/" + strain["id"] + "/assertions"
    await call(1, "POST", link, 404, assertion_id=a["id"])
    await call(0, "POST", link, 201, assertion_id=a["id"])
    await call(0, "POST", link, 409, assertion_id=a["id"])
    await call(1, "GET", link, 404)
    assert (await call(0, "GET", link))[0]["raw_statement"] == "corrected"
    await session.commit()
    data = await build_backup(session, users[0])
    payload = json.loads(zipfile.ZipFile(io.BytesIO(data)).read("backup.json"))
    assert payload["version"] == 3
    await restore_backup(session, users[0], data)
    new = (await call(0, "GET", "/strains"))["items"][0]
    link = "/strains/" + new["id"] + "/assertions"
    restored = (await call(0, "GET", link))[0]
    history = await call(0, "GET", "/assertions/" + restored["id"] + "/history")
    assert [v["raw_statement"] for v in history] == ["corrected", "original"]
    assert history[1]["source_title"] == SOURCE["title"]
    await call(0, "DELETE", link + "/" + restored["id"], 204)
    assert await call(0, "GET", link) == []


def repack(payload):
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        archive.writestr("backup.json", json.dumps(payload))
    return output.getvalue()


async def test_public_reference_backup_isolation_and_legacy(actors, session):
    users, call = actors
    admin, other = users
    assert await session.scalar(text("PRAGMA foreign_keys")) == 1
    legacy = json.loads(
        zipfile.ZipFile(io.BytesIO(await build_backup(session, other))).read("backup.json")
    )
    legacy.pop("references")
    legacy["version"] = 1
    await restore_backup(session, other, repack(legacy))
    public = await call(0, "POST", "/sources", 201, **SOURCE, visibility="public")
    await call(0, "POST", "/assertions", 201, source_id=public["id"], raw_statement="private admin note")
    await call(
        1, "POST", "/assertions", 201, source_id=public["id"], raw_statement="private second note"
    )
    await session.commit()
    data = await build_backup(session, other)
    raw = zipfile.ZipFile(io.BytesIO(data)).read("backup.json")
    assert b"private admin note" not in raw
    await restore_backup(session, other, data)
    assert (await call(1, "GET", "/assertions"))["items"][0]["source_id"] == public["id"]
    payload = json.loads(raw)
    payload["references"]["assertions"][0]["source_version"] = 42
    with pytest.raises(BackupValidationError):
        await restore_backup(session, other, repack(payload))
    with pytest.raises(BackupValidationError):
        await restore_backup(session, other, repack(legacy))
    assert (await call(1, "GET", "/assertions"))["total"] == 1
    assert (await call(0, "GET", "/assertions"))["total"] == 1


async def test_parallel_corrections(tmp_path):
    import asyncio

    from fastapi import HTTPException
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.database import Base
    from app.models import SourceVersion
    from app.services.sources import write_source
    from app.source_schemas import SourceCreate, SourcePatch

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'race.db'}")
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with sessions.begin() as db:
        user = User(username="owner", email="owner@example.org", hashed_password="-")
        db.add(user)
        await db.flush()
        source = await write_source(db, user, SourceCreate(**SOURCE))

    async def correct(title):
        try:
            async with sessions.begin() as db:
                await write_source(db, user, SourcePatch(title=title, expected_version=1), source.id)
            return 200
        except HTTPException as error:
            return error.status_code

    try:
        assert sorted(await asyncio.gather(correct("A"), correct("B"))) == [200, 409]
        async with sessions() as db:
            assert sorted(await db.scalars(select(SourceVersion.version))) == [1, 2]
    finally:
        await engine.dispose()


async def test_assignment_permissions_and_audit(actors, session, client):
    from app.models import AuditEvent

    users, call = actors
    assert (await client.get("/sources")).status_code == 401
    source = await call(0, "POST", "/sources", 201, source_type="user_assertion", title="Personal")
    note = await call(0, "POST", "/assertions", 201, source_id=source["id"], raw_statement="Original")
    other = await call(1, "POST", "/strains", 201, name="Other")
    await call(1, "POST", "/strains/" + other["id"] + "/assertions", 404, assertion_id=note["id"])
    await call(1, "GET", "/assertions?source_id=" + source["id"], 404)
    await call(0, "PATCH", "/sources/" + source["id"], 422, expected_version=1, visibility="public")
    await call(0, "PATCH", "/sources/" + source["id"], 422, expected_version=True, title="Invalid")
    strain = await call(0, "POST", "/strains", 201, name="Owner")
    path = "/strains/" + strain["id"] + "/assertions"
    await call(0, "POST", path, 201, assertion_id=note["id"])
    await call(1, "DELETE", path + "/" + note["id"], 404)
    await call(0, "DELETE", path + "/" + note["id"], 204)
    query = select(AuditEvent.action).where(AuditEvent.user_id == users[0].id)
    assert sorted(await session.scalars(query)) == ["assertion", "link", "source", "unlink"]
