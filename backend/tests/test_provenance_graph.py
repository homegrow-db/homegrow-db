from tests.test_search_explain import research as research


async def test_graph(research):
    call, _, a, ref = research
    b, c = [(await call("/strains", {"name": "Synthetic"}, 201))["id"] for _ in range(2)]
    stmt = await call("/assertions", dict(source_id=ref["id"], raw_statement="Example"), 201)

    async def add(child, parents, h="A"):
        return await call(
            f"/strains/{child}/provenance",
            dict(assertion_id=stmt["id"], assertion_version=1, hypothesis=h, parents=parents),
            201,
        )

    first = await add(a, [{"strain_id": b, "role": "Label"}, {}, {}, {"external": "Synthetic"}])
    await add(b, [{"strain_id": c}])
    await add(a, [{"strain_id": c}], "B")
    path = f"/strains/{a}/provenance"
    graph = path + "/graph"
    await call(graph, status=404, actor=1)
    await call(graph, status=422, depth=9)
    choice = await call(graph)
    assert choice["hypotheses"] == ["A", "B"] and not choice["edges"]
    page = await call(graph, hypothesis="A", depth=1, limit=2)
    assert page["truncated"] and page["next_cursor"] and len(page["edges"]) == 2
    tail = await call(graph, hypothesis="A", depth=1, limit=2, cursor=page["next_cursor"])
    assert len({e["id"] for e in page["edges"] + tail["edges"]}) == 4
    assert tail["boundary"] and not tail["next_cursor"]
    rows = await call(graph, hypothesis="A", depth=2)
    assert len(rows["nodes"]) == 6 and len(rows["edges"]) == 5
    assert len({n["id"] for n in rows["nodes"] if n["kind"] == "unknown"}) == 2
    assert any(e["parent"] == b and e["child"] == a and e["role"] == "Label" for e in rows["edges"])
    assert not rows["boundary"]
    assert len((await call(f"/strains/{c}/provenance/graph", hypothesis="A", depth=1))["edges"]) == 1
    url = path + "/details/" + first["id"]
    await call(url, status=404, actor=1)
    assert (await call(url))["statement"]["raw_statement"] == "Example"
    await call(
        path + "/" + first["id"] + "/review",
        dict(decision="withdrawn", expected_version=1, scope="Doc", reason="Wrong"),
    )
    assert (await call(graph))["hypotheses"] == ["B"]
    await call("/sources/" + ref["id"] + "/withdraw", {"expected_version": 1}, 204)
    assert not (await call(graph))["edges"]


async def test_bounded_pages(research):
    call, _, a, ref = research
    stmt = await call("/assertions", dict(source_id=ref["id"], raw_statement="Example"), 201)
    path = f"/strains/{a}/provenance"
    for _ in range(16):
        await call(
            path, dict(assertion_id=stmt["id"], assertion_version=1, hypothesis="A", parents=[{}] * 32), 201
        )
    current = 0
    seen = set()
    while current is not None:
        page = await call(path + "/graph", cursor=current, limit=99)
        assert page["node_count"] <= 200 and page["edge_count"] <= 99
        seen.update(e["id"] for e in page["edges"])
        current = page["next_cursor"]
    assert page["capped"] and page["truncated"] and len(seen) == 500
