from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models import (
    Assertion,
    AssertionVersion,
    ClaimTag,
    Source,
    SourceVersion,
    Strain,
    StrainAssertion,
)
from app.services.sources import advance, audit, merge, one, source_row, visible
from app.source_schemas import AssertionCreate, AssertionRead


def assertion_query(user, history=False):
    query = (
        select(Assertion, AssertionVersion, SourceVersion)
        .join(AssertionVersion, Assertion.id == AssertionVersion.assertion_id)
        .join(SourceVersion, AssertionVersion.source_version_id == SourceVersion.id)
        .join(Source, Source.id == SourceVersion.source_id)
        .where(Assertion.user_id == user.id, visible(user))
    )
    return query if history else query.where(Assertion.version == AssertionVersion.version)


def assertion_read(row):
    obj, revision, source = row
    return AssertionRead(
        id=obj.id,
        version=revision.version,
        created_at=revision.created_at,
        effect=revision.tag.effect if revision.tag else None,
        polarity=revision.tag.polarity if revision.tag else None,
        raw_statement=revision.raw_statement,
        locator=revision.locator,
        review_status=revision.review_status,
        source_id=source.source_id,
        source_version=source.version,
        source_title=source.title,
    )


async def assertion_row(db, user, key):
    return await one(db, assertion_query(user).where(Assertion.id == key))


async def write_assertion(db, user, data, key=None):
    if key is not None:
        row = await assertion_row(db, user, key)
        expected = data.expected_version
        data = merge(AssertionCreate, assertion_read(row), data)
    owner, source = await source_row(db, user, data.source_id, data.source_version)
    if owner.withdrawal:
        raise HTTPException(422, "Withdrawn source")
    if data.effect and source.source_type not in ("manufacturer", "user_assertion"):
        raise HTTPException(422, "Only active manufacturer or personal statements may be tagged")
    if key is None:
        obj = Assertion(user_id=user.id)
        db.add(obj)
        await db.flush()
    else:
        obj = row[0]
        await advance(db, obj, expected)
    revision = AssertionVersion(
        assertion_id=obj.id,
        tag=ClaimTag(effect=data.effect, polarity=data.polarity) if data.effect else None,
        version=obj.version,
        source_version_id=source.id,
        raw_statement=data.raw_statement,
        locator=data.locator,
    )
    db.add(revision)
    audit(db, user, "assertion", obj.id, obj.version)
    await db.flush()
    return assertion_read((obj, revision, source))


async def check_strain(db, user, key):
    await one(db, select(Strain.id).where(Strain.id == key, Strain.user_id == user.id))


async def change_link(db, user, strain_id, key, remove=False):
    await check_strain(db, user, strain_id)
    row = await assertion_row(db, user, key)
    if remove:
        (link,) = await one(
            db,
            select(StrainAssertion).where(
                StrainAssertion.strain_id == strain_id,
                StrainAssertion.user_id == user.id,
                StrainAssertion.assertion_id == key,
            ),
        )
        await db.delete(link)
    else:
        try:
            async with db.begin_nested():
                db.add(StrainAssertion(user_id=user.id, strain_id=strain_id, assertion_id=key))
                await db.flush()
        except IntegrityError as exc:
            raise HTTPException(409, "Link conflict") from exc
    audit(db, user, "unlink" if remove else "link", key, row[0].version, strain_id)
    await db.flush()
    return assertion_read(row)
