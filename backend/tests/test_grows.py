from datetime import date

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_create_grow(client: AsyncClient, auth_headers: dict):
    strain = await client.post(
        "/strains", json={"name": "Haze"}, headers=auth_headers
    )
    strain_id = strain.json()["id"]
    resp = await client.post(
        "/grows",
        json={
            "strain_id": strain_id,
            "name": "Summer Grow 2026",
            "start_date": str(date.today()),
        },
        headers=auth_headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Summer Grow 2026"
    assert data["status"] == "planned"


@pytest.mark.asyncio
async def test_list_grows(client: AsyncClient, auth_headers: dict):
    resp = await client.get("/grows", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert "total" in data


@pytest.mark.asyncio
async def test_create_grow_event(client: AsyncClient, auth_headers: dict):
    strain = await client.post(
        "/strains", json={"name": "White Widow"}, headers=auth_headers
    )
    strain_id = strain.json()["id"]
    grow = await client.post(
        "/grows",
        json={
            "strain_id": strain_id,
            "name": "Test Grow",
            "start_date": str(date.today()),
        },
        headers=auth_headers,
    )
    grow_id = grow.json()["id"]
    resp = await client.post(
        f"/grows/{grow_id}/events",
        json={
            "event_type": "seed_sowing",
            "description": "Placed seeds in soil",
        },
        headers=auth_headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["event_type"] == "seed_sowing"
    assert data["description"] == "Placed seeds in soil"


@pytest.mark.asyncio
async def test_list_grow_events(client: AsyncClient, auth_headers: dict):
    strain = await client.post(
        "/strains", json={"name": "Amnesia"}, headers=auth_headers
    )
    strain_id = strain.json()["id"]
    grow = await client.post(
        "/grows",
        json={
            "strain_id": strain_id,
            "name": "Event Test",
            "start_date": str(date.today()),
        },
        headers=auth_headers,
    )
    grow_id = grow.json()["id"]
    resp = await client.get(f"/grows/{grow_id}/events", headers=auth_headers)
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


@pytest.mark.asyncio
@pytest.mark.parametrize("deduct", [True, False])
async def test_first_start_only(client, auth_headers, deduct):
    client.headers.update(auth_headers)
    strain = (await client.post("/strains", json={"name": "Demo"})).json()
    seed = (await client.post("/seeds", json={"strain_id": strain["id"], "quantity": 1})).json()
    payload = {"strain_id": strain["id"], "name": "Test", "start_date": "2026-01-01"}
    plan = (await client.post("/grows", json=payload)).json()
    path = "/grows/" + plan["id"]
    assert not plan["has_started"]
    assert (await client.patch(path, json={"status": "ongoing"})).status_code == 422
    start = {"status": "ongoing", "deduct_seed": deduct}
    result = await client.patch(path, json=start)
    assert result.json()["has_started"] is True
    assert (await client.patch(path, json=start)).status_code == 409
    for status in ("completed", "planned", "ongoing"):
        assert (await client.patch(path, json={"status": status})).status_code == 200
    assert (await client.get("/seeds/" + seed["id"])).json()["quantity"] == 1 - int(deduct)
    assert (await client.patch("/seeds/" + seed["id"], json={"quantity": 0})).status_code == 200


@pytest.mark.asyncio
async def test_direct_start_uses_oldest_positive_batch(client, auth_headers):
    client.headers.update(auth_headers)
    strain = (await client.post("/strains", json={"name": "Demo"})).json()
    payload = {"strain_id": strain["id"], "name": "Test", "start_date": "2026-01-01",
               "status": "ongoing", "deduct_seed": True}
    batches = []
    for quantity in (1, 3):
        seed = await client.post("/seeds", json={"strain_id": strain["id"], "quantity": quantity})
        batches.append("/seeds/" + seed.json()["id"])
    for expected in [(0, 3), (0, 2)]:
        assert (await client.post("/grows", json=payload)).status_code == 201
        for path, value in zip(batches, expected):
            assert (await client.get(path)).json()["quantity"] == value


@pytest.mark.asyncio
@pytest.mark.parametrize("deduct", [True, False])
async def test_no_start_without_stock_for_selected_strain(client, auth_headers, deduct):
    client.headers.update(auth_headers)
    target = (await client.post("/strains", json={"name": "Empty"})).json()
    other = (await client.post("/strains", json={"name": "Other"})).json()
    await client.post("/seeds", json={"strain_id": other["id"], "quantity": 4})
    result = await client.post("/grows", json={
        "strain_id": target["id"], "name": "Test", "start_date": "2026-01-01",
        "status": "ongoing", "deduct_seed": deduct,
    })
    assert result.status_code == 409


@pytest.mark.asyncio
async def test_journal_dates_and_week_boundaries(client, auth_headers):
    client.headers.update(auth_headers)
    strain = (await client.post("/strains", json={"name": "Sample"})).json()
    grow = (await client.post("/grows", json={
        "strain_id": strain["id"], "name": "Test", "start_date": "2024-02-26",
    })).json()
    path = "/grows/" + grow["id"]
    journal = path + "/weeks"
    for day, expected in [("2024-03-04", 2), ("2024-03-03", 1), ("2024-02-26", 1)]:
        response = await client.post(journal, json={"entry_date": day, "week_number": 99})
        assert response.status_code == 201
        assert response.json()["week_number"] == expected
        assert response.json()["entry_date"] == day
    entries = (await client.get(journal)).json()
    assert [w["entry_date"] for w in entries] == ["2024-02-26", "2024-03-03", "2024-03-04"]
    entry = journal + "/" + entries[0]["id"]
    for url, method in [(journal, client.post), (entry, client.patch)]:
        assert (await method(url, json={"entry_date": "2024-02-25"})).status_code == 422
    edited = (await client.patch(entry, json={"entry_date": "2024-03-11"})).json()
    assert edited["id"] == entries[0]["id"]
    assert edited["week_number"] == 3
    saved = (await client.patch(entry, json={"notes": "Later"})).json()
    assert saved["entry_date"] == "2024-03-11"
    assert (await client.patch(path, json={"start_date": "2024-03-04"})).status_code == 422
    assert (await client.patch(path, json={"start_date": "2024-03-03"})).status_code == 200
    assert [w["week_number"] for w in (await client.get(journal)).json()] == [1, 1, 2]


@pytest.mark.asyncio
async def test_search_grows_by_name_or_strain_with_status(client, auth_headers):
    client.headers.update(auth_headers)
    strain = (await client.post("/strains", json={"name": "Citrus"})).json()
    for name, status in [("Spring", "planned"), ("Summer", "completed")]:
        result = await client.post("/grows", json={
            "name": name, "strain_id": strain["id"], "status": status, "start_date": "2026-03-01"
        })
        assert result.status_code == 201
    page = (await client.get("/grows?search=citR&limit=1")).json()
    assert page["total"] == 2 and len(page["items"]) == 1
    filtered = (await client.get("/grows?search=citR&status=planned")).json()
    assert filtered["total"] == 1 and filtered["items"][0]["name"] == "Spring"
    assert (await client.get("/grows?search=summer")).json()["total"] == 1
    assert (await client.get("/grows?search=summer&status=planned")).json()["total"] == 0
