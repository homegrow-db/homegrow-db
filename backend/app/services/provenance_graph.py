"""Read-only neighbourhood of one strain in one named hypothesis."""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import aliased

from app.models import (
    Assertion,
    AssertionVersion,
    Origin,
    OriginSlot,
    Source,
    SourceVersion,
    Strain,
)
from app.services.sources import one, visible
from app.source_schemas import Kind


class Node(BaseModel):
    id: str
    name: str | None
    kind: Literal["strain", "external", "unknown"]


class Edge(BaseModel):
    id: UUID
    parent: str
    child: UUID
    origin_id: UUID
    assertion_id: UUID
    assertion_version: int
    source_id: UUID
    source_title: str
    source_kind: Kind
    role: str | None
    status: Literal["unreviewed", "reviewed", "disputed"]
    relation: Literal["reported_origin"] = "reported_origin"


class Graph(BaseModel):
    hypotheses: list[str]
    hypothesis: str | None
    nodes: list[Node]
    edges: list[Edge]
    node_count: int
    edge_count: int
    truncated: bool
    capped: bool
    boundary: bool
    next_cursor: int | None


async def neighbourhood(db, user, root, hypothesis, depth, limit, cursor):
    start = cursor
    limit = min(limit, 500 - start)
    (name,) = await one(db, select(Strain.name).where(Strain.id == root, Strain.user_id == user.id))
    parent = aliased(Strain)
    stmt = (
        select(
            OriginSlot,
            Origin.id,
            Origin.strain_id,
            Origin.reviews,
            Strain.name,
            parent.name,
            Assertion.id,
            AssertionVersion.version,
            Source.id,
            SourceVersion.title,
            SourceVersion.source_type,
        )
        .select_from(OriginSlot)
        .join(Origin, Origin.id == OriginSlot.origin_id)
        .join(Strain, Strain.id == Origin.strain_id)
        .outerjoin(parent, parent.id == OriginSlot.strain_id)
        .join(AssertionVersion, AssertionVersion.id == Origin.revision_id)
        .join(Assertion, Assertion.id == AssertionVersion.assertion_id)
        .join(SourceVersion, SourceVersion.id == AssertionVersion.source_version_id)
        .join(Source, Source.id == SourceVersion.source_id)
        .where(
            Origin.user_id == user.id,
            Strain.user_id == user.id,
            Assertion.user_id == user.id,
            or_(OriginSlot.strain_id.is_(None), parent.user_id == user.id),
            visible(user),
            ~Origin.withdrawn,
            ~Source.withdrawal.has(),
        )
    )
    choices = list(
        await db.scalars(
            stmt.with_only_columns(Origin.hypothesis)
            .where(or_(Origin.strain_id == root, OriginSlot.strain_id == root))
            .distinct()
            .order_by(Origin.hypothesis)
        )
    )
    if hypothesis is None and len(choices) == 1:
        hypothesis = choices[0]
    nodes = {str(root): Node(id=str(root), name=name, kind="strain")}
    edges = []
    frontier = {root} if hypothesis in choices else set()
    expanded = set()
    boundary = False
    more = False
    # Visit edges at their nearest endpoint. Only fetch through the page plus one lookahead.
    for level in range(depth + 1):
        if not frontier:
            break
        batch = stmt.where(
            Origin.hypothesis == hypothesis,
            or_(Origin.strain_id.in_(frontier), OriginSlot.strain_id.in_(frontier)),
        )
        if expanded:
            batch = batch.where(
                Origin.strain_id.not_in(expanded),
                or_(OriginSlot.strain_id.is_(None), OriginSlot.strain_id.not_in(expanded)),
            )
        if level == depth:
            boundary = bool(await db.scalar(batch.with_only_columns(OriginSlot.id).limit(1)))
            break
        expanded.update(frontier)
        frontier = set()
        batch = batch.order_by(Origin.id, OriginSlot.position).limit(cursor + limit - len(edges) + 1)
        for (
            slot,
            oid,
            child,
            reviews,
            child_name,
            parent_name,
            aid,
            version,
            sid,
            title,
            kind,
        ) in await db.execute(batch):
            frontier.add(child)
            if slot.strain_id:
                frontier.add(slot.strain_id)
            if cursor:
                cursor -= 1
                continue
            if len(edges) == limit:
                more = True
                break
            key = str(slot.strain_id) if slot.strain_id else f"slot-{slot.id}"
            nodes[key] = Node(
                id=key,
                name=parent_name or slot.external,
                kind="strain" if slot.strain_id else "external" if slot.external else "unknown",
            )
            nodes[str(child)] = Node(id=str(child), name=child_name, kind="strain")
            edges.append(
                Edge(
                    id=slot.id,
                    parent=key,
                    child=child,
                    origin_id=oid,
                    assertion_id=aid,
                    assertion_version=version,
                    source_id=sid,
                    source_title=title,
                    source_kind=kind,
                    role=slot.role,
                    status=reviews[-1]["decision"] if reviews else "unreviewed",
                )
            )
        if more:
            break
        frontier -= expanded
    return Graph(
        hypotheses=choices,
        hypothesis=hypothesis if hypothesis in choices else None,
        nodes=list(nodes.values()),
        edges=edges,
        node_count=len(nodes),
        edge_count=len(edges),
        truncated=more or boundary,
        boundary=boundary,
        capped=more and start + limit == 500,
        next_cursor=start + limit if more and start + limit < 500 else None,
    )
