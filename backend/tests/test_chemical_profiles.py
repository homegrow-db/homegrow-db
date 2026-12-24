import io
import json
import uuid
import zipfile

import pytest

from app.auth import create_access_token
from app.backup import BackupValidationError, build_backup, restore_backup
from app.models import User


@pytest.fixture
async def lab(client, session):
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

    async def call(path, body=None, status=200, actor=0, method=None, **params):
        resp = await client.request(
            method or ("POST" if body else "GET"),
            path,
            params=params,
            json=body,
            headers={"Authorization": "Bearer " + create_access_token(users[actor].id)},
        )
        assert resp.status_code == status, resp.text
        return resp.json() if resp.content else None

    await call("/compounds/import", {"version": "d4-v1"}, 204)
    ids = {c["slug"]: c["id"] for c in (await call("/compounds"))["items"]}
    s = await call("/strains", {"name": "Sample A", "aroma": "citrus"}, 201)
    ref = await call("/sources", {"title": "Test", "source_type": "lab_report", "document_ref": "R1"}, 201)
    data = dict(
        source_id=ref["id"],
        source_version=1,
        scope="sample",
        sample_ref="ABC",
        matrix="dry flower",
        basis="dry_mass",
        profile_date="2026-04-02",
        values=[
            dict(
                compound_id=ids["alpha-pinene"],
                result_state="quantified",
                value="0.123456789012345678",
                unit="%",
                lod="0.01",
                loq="0.1",
            )
        ],
    )
    return users, call, ids, "/strains/" + s["id"] + "/chemical-profiles", data


async def test_profile_history_isolation_and_backup(lab, session):
    users, call, ids, path, data = lab
    await call(path, status=404, actor=1)
    other = await call("/strains", {"name": "Other"}, 201, actor=1)
    await call("/strains/" + other["id"] + "/chemical-profiles", data, 404, actor=1)
    item = await call(path, data, 201)
    key = path + "/" + item["id"]
    await call(key, status=404, actor=1)
    assert (await call("/strains", actor=1, compound_ids=[ids["alpha-pinene"]]))["total"] == 0
    assert (await call(key))["values"][0]["value"] == data["values"][0]["value"]
    data["values"].append(dict(analyte="Unresolved A/B", result_state="not_detected"))
    await call(key, dict(**data, expected_version=1), method="PUT")
    await call(key, dict(**data, expected_version=1), 409, method="PUT")
    assert len(await call(key + "/history")) == 2
    await session.commit()
    backup = await build_backup(session, users[0])
    assert b"Unresolved A/B" not in zipfile.ZipFile(io.BytesIO(await build_backup(session, users[1]))).read(
        "backup.json"
    )
    await restore_backup(session, users[0], backup)
    new = (await call("/strains"))["items"][0]
    path = "/strains/" + new["id"] + "/chemical-profiles"
    restored = (await call(path))[0]
    assert restored["values"] == item["values"] + [
        {
            "compound_id": None,
            "analyte": "Unresolved A/B",
            "result_state": "not_detected",
            "value": None,
            "unit": None,
            "lod": None,
            "loq": None,
            "original_result": None,
        }
    ]
    assert restored["source_title"] == "Test" and restored["sample_ref"] == "ABC"
    key = path + "/" + restored["id"]
    await call(key, status=409, method="DELETE", expected_version=1)
    await call(key, status=204, method="DELETE", expected_version=2)
    assert await call(path) == []
    assert (await call(key + "/history"))[0]["removed"]


async def test_profile_states_filter_and_precision(lab):
    _, call, ids, path, data = lab
    a, b = ids["alpha-pinene"], ids["beta-pinene"]
    row = data["values"][0]
    for patch in [
        dict(value=-1),
        dict(value="NaN"),
        dict(value="Infinity"),
        dict(value="-1"),
        dict(value=0.1),
        dict(unit=None),
        dict(lod="0.2"),
        dict(value="0.02"),
        dict(result_state="not_detected"),
        dict(analyte="AB"),
    ]:
        await call(path, {**data, "values": [{**row, **patch}]}, 422)
    await call(path, {**data, "scope": "strain_reference", "sample_ref": None}, 422)
    await call(path, {**data, "basis": None}, 422)
    await call(path, data, 201)
    await call(path, {**data, "sample_ref": "Other", "values": [{**row, "compound_id": b}]}, 201)
    await call("/strains", {"name": "Unknown", "aroma": "α-Pinen"}, 201)

    async def count(**params):
        return (await call("/strains", **params))["total"]

    assert await count(compound_ids=[a, b], compound_match="all") == 0
    assert await count(compound_ids=[a, b], compound_match="any") == 1
    assert await count(missing_profiles=True) == 1
    assert await count(compound_ids=[a], scope="strain_reference") == 0
    await call("/strains", status=422, compound_ids=[a], minimum="0.1")
    filters = dict(compound_ids=[a], unit="%", matrix="dry flower", basis="dry_mass")
    assert await count(**filters, minimum=row["value"]) == 1
    assert await count(**filters, minimum="0.123456789012345679") == 0
    assert await count(**{**filters, "basis": "fresh_mass"}, minimum="0.1") == 0
    await call(path, {**data, "values": [row, {**row, "compound_id": b}]}, 201)
    assert await count(compound_ids=[a, b], compound_match="all") == 1


async def test_qualitative_and_nonpositive(lab):
    _, call, ids, path, data = lab
    source = await call(
        "/sources", {"title": "Label", "source_type": "manufacturer", "url": "https://example.org"}, 201
    )
    row = {"compound_id": ids["linalool"], "result_state": "reported_present"}
    body = dict(scope="strain_reference", source_id=source["id"], source_version=1, values=[row])
    await call(path, {**body, "values": [{**row, "value": "1"}]}, 422)
    saved = await call(path, body, 201)
    assert saved["values"][0]["value"] is None
    assert (await call("/strains", compound_ids=[ids["linalool"]], source_kind="manufacturer"))[
        "total"
    ] == 1
    for state in ("unknown", "not_tested", "invalid", "not_detected"):
        await call(
            path,
            {
                **data,
                "values": [dict(compound_id=ids["phytol"], result_state=state, original_result="n/a")],
            },
            201,
        )
    assert (await call("/strains", compound_ids=[ids["phytol"]]))["total"] == 0
    assert (await call("/strains", compound_ids=[ids["phytol"]], result_state="not_detected"))["total"] == 1


async def test_family_scope_stock_and_reporting_limits(lab):
    _, call, ids, path, data = lab
    sid = path.split("/")[2]
    generic, specific = ids["limonene"], ids["d-limonene"]
    row = dict(compound_id=generic, result_state="detected_below_loq", loq="0.05", unit="mg/g")
    batch = {**data, "scope": "material_lot", "lot_ref": "Lot 1", "sample_ref": None, "values": [row]}
    await call(path, batch, 201)

    async def count(**params):
        return (await call("/strains", **params))["total"]

    assert await count(compound_ids=[specific]) == 0
    assert await count(compound_ids=[specific], include_family=True, compound_match="all") == 1
    assert (
        await count(compound_ids=[specific, ids["phytol"]], include_family=True, compound_match="all") == 0
    )
    assert await count(compound_ids=[generic], scope="material_lot", since="2026-04-03") == 0
    assert await count(compound_ids=[generic], since="2026-04-02", source_id=data["source_id"]) == 1
    assert await count(compound_ids=[generic], in_stock=True) == 0
    await call("/seeds", {"quantity": 2, "strain_id": sid}, 201)
    assert await count(compound_ids=[generic], in_stock=True) == 1
    assert (
        await count(compound_ids=[generic], minimum="0", matrix="dry flower", basis="dry_mass", unit="mg/g")
        == 0
    )
    await call(
        "/strains",
        status=422,
        compound_ids=[generic],
        minimum="NaN",
        matrix="dry flower",
        basis="dry_mass",
        unit="mg/g",
    )
    await call("/strains", status=422, missing_profiles=True, compound_ids=[generic])


async def test_reject_incomplete_backups_before_deletion(lab, session):
    users, call, ids, path, data = lab
    await call(path, data, 201)
    await session.commit()
    raw = await build_backup(session, users[0])
    payload = json.loads(zipfile.ZipFile(io.BytesIO(raw)).read("backup.json"))
    assert payload["version"] == 5

    def repack():
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w") as archive:
            archive.writestr("backup.json", json.dumps(payload))
        return b.getvalue()

    payload["references"]["profiles"][0]["values"][0]["compound_id"] = str(uuid.uuid4())
    with pytest.raises(BackupValidationError):
        await restore_backup(session, users[0], repack())
    payload["references"].pop("profiles")
    payload["references"]["events"] = []
    with pytest.raises(BackupValidationError):
        await restore_backup(session, users[0], repack())
    payload["version"] = 2
    with pytest.raises(BackupValidationError):
        await restore_backup(session, users[0], repack())
    assert len(await call(path)) == 1
