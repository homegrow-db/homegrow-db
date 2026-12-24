from uuid import UUID

from sqlalchemy import select

from app.backup import build_backup, restore_backup
from app.models import User
from tests.test_search_explain import QUESTION
from tests.test_search_explain import research as research


async def test_manual_card_rights_and_withdrawal(research):
    call, ids, _, private = research
    path = f"/compounds/{ids['linalool']}/evidence"
    fields = dict(
        effect="calming",
        study_type="animal",
        material="isolate",
        direction="mixed",
        population="synthetic",
        endpoint="demo",
        summary="example",
        limitations="demo",
        locator="p. 1",
        source_id=private["id"],
        source_version=1,
    )
    await call(path, fields, 422)
    public = await call(
        "/sources",
        dict(
            title="Example", visibility="public", source_type="literature", url="https://example.org/study"
        ),
        201,
    )
    fields["source_id"] = public["id"]
    await call(path, fields, 403, actor=1)
    e = await call(path, fields, 201)
    assert e["transfer_to_strain"] == "not_established"
    assert (await call(path, study_type="animal", actor=1))[0]["direction"] == "mixed"
    await call(path + "/" + e["id"], method="DELETE", status=403, actor=1)
    await call(path + "/" + e["id"], method="DELETE", status=204)
    assert await call(path) == []


async def test_tagged_backup_and_withdrawal(research, session):
    call, ids, sid, ref = research
    a = await call(
        "/assertions",
        dict(source_id=ref["id"], raw_statement="Example", effect="calming", polarity="reported"),
        201,
    )
    await call(f"/strains/{sid}/assertions", {"assertion_id": a["id"]}, 201)
    await session.commit()
    from app.models import Source

    owner = await session.scalar(
        select(User).join(Source, Source.user_id == User.id).where(Source.id == UUID(ref["id"]))
    )
    await restore_backup(session, owner, await build_backup(session, owner))
    hit = (await call("/search/explain", q=QUESTION))["documented_claim_matches"][0]
    await call("/sources/" + hit["reasons"][0]["source_id"] + "/withdraw", {"expected_version": 1}, 204)
    await session.commit()
    await restore_backup(session, owner, await build_backup(session, owner))
    assert (await call("/search/explain", q=QUESTION))["insufficient_data"]
