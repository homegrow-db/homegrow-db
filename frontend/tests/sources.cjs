const { chromium } = require("playwright-core"),
  path = require("path"),
  assert = require("node:assert/strict");
process.chdir(path.resolve(__dirname, "../.."));
(async () => {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    for (const lang of ["de", "en"]) {
      const child = require("child_process").spawn(
        process.env.PYTHON || "backend/.venv/bin/python",
        ["-B", "backend/tests/source_browser_fixture.py", lang],
        { stdio: ["pipe", "pipe", "inherit"] },
      );
      try {
        const lines = require("readline").createInterface({ input: child.stdout })[Symbol.asyncIterator]();
        const [token, id] = JSON.parse((await lines.next()).value);
        const p = await b.newPage({ viewport: { width: lang === "de" ? 1360 : 375, height: 840 } });
        const errors = [];
        p.setDefaultTimeout(7000);
        p.on("pageerror", (e) => errors.push(e.message));
        await p.route("**/*", async (r) => {
          const req = r.request(),
            url = new URL(req.url()),
            u = url.pathname;
          if (url.hostname !== "test" || url.protocol !== "http:") return r.abort();
          if (req.resourceType() === "document" || u.startsWith("/assets/") || u.endsWith(".svg"))
            return r.fulfill({
              path: path.resolve(
                "frontend/dist",
                req.resourceType() === "document" ? "index.html" : u.slice(1),
              ),
            });
          child.stdin.write(
            JSON.stringify([req.method(), u + url.search, req.postData(), req.headers().authorization]) +
              "\n",
          );
          const response = JSON.parse((await lines.next()).value);
          if (response.status >= 400 && !u.includes("image")) console.log(u, response.body.slice(0, 120));
          return r.fulfill(response);
        });
        await p.addInitScript((token) => localStorage.setItem("token", token), token);
        await p.goto("http://test/library");
        const el = (s) => p.locator(s);
        await el("[name=title]").waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await el(".source-editor select").selectOption("manufacturer");
        await el("[name=title]").fill("Demo <script>test</script>");
        await el("[name=url]").fill("https://example.org/ref");
        await el(".source-editor button[type=submit]").click();
        await el("[name=raw_statement]").waitFor();
        assert.equal(await el(".citation script").count(), 0);
        await el(".reference-grid > section:first-child button").first().press("Enter");
        await el("[name=title]").fill("Corrected reference");
        await el(".source-editor button[type=submit]").click();
        await p.getByText("Corrected reference", { exact: true }).first().waitFor();
        await el(".reference-grid > section:first-child summary").click();
        await p.getByText("Demo <script>test</script>", { exact: true }).waitFor();
        assert.equal(await el(".citation script").count(), 0);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await el("[name=raw_statement]").fill("Original note");
        await el("[name=effect]").selectOption("calming");
        await el("[name=polarity]").selectOption("reported");
        await el(".statement-editor button[type=submit]").click();
        await p.getByText("Original note", { exact: true }).first().waitFor();
        await p.reload();
        await p.getByText("Original note", { exact: true }).first().waitFor();
        await el(".statement-edit").first().click();
        await el(".statement-card textarea").fill("Correction");
        await el(".statement-card button[type=submit]").first().click();
        await p.getByText("Correction", { exact: true }).first().waitFor();
        await el(".statement-card summary").first().click();
        await p.getByText("Original note", { exact: true }).first().waitFor();
        await p.goto("http://test/strains/" + id);
        await el(".origin > summary").click();
        await el(".origin > button").first().click();
        await el(".origin select[name=assertion]").selectOption({ index: 1 });
        await el(".origin select[name=parent]").selectOption("external");
        await el(".origin input[name=external]").fill("Archive Demo");
        await el(".origin-create button[type=submit]").click();
        await el(".origin article")
          .getByText(/Archive Demo/)
          .waitFor();
        await p.reload();
        await el(".origin > summary").click();
        await el(".origin article")
          .getByText(/Archive Demo/)
          .waitFor();
        await el(".origin article summary").click();
        await el(".origin select[name=decision]").selectOption("disputed");
        await el(".origin input[name=scope]").fill("Document");
        await el(".origin textarea[name=reason]").fill("Demo conflict");
        await el(".origin article button[type=submit]").click();
        await el(".origin article")
          .getByText(/Demo conflict/)
          .waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await el(".graph-link").click();
        await el(".lineage-canvas canvas").first().waitFor();
        const canvas = el(".lineage-canvas");
        await canvas.scrollIntoViewIfNeeded();
        await p.waitForFunction(
          () => document.querySelector(".lineage-canvas")?._cyreg?.cy?.edges().length === 1,
        );
        const point = await canvas.evaluate((node) => node._cyreg.cy.edges().first().renderedMidpoint());
        await canvas.click({ position: point });
        await el(".lineage-evidence blockquote").getByText("Correction").waitFor();
        await el(".lineage-panel > button").click();
        await el(".lineage-modes button").nth(1).click();
        await el(".lineage-tools button").first().click();
        await el(".lineage-tools button").last().click();
        await el(".lineage-filters [name=status]").selectOption("reviewed");
        await el(".lineage-edge").waitFor({ state: "detached" });
        await el(".lineage-filters [name=status]").selectOption("disputed");
        await el(".lineage-modes button").last().click();
        await el(".lineage-list .lineage-edge").first().press("Enter");
        await el(".lineage-evidence blockquote").getByText("Correction").waitFor();
        await el(".lineage-evidence summary").first().click();
        await el(".lineage-evidence")
          .getByText(/Demo conflict/)
          .waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await el(".lineage-evidence a").first().click();
        await el(".statement-card").first().waitFor();
        await p.goto("http://test/lineage");
        await el(".lineage-root").first().click();
        await el(".lineage-canvas canvas").first().waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.goto("http://test/strains/" + id);
        await el(".collection-link").click();
        for (const kind of ["accession", "lot", "specimen"]) {
          await el('[data-add="' + kind + '"]').click();
          await el(".collection-editor input[name=label]").fill("Demo " + kind);
          if (kind === "lot") await el(".collection-editor select[name=seed_id]").selectOption({ index: 1 });
          if (kind === "specimen")
            await el(".collection-editor select[name=grow_id]").selectOption({ index: 1 });
          await el(".collection-editor button[type=submit]").click();
          await el(".collection-detail h2")
            .getByText("Demo " + kind)
            .waitFor();
        }
        await el(".collection-item").nth(1).click();
        await el('[data-add="observation"]').click();
        await el(".collection-editor input[name=trait]").fill("Demo length");
        await el(".collection-editor [name=value_type]").selectOption("number");
        await el(".collection-editor [name=value]").fill("0.00100");
        await el(".collection-editor [name=unit]").fill("mm");
        await el(".collection-editor [name=observed]").fill("2025-03");
        await el(".collection-editor [name=method]").fill("Synthetic");
        await el(".collection-editor button[type=submit]").click();
        await el(".collection-detail article")
          .getByText(/0.00100 mm/)
          .waitFor();
        await p.reload();
        await el(".collection-item").nth(2).click();
        assert.equal(await el(".collection-detail article").count(), 0);
        await el('.collection-detail a[href^="/grows/"]').click();
        await el(".grow-specimens .btn")
          .getByText(/Demo specimen/)
          .click();
        await el(".collection-detail h2").getByText("Demo specimen").waitFor();
        await el(".collection-item").nth(1).click();
        await el(".collection-detail article")
          .getByText(/0.00100 mm/)
          .waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.goto("http://test/strains/" + id);
        await el(".source-links select option").nth(1).waitFor({ state: "attached" });
        await el(".source-links select").selectOption({ index: 1 });
        await el(".source-links button[type=submit]").click();
        await el(".unlink-source").waitFor();
        await p.reload();
        await el(".unlink-source").waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.goto("http://test/");
        await el(".research summary").first().click();
        await el(".research input[name=q]").fill(
          lang === "de" ? "Welcher Strain hat eine beruhigende Wirkung?" : "Which strains are calming?",
        );
        await el(".research button[type=submit]").click();
        await el(".direct-hits .reason summary").first().click();
        await el(".direct-hits").getByText("Correction", { exact: true }).waitFor();
        await el(".research input[name=q]").fill("not calming");
        await el(".research button[type=submit]").click();
        await el(".research select[name=negation]").waitFor();
        await p.goto("http://test/strains/" + id);
        await el(".unlink-source").click();
        await el(".unlink-source").waitFor({ state: "detached" });
        await p.goto("http://test/terpenes");
        await el(".catalog-review").click();
        await el(".catalog-candidate details").first().locator("summary").press("Enter");
        await el(".catalog-candidate details[open] .compound-info").waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await el(".catalog-approve").click();
        await el(".compound-tile").first().waitFor();
        assert.equal(await el(".compound-tile").count(), 26);
        await p.reload();
        await el(".compound-tile").first().waitFor();
        assert.equal(await el(".compound-tile").count(), 26);
        await el(".catalog .search-bar input").fill("alpha pinene");
        await p.waitForFunction(() => document.querySelectorAll(".compound-tile").length === 1);
        await el(".compound-tile").press("Enter");
        await el(".compound-detail").waitFor();
        await p.reload();
        await el(".compound-detail").waitFor();
        assert.match(await el(".compound-detail").innerText(), /α-Pinen/);
        assert.equal(await el(".compound-detail a[href^='/library/']").count(), 2);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await el(".catalog-back").click();
        await el(".catalog select").first().selectOption("diterpenoid");
        await p.waitForFunction(() => document.querySelectorAll(".compound-tile").length === 1);
        await p.getByText("Phytol", { exact: true }).first().waitFor();
        assert.equal(await el(".compound-tile").count(), 1);
        await p.goto("http://test/library");
        await el("[name=title]").fill("Test report");
        await el(".source-editor select").selectOption("lab_report");
        await el("[name=document_ref]").fill("Report 1");
        await el(".source-editor button[type=submit]").click();
        await el("[name=raw_statement]").waitFor();
        await p.goto("http://test/strains/" + id);
        await el(".profile-add").click();
        await el("[name=source_id] option").filter({ hasText: "Test report" }).waitFor({ state: "attached" });
        await el("[name=source_id]").selectOption({ label: "Test report · v1" });
        await el("[name=scope]").selectOption("sample");
        await el("[name=sample_ref]").fill("Demo ABC");
        await el("[name=matrix]").fill("Demo matrix");
        await el("[name=basis]").selectOption("dry_mass");
        await el("[name=compound_id]").selectOption({ label: "Linalool" });
        await el("[name=result_state]").selectOption("quantified");
        await el("[name=value]").fill("0.123456789012345678");
        await el("[name=unit]").selectOption("%");
        await el(".profile-editor button[type=submit]").click();
        await el(".profile-record").waitFor();
        await p.reload();
        await el(".profile-record").waitFor();
        assert.match(await el(".profile-record").innerText(), /0.123456789012345678/);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await el(".profile-edit").click();
        await el("[name=sample_ref]").fill("Correction ABC");
        await el(".profile-editor button[type=submit]").click();
        await el(".profile-record")
          .getByText(/Correction ABC/)
          .first()
          .waitFor();
        await el(".profile-record summary").click();
        await el(".profile-record")
          .getByText(/Demo ABC/)
          .first()
          .waitFor();
        await el(".profile-record .compound-chip").first().click();
        await el(".compound-detail").waitFor();
        await el(".evidence-admin summary").first().click();
        await el(".approve-evidence").click();
        await el(".published-evidence .study-card").first().waitFor();
        await p.goto("http://test/");
        await el(".research summary").first().click();
        await el(".research input[name=q]").fill("sedation");
        await el(".research input[name=include_preclinical]").check();
        await el(".research button[type=submit]").click();
        await el(".exploratory-hits .reason summary").first().click();
        await el(".exploratory-hits .study-card").first().waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await p.goto("http://test/strains");
        await el(".profile-filters summary").click();
        await el(".profile-filters input[data-slug=linalool]").check();
        await el(".profile-filters button[type=submit]").click();
        await el(".strain-tile").first().waitFor();
        await el(".profile-filters input[data-range]").check();
        await el("[name=minimum]").fill("0,123456789012345679");
        await el("[name=matrix]").fill("Demo matrix");
        await el("[name=basis]").selectOption("dry_mass");
        await el("[name=unit]").selectOption("%");
        await el(".profile-filters button[type=submit]").click();
        await el(".strain-tile").first().waitFor({ state: "detached" });
        await el("[name=minimum]").fill("0,123456789012345678");
        await el(".profile-filters button[type=submit]").click();
        await el(".strain-tile").first().waitFor();
        await el(".profile-filters input[data-range]").uncheck();
        await el(".profile-filters input[data-slug=phytol]").check();
        await el("[name=compound_match]").selectOption("all");
        await el(".profile-filters button[type=submit]").click();
        await el(".strain-tile").first().waitFor({ state: "detached" });
        await p.goto("http://test/strains/" + id);
        await el(".profile-remove").click();
        await el("dialog .btn-danger").click();
        await el(".profile-record").waitFor({ state: "detached" });
        await p.reload();
        await el(".profile-add").waitFor();
        assert.equal(await el(".profile-record").count(), 0);
        assert.deepEqual(errors, []);
        console.log(lang, "OK");
        await p.close();
      } finally {
        child.stdin.end();
      }
    }
  } finally {
    await b.close();
  }
})();
