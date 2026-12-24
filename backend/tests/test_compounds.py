import uuid

import pytest

from app.auth import create_access_token
from app.models import User


@pytest.fixture
async def catalog(client, session):
    users = [
        User(
            username=uuid.uuid4().hex,
            email=f"{uuid.uuid4()}@example.org",
            hashed_password="-",
            is_superuser=admin,
        )
        for admin in (False, True)
    ]
    session.add_all(users)
    await session.commit()

    async def request(path="", *, admin=False, body=None, status=200, **params):
        headers = {"Authorization": "Bearer " + create_access_token(users[int(admin)].id)}
        response = await client.request(
            "POST" if body is not None else "GET",
            "/compounds" + path,
            params=params,
            json=body,
            headers=headers,
        )
        assert response.status_code == status, response.text
        return response.json() if response.content else None

    return request


async def test_catalog_access_and_release(client, catalog):
    assert (await client.get("/compounds")).status_code == 401
    await catalog("/review", status=403)
    await catalog("/import", body={"version": "d4-v1"}, status=403)
    review = await catalog("/review", admin=True)
    assert len(review["items"]) == 26
    await catalog("/import", admin=True, body={"version": "stale"}, status=409)
    await catalog(
        "/import", admin=True, body={"version": review["version"], "url": "https://example.org"}, status=422
    )
    body = {"version": review["version"]}
    await catalog("/import", admin=True, body=body, status=204)
    first = await catalog()
    await catalog("/import", admin=True, body=body, status=204)
    assert first == await catalog()
    assert first["total"] == 26
    await catalog("/" + str(uuid.uuid4()), status=404)


async def test_isomers_aliases_and_missing_data(catalog):
    await catalog("/import", admin=True, body={"version": "d4-v1"}, status=204)

    async def unique(term):
        page = await catalog(search=term)
        assert page["total"] == 1, term
        return page["items"][0]

    alpha = await unique("alpha pinene")
    assert alpha == await unique("α-Pinen")
    assert alpha["id"] != (await unique("β-Pinen"))["id"]
    assert (await unique("cis-beta-ocimene"))["id"] != (await unique("trans-β-Ocimen"))["id"]
    assert (await unique("α-Caryophyllen"))["id"] != (await unique("Caryophyllenoxid"))["id"]
    assert (await unique("Eucalyptol"))["name_de"] == "1,8-Cineol"
    generic = (await catalog(search="limonene", specificity="unspecified"))["items"][0]
    specific = await unique("D-Limonen")
    assert specific["parent_compound_id"] == generic["id"]
    assert generic["id"] != specific["id"]
    assert (await catalog(family_id=generic["id"]))["total"] == 2
    assert (await catalog(search="not found"))["total"] == 0
    assert (await catalog(search="%", limit=1))["total"] == 0
    row = await unique("Fenchol")
    detail = await catalog("/" + row["id"])
    assert detail["aroma"] is None and detail["specificity"] == "unspecified"
    assert detail["cas"] is detail["pubchem_cid"] is detail["inchikey"] is None
    assert detail["reference"]["url"].startswith("https://")
    assert (await catalog("/" + alpha["id"]))["aroma"]["scope"] == "pinene"
    await catalog(specificity="bogus", status=422)


async def test_catalog_pins_original_public_source(catalog, session):
    from sqlalchemy import select
    from app.models import Source, SourceVersion

    await catalog("/import", admin=True, body={"version": "d4-v1"}, status=204)
    item = (await catalog(search="Fenchol"))["items"][0]
    detail = await catalog("/" + item["id"])
    ref = detail["reference"]
    key = uuid.UUID(ref["id"])
    source = await session.get(Source, key)
    source.version += 1
    session.add(
        SourceVersion(
            source_id=key,
            version=source.version,
            title="New edition",
            url="https://example.org/new",
            source_type="literature",
        )
    )
    await session.flush()
    assert (await catalog("/" + item["id"]))["reference"] == ref
    # Even corrupt links to a private revision must never reveal the reference or its metadata.
    source.user_id = await session.scalar(select(User.id).limit(1))
    await session.flush()
    await catalog("/" + item["id"], status=404)
    assert (await catalog(search="Fenchol"))["total"] == 0
