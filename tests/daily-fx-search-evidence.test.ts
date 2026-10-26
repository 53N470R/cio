import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./helpers/sqlite";
import { Store } from "../worker/store";
import { marketSeries, refreshCurrencies } from "../worker/market";
import { SOURCES } from "../worker/providers";
import { extractEvent } from "../worker/intelligence";
import type { Article } from "../shared/types";

const xml =
  '<Envelope><Cube><Cube time="2026-10-25"><Cube currency="USD" rate="1.1"/><Cube currency="INR" rate="99"/></Cube></Cube></Envelope>';
test("FX stays cached for 24 hours and the daily job refreshes both currencies without a visitor", async () => {
  const store = new Store(testDatabase());
  let calls = 0;
  const fetcher = async () => {
    calls++;
    return new Response(xml);
  };
  await marketSeries(store, "USD", "2026-01-01", "2026-12-31", fetcher);
  await store.db
    .prepare("UPDATE market_series SET fetched_at=?")
    .bind(new Date(Date.now() - 23 * 3600000).toISOString())
    .run();
  await marketSeries(store, "USD", "2026-01-01", "2026-12-31", fetcher);
  assert.equal(calls, 1);
  await refreshCurrencies(store, fetcher);
  assert.equal(calls, 3);
  assert.equal(
    (await marketSeries(store, "INR", "2026-01-01", "2026-12-31", fetcher))
      .points[0].value,
    99,
  );
  await store.db
    .prepare("UPDATE market_series SET fetched_at=?")
    .bind(new Date(Date.now() - 25 * 3600000).toISOString())
    .run();
  await marketSeries(store, "USD", "2026-01-01", "2026-12-31", fetcher);
  assert.equal(calls, 4);
});
function article(
  id: string,
  sourceId: string,
  headline = "Atlas acquires Beacon for USD 200 million",
): Article {
  return {
    id,
    clusterId: id,
    sourceId,
    sourceName: "Fixture",
    url: `https://example.org/${id}`,
    headline,
    summary: "",
    publishedAt: "2026-10-25T00:00:00Z",
    fetchedAt: "2026-10-26T00:00:00Z",
  };
}
test("search matches every word across structured fields without case sensitivity and respects section scope", async () => {
  const store = new Store(testDatabase());
  await store.initializeSources();
  const a = article(
    "search",
    SOURCES.find((s) => s.reliability === "editorial")!.id,
  );
  const event = {
    ...extractEvent(a)!,
    domains: ["global", "private-credit"],
    geographies: ["United Arab Emirates"],
    recipient: "Beacon",
  };
  await store.saveArticle(a, event);
  assert.equal(
    (await store.events("test", { q: "PRIVATE CREDIT beacon emirates" })).total,
    1,
  );
  assert.equal(
    (
      await store.events("test", {
        q: "private credit",
        domain: "family-offices",
      })
    ).total,
    0,
  );
  assert.equal((await store.events("test", { q: "200%" })).total, 0);
});
for (const officialFirst of [false, true])
  test(`official corroboration links a matching announcement in either arrival order (${officialFirst})`, async () => {
    const store = new Store(testDatabase());
    await store.initializeSources();
    const official = SOURCES.find((s) => s.reliability === "official")!;
    const a = article(
      "news",
      SOURCES.find((s) => s.reliability === "editorial")!.id,
    );
    const b = article("official", official.id);
    for (const item of officialFirst ? [b, a] : [a, b])
      await store.saveArticle(item, extractEvent(item));
    const rows = await store.events("test", {});
    assert.equal(rows.total, 1);
    const evidence = rows.items[0].officialEvidence!;
    assert.equal(evidence.length, 1);
    assert.equal(evidence[0].url, b.url);
    assert.equal(evidence[0].sourceId, official.id);
    assert.notEqual(rows.items[0].verification, "verified");
    const other = article(
      "unrelated",
      official.id,
      "Atlas acquires Different Company for USD 300 million",
    );
    await store.saveArticle(other, extractEvent(other));
    assert.equal((await store.events("test", {})).total, 2);
  });
test("editorial repetition cannot become official evidence", async () => {
  const store = new Store(testDatabase());
  await store.initializeSources();
  const ids = SOURCES.filter((s) => s.reliability === "editorial");
  const a = article("one", ids[0].id);
  const b = article("two", ids[1].id);
  for (const item of [a, b]) await store.saveArticle(item, extractEvent(item));
  assert.deepEqual(
    (await store.events("test", {})).items[0].officialEvidence,
    [],
  );
});

test("production configuration schedules currency updates independently every day", async () => {
  const { readFile } = await import("node:fs/promises");
  const { parse } = await import("jsonc-parser");
  const config = parse(
    await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"),
  );
  assert.ok(config.triggers.crons.includes("30 0 * * *"));
  assert.ok(config.triggers.crons.includes("* * * * *"));
});

test("HTTP 200 empty feeds cannot be marked available", async () => {
  const { ingest } = await import("../worker/ingestion");
  const db = testDatabase();
  const {SOURCES}=await import("../worker/providers");
  await new Store(db).initializeSources();
  await db.prepare("UPDATE sources SET next_fetch='2030-01-01T00:00:00Z'").run();
  await db.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(SOURCES[0].id).run();
  const result = await ingest(
    { DB: db } as import("../shared/types").Env,
    async () =>
      new Response("<rss><channel><title>Empty feed</title></channel></rss>"),
    "2026-10-26T00:00:00Z",
    1,
  );
  assert.equal(result.failures, 1);
  const health = (await new Store(db).sourceHealth()).find(
    (s) => s.lastAttempt,
  )!;
  assert.equal(health.lastSuccess, null);
  assert.equal(health.failures, 1);
  assert.match(health.lastError!, /no usable feed items/);
});
