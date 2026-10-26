import { INGESTION_POLICY } from "../shared/ingestion-policy";
import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase, resetQueryBudget } from "./helpers/sqlite";
import { Store } from "../worker/store";
import { SOURCES } from "../worker/providers";
import { ingest } from "../worker/ingestion";
import { parseFx, marketSeries } from "../worker/market";
import { authenticate } from "../worker/auth";
import worker from "../worker/index";
import type { Env } from "../shared/types";
import { extractEvent } from "../worker/intelligence";
test("the command center prioritizes institutional capital over newer general market coverage", async () => {
  const store = new Store(testDatabase());
  await store.initializeSources();
  const capital = {
    id: "older",
    clusterId: "older",
    sourceId: "prnewswire",
    sourceName: "Test fixture only",
    url: "https://example.org/deal",
    headline: "Atlas commits USD 2 billion to infrastructure",
    summary: "",
    publishedAt: "2026-10-14T00:00:00.000Z",
    fetchedAt: "2026-10-16T00:00:00.000Z",
  };
  const market = {
    ...capital,
    id: "newer",
    clusterId: "newer",
    url: "https://example.org/policy",
    headline: "Federal Reserve announces policy decision",
    publishedAt: "2026-10-16T00:00:00.000Z",
  };
  await store.saveArticle(capital, extractEvent(capital));
  await store.saveArticle(market, extractEvent(market));
  const response = await worker.fetch(
    new Request("http://127.0.0.1:8787/api/dashboard"),
    { DB: store.db, ENVIRONMENT: "development", AUTH_MODE: "local" } as Env,
    {} as ExecutionContext,
  );
  const dashboard = (await response.json()) as { events: { id: string }[] };
  assert.equal(dashboard.events[0].id, "older");
});
test("protected application assets retain CSP and no-store headers", async () => {
  const env = {
    DB: testDatabase(),
    ENVIRONMENT: "development",
    AUTH_MODE: "local",
    ASSETS: {
      fetch: async () =>
        new Response("<html>Private shell</html>", {
          headers: { "Cache-Control": "public, max-age=0" },
        }),
    },
  } as unknown as Env;
  const response = await worker.fetch(
    new Request("http://127.0.0.1:8787/"),
    env,
    {} as ExecutionContext,
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.ok(
    response.headers
      .get("content-security-policy")
      ?.includes("frame-ancestors 'none'"),
  );
});
test("real ingestion persists classified records, throttles duplicate cycles and recovers from feed outages", async () => {
  const store = new Store(testDatabase());
  await store.ensureUser("alice");
  let calls = 0;
  const fetcher = async (input: any) => {
    calls++;
    if (String(input).includes("federalreserve"))
      return new Response("unavailable", { status: 503 });
    return new Response(
      "<rss><channel><item><title>Mubadala commits USD 2 billion to AI infrastructure</title><link>https://example.org/deal</link><pubDate>Fri, 16 Oct 2026 01:00:00 GMT</pubDate></item></channel></rss>",
      { headers: { etag: '"v1"' } },
    );
  };
  const result = await ingest(
    { DB: store.db } as Env,
    fetcher,
    "2026-10-16T02:00:00.000Z",
  );
  assert.equal(result.newEvents, 1);
  assert.equal((await store.events("alice", {})).total, 1);
  assert.equal((await store.unreadCounts("alice"))["ai-technology"], 1);
  for (
    let i = 1;
    i < Math.ceil(SOURCES.length / INGESTION_POLICY.sourcesPerRun);
    i++
  )
    await ingest(
      { DB: store.db } as Env,
      fetcher,
      new Date(
        Date.parse("2026-10-16T02:00:00.000Z") + i * 60_000,
      ).toISOString(),
    );
  const repeatAt = new Date(
    Date.parse("2026-10-16T02:00:00.000Z") +
      (Math.ceil(SOURCES.length / INGESTION_POLICY.sourcesPerRun) - 1) *
        60_000 +
      30_000,
  ).toISOString();
  const throttled = (await store.sourceHealth()).filter(
    (s) => s.nextFetch && s.nextFetch > repeatAt,
  );
  const repeated = await ingest({ DB: store.db } as Env, fetcher, repeatAt);
  assert.equal(repeated.newEvents, 0);
  const afterRepeat = await store.sourceHealth();
  for (const source of throttled)
    assert.equal(
      afterRepeat.find((s) => s.id === source.id)?.lastAttempt,
      source.lastAttempt,
    );
  assert.equal(
    (await store.sourceHealth()).find((s) => s.id === "federal-reserve")
      ?.failures,
    1,
  );
  for (
    let i = 0;
    i < Math.ceil(SOURCES.length / INGESTION_POLICY.sourcesPerRun);
    i++
  )
    await ingest(
      { DB: store.db } as Env,
      async () => new Response(null, { status: 304 }),
      new Date(
        Date.parse("2026-10-16T02:00:00.000Z") +
          (Math.ceil(SOURCES.length / INGESTION_POLICY.sourcesPerRun) +
            24 * 60 +
            i) *
            60_000,
      ).toISOString(),
    );
  assert.equal(
    (await store.sourceHealth()).find((s) => s.id === "federal-reserve")
      ?.failures,
    0,
  );
  assert.equal((await store.events("alice", {})).total, 1);
});
test("sixteen distinct forty-item feeds fit within the free-tier fifty-query invocation budget", async () => {
  const db = testDatabase();
  await new Store(db).initializeSources();
  await db.prepare("UPDATE sources SET next_fetch='2030-01-01T00:00:00Z'").run();
  for(const source of SOURCES.filter(source=>!source.history).slice(0,16))await db.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(source.id).run();
  resetQueryBudget(db,50);
  let feed = 0;
  const result = await ingest(
    { DB: db } as Env,
    async () => {
      const offset = feed++ * 40;
      const xml = `<rss><channel>${Array.from({ length: 40 }, (_, i) => `<item><title>Example Fund ${offset + i} commits USD 2 billion to infrastructure</title><link>https://example.org/${offset + i}</link><pubDate>Fri, 16 Oct 2026 01:00:00 GMT</pubDate></item>`).join("")}</channel></rss>`;
      return new Response(xml);
    },
    "2026-10-16T02:00:00.000Z",
  );
  assert.equal(result.newEvents, 640);
  assert.equal(result.failures, 0);
});
const fx =
  '<gesmes:Envelope><Cube><Cube time="2026-10-14"><Cube currency="USD" rate="1.1"/><Cube currency="INR" rate="99"/></Cube><Cube time="2026-10-15"><Cube currency="USD" rate="1.2"/></Cube></Cube></gesmes:Envelope>';
test("historical FX uses only authentic observations, ordered by date, with absent sessions absent", () => {
  assert.deepEqual(parseFx(fx, "USD"), [
    { date: "2026-10-14", value: 1.1 },
    { date: "2026-10-15", value: 1.2 },
  ]);
  assert.deepEqual(parseFx(fx, "INR"), [{ date: "2026-10-14", value: 99 }]);
  assert.throws(() => parseFx("<html>denied</html>", "USD"));
  assert.throws(() => parseFx(fx.replace('rate="1.1"', 'rate="-10"'), "USD"));
});
test("market outage preserves valid cached history and reports stale data", async () => {
  const store = new Store(testDatabase());
  const live = await marketSeries(
    store,
    "USD",
    "2026-10-01",
    "2026-10-16",
    async () => new Response(fx),
  );
  assert.equal(live.points.length, 2);
  await store.db
    .prepare("UPDATE market_series SET fetched_at='2020-01-01T00:00:00Z'")
    .run();
  const cached = await marketSeries(
    store,
    "USD",
    "2026-10-01",
    "2026-10-16",
    async () => new Response("no", { status: 503 }),
  );
  assert.equal(cached.points.length, 2);
  assert.equal(cached.stale, true);
  assert.ok(cached.error);
});
test("local bypass rejects deployed hosts and production; forged identity headers do not authenticate", async () => {
  const local = { ENVIRONMENT: "development", AUTH_MODE: "local" } as Env;
  assert.equal(
    await authenticate(
      new Request("http://127.0.0.1:8787/api/dashboard"),
      local,
    ),
    "local-researcher",
  );
  assert.equal(
    await authenticate(
      new Request("https://atlas.example.com/api/dashboard"),
      local,
    ),
    null,
  );
  assert.equal(
    await authenticate(new Request("http://localhost/api/dashboard"), {
      ...local,
      ENVIRONMENT: "production",
    }),
    null,
  );
  assert.equal(
    await authenticate(
      new Request("https://atlas.example.com/api/dashboard", {
        headers: {
          "Cf-Access-Authenticated-User-Email": "fake@example.com",
          "Cf-Access-Jwt-Assertion": "fake",
        },
      }),
      { ENVIRONMENT: "production" } as Env,
    ),
    null,
  );
});
test("protected API fails closed and rejects cross-origin mutations before persistence", async () => {
  const env = { DB: testDatabase(), ENVIRONMENT: "production" } as Env;
  const ctx = {
    waitUntil() {},
    passThroughOnException() {},
  } as unknown as ExecutionContext;
  assert.equal(
    (
      await worker.fetch(
        new Request("https://atlas.example.com/api/dashboard"),
        env,
        ctx,
      )
    ).status,
    401,
  );
  const local = { ...env, ENVIRONMENT: "development", AUTH_MODE: "local" };
  const request = new Request("http://127.0.0.1:8787/api/watchlists", {
    method: "POST",
    headers: {
      origin: "https://evil.example",
      "content-type": "application/json",
    },
    body: JSON.stringify({ term: "Mubadala", kind: "investor" }),
  });
  assert.equal((await worker.fetch(request, local, ctx)).status, 403);
  const bad = new Request("http://127.0.0.1:8787/api/watchlists", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ term: "", kind: "investor" }),
  });
  assert.equal((await worker.fetch(bad, local, ctx)).status, 400);
});
