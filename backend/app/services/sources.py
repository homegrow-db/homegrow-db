from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import func, or_, select, update

from app.models import AuditEvent, Source, SourceVersion
from app.source_schemas import SourceCreate, SourceRead


def visible(user):
    return or_(Source.user_id == user.id, Source.user_id.is_(None))


def source_query(user):
    return select(Source, SourceVersion).join(SourceVersion).where(visible(user))


async def one(db, query):
    row = (await db.execute(query)).first()
    if not row:
        raise HTTPException(404, "Not found")
    return row


async def source_row(db, user, key, version=None):
    return await one(
        db,
        source_query(user).where(Source.id == key, SourceVersion.version == (version or Source.version)),
    )


def source_read(row):
    source, revision = row
    return SourceRead(
        id=source.id,
        withdrawn_at=source.withdrawal.withdrawn_at if source.withdrawal else None,
        version=revision.version,
        created_at=revision.created_at,
        visibility="public" if source.user_id is None else "private",
        **{k: getattr(revision, k) for k in SourceCreate.model_fields if k != "visibility"},
    )


async def page(db, query, render, skip, limit):
    total = await db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    rows = (await db.execute(query.offset(skip).limit(limit))).all()
    return dict(items=[render(row) for row in rows], total=total, skip=skip, limit=limit)


def audit(db, user, action, key, version, strain_id=None):
    db.add(AuditEvent(user_id=user.id, action=action, object_id=key, version=version, strain_id=strain_id))


async def advance(db, obj, expected):
    model = type(obj)
    result = await db.execute(
        update(model)
        .where(model.id == obj.id, model.version == expected, model.user_id == obj.user_id)
        .values(version=expected + 1)
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        raise HTTPException(409, "Version conflict")
    await db.refresh(obj)


def merge(schema, current, patch):
    changes = patch.model_dump(exclude_unset=True, exclude={"expected_version"})
    if not changes:
        raise HTTPException(422, "Empty correction")
    try:
        return schema.model_validate({**current.model_dump(include=set(schema.model_fields)), **changes})
    except ValidationError as exc:
        raise HTTPException(422, exc.errors()[0]["msg"]) from exc


async def write_source(db, user, data, key=None):
    if key is None:
        obj = Source(withdrawal=None, user_id=user.id if data.visibility == "private" else None)
        if obj.user_id is None and not user.is_superuser:
            raise HTTPException(403, "Curators only")
        db.add(obj)
        await db.flush()
    else:
        row = await source_row(db, user, key)
        obj = row[0]
        if obj.user_id is None and not user.is_superuser:
            raise HTTPException(403, "Curators only")
        if obj.withdrawal:
            raise HTTPException(409, "Withdrawn source")
        expected = data.expected_version
        data = merge(SourceCreate, source_read(row), data)
        await advance(db, obj, expected)
    fields = data.model_dump(exclude={"visibility"})
    fields["url"] = str(data.url) if data.url else None
    revision = SourceVersion(source_id=obj.id, version=obj.version, **fields)
    db.add(revision)
    audit(db, user, "source", obj.id, obj.version)
    await db.flush()
    return source_read((obj, revision))
