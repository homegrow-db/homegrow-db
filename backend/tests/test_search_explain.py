import uuid

import pytest

from app.auth import create_access_token
from app.models import User

QUESTION = "Welcher Strain hat eine beruhigende Wirkung?"


@pytest.fixture
async def research(client, session):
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
            json=body,
            params=params,
            headers={"Authorization": "Bearer " + create_access_token(users[actor].id)},
        )
        assert resp.status_code == status, resp.text
        return resp.json() if resp.content else None

    await call("/compounds/import", {"version": "d4-v1"}, 204)
    ids = {c["slug"]: c["id"] for c in (await call("/compounds"))["items"]}
    s = await call("/strains", {"name": "Synthetic", "effects": "beruhigend"}, 201)
    ref = await call(
        "/sources", {"title": "Test", "source_type": "manufacturer", "document_ref": "private"}, 201
    )
    return call, ids, s["id"], ref


async def test_intents(client, research):
    call, _, _, _ = research
    assert (await client.get("/search/explain?q=test")).status_code == 401
    for q in (QUESTION, "Which strains are calming?", "Entspannung"):
        r = await call("/search/explain", q=q)
        assert r["interpreted_intent"] == "calming_information"
        assert r["insufficient_data"] and not r["documented_claim_matches"]
    for q in (
        "nicht beruhigend",
        "not relaxing",
        "beruhigend oder schlaffördernd",
        "foobar",
        "unberuhigend",
        "ohne Angst",
        "nicht nur beruhigend",
    ):
        assert (await call("/search/explain", q=q))["needs_clarification"]
    assert (await call("/search/explain", q="sleep"))["effect"] == "sleep"
    assert (await call("/search/explain", q="angstlösend"))["effect"] == "anxiety"
    assert (await call("/search", q="Synthetic"))["total_strains"] >= 1


async def test_claims(research):
    call, ids, sid, ref = research
    path = "/search/explain"

    async def link(raw, tag):
        a = await call("/assertions", dict(source_id=ref["id"], raw_statement=raw, **tag), 201)
        await call(f"/strains/{sid}/assertions", {"assertion_id": a["id"]}, 201)
        return a

    await link("beruhigend", {})
    await link("nicht beruhigend", {"effect": "calming", "polarity": "denied"})
    assert (await call(path, q=QUESTION))["insufficient_data"]
    a = await link("Test A", {"effect": "calming", "polarity": "reported"})
    b = await link("Test B", {"effect": "calming", "polarity": "reported"})
    result = await call(path, q=QUESTION, limit=1)
    assert result["total_documented"] == 1 and len(result["documented_claim_matches"][0]["reasons"]) == 2
    assert not (await call(path, q=QUESTION, skip=1))["documented_claim_matches"]
    assert (await call(path, q=QUESTION, actor=1))["insufficient_data"]
    assert (await call(path, q=QUESTION, compound_ids=[ids["linalool"]]))["insufficient_data"]
    assert (await call(path, q="nicht beruhigend", negation="denied"))["total_documented"] == 1
    await call(
        "/assertions/" + a["id"], dict(expected_version=1, effect=None, polarity=None), method="PATCH"
    )
    assert len((await call(path, q=QUESTION))["documented_claim_matches"][0]["reasons"]) == 1
    assert (await call(path, q="not calming", negation="exclude"))["insufficient_data"]
    await call(f"/strains/{sid}/assertions/{b['id']}", method="DELETE", status=204)
    assert (await call(path, q="not calming", negation="exclude"))["total_documented"] == 1
    await call("/sources/" + ref["id"] + "/withdraw", {"expected_version": 1}, 404, actor=1)
    assert (await call(path, q="not calming", negation="exclude"))["total_documented"] == 1
    await call("/sources/" + ref["id"] + "/withdraw", {"expected_version": 1}, 204)
    assert (await call(path, q="not calming", negation="denied"))["insufficient_data"]


async def test_preclinical_and_exact_identity(research):
    call, ids, sid, ref = research
    path = "/search/explain"
    for slug in ("linalool", "d-limonene"):
        route = f"/compounds/{ids[slug]}/evidence"
        await call(route + "/approve", {"version": "d4-e1"}, 403, actor=1)
        await call(route + "/approve", {"version": "d4-e1"}, 204)
        await call(route + "/approve", {"version": "d4-e1"}, 204)
    cards = await call(f"/compounds/{ids['d-limonene']}/evidence", effect="anxiety")
    assert {c["direction"] for c in cards} == {"null", "supports"} and len(cards) == 2
    assert (await call(path, q="sedierung", include_preclinical=True))["insufficient_data"]

    async def profile(slug):
        await call(
            f"/strains/{sid}/chemical-profiles",
            dict(
                source_id=ref["id"],
                source_version=1,
                scope="strain_reference",
                values=[dict(compound_id=ids[slug], result_state="reported_present")],
            ),
            201,
        )

    await profile("linalool")
    await profile("limonene")
    assert (await call(path, q="anxiety"))["insufficient_data"]
    await profile("d-limonene")
    assert (await call(path, q=QUESTION, include_preclinical=True))["insufficient_data"]
    assert not (await call(path, q="sedation"))["total_exploratory"]
    result = await call(path, q="sedation", include_preclinical=True)
    assert result["total_exploratory"] == 1 and result["total_documented"] == 0
    assert (await call(path, q="anxiety", actor=1))["insufficient_data"]
    result = await call(path, q="anxiety")
    assert result["total_exploratory"] == 1
    assert len(result["exploratory_compound_matches"][0]["reasons"][0]["evidence"]) == 2
    assert (await call(path, q="anxiety", compound_ids=[ids["linalool"]]))["insufficient_data"]
    pair = [ids["d-limonene"], ids["linalool"]]
    assert (await call(path, q="anxiety", compound_ids=pair, compound_match="all"))["insufficient_data"]
    assert (await call(path, q="anxiety", compound_ids=pair, compound_match="any"))["total_exploratory"] == 1
    await call("/sources/" + cards[0]["source_id"] + "/withdraw", {"expected_version": 1}, 204)
    assert (await call(path, q="anxiety"))["insufficient_data"]
