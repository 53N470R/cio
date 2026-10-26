import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase, resetQueryBudget } from "./helpers/sqlite";
import { ingest } from "../worker/ingestion";
import { SOURCES } from "../worker/providers";
import { Store } from "../worker/store";
import type { Env } from "../shared/types";

test("D1 batches consume one API call and preserve atomic rollback", async () => {
  const db = testDatabase(2);
  await db.batch(
    [0, 1, 2].map((i) =>
      db
        .prepare("INSERT INTO ingestion_runs(id,started_at) VALUES(?,?)")
        .bind(String(i), "2026-10-25"),
    ),
  );
  assert.equal(
    await db.prepare("SELECT COUNT(*) AS n FROM ingestion_runs").first("n"),
    3,
  );
  const rollback = testDatabase();
  await assert.rejects(
    rollback.batch([
      rollback.prepare(
        "INSERT INTO ingestion_runs(id,started_at) VALUES('a','now')",
      ),
      rollback.prepare(
        "INSERT INTO ingestion_runs(id,started_at) VALUES('a','now')",
      ),
    ]),
  );
  assert.equal(
    await rollback
      .prepare("SELECT COUNT(*) AS n FROM ingestion_runs")
      .first("n"),
    0,
  );
});

test("a full fast invocation ingests sixteen distinct forty-item feeds below fifty D1 calls", async () => {
  const db = testDatabase();
  await new Store(db).initializeSources();
  await db.prepare("UPDATE sources SET next_fetch='2030-01-01T00:00:00Z'").run();
  for(const source of SOURCES.filter(source=>!source.history).slice(0,16))await db.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(source.id).run();
  resetQueryBudget(db,50);
  let calls = 0,
    active = 0,
    peak = 0;
  const result = await ingest(
    { DB: db } as Env,
    async () => {
      const offset = calls++ * 40;
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setImmediate(resolve));
      active--;
      return new Response(
        `<rss><channel>${Array.from({ length: 40 }, (_, i) => `<item><title>Example Fund ${offset + i} commits USD 2 billion to infrastructure</title><link>https://example.org/deal/${offset + i}</link><pubDate>Sun, 25 Oct 2026 01:00:00 GMT</pubDate></item>`).join("")}</channel></rss>`,
      );
    },
    "2026-10-25T02:00:00.000Z",
  );
  assert.equal(calls, 16);
  assert.equal(peak, 6);
  assert.equal(result.newArticles, 640);
  assert.equal(result.newEvents, 640);
  assert.equal(result.failures, 0);
});

test("all configured feeds receive an initial check within a bounded scheduled rotation", async () => {
  const db = testDatabase();
  const seen = new Set<string>();
  for (let minute = 0; minute < Math.ceil(SOURCES.length / 16); minute++) {
    await ingest(
      { DB: db } as Env,
      async (input) => {
        seen.add(String(input));
        return new Response(null, { status: 304 });
      },
      new Date(
        Date.parse("2026-10-25T02:00:00Z") + minute * 60_000,
      ).toISOString(),
    );
  }
  assert.equal(seen.size, SOURCES.length);
});

test("fast waves preserve validators and merge duplicate transactions across waves", async () => {
  const db = testDatabase();
  const store = new Store(db);
  await store.initializeSources();
  await db
    .prepare(
      "UPDATE sources SET etag='\"cached\"',last_modified='Sat, 24 Oct 2026 12:00:00 GMT' WHERE id=?",
    )
    .bind(SOURCES[0].id)
    .run();
  await db.prepare("UPDATE sources SET next_fetch='2030-01-01T00:00:00Z'").run();
  for(const source of SOURCES.slice(0,16))await db.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(source.id).run();
  const seen: string[] = [];
  let validators: Headers | undefined;
  const result = await ingest(
    { DB: db } as Env,
    async (input, init) => {
      const index = SOURCES.findIndex((s) => s.url === String(input));
      seen.push(String(input));
      if (index === 0) validators = new Headers(init?.headers);
      if (index !== 0 && index !== 8)
        return new Response(null, { status: 304 });
      const title =
        index === 0
          ? "Mubadala acquires Atlas Data Centers for USD 2 billion"
          : "Atlas Data Centers acquired by Mubadala Investment Company for USD 2 billion";
      return new Response(
        `<rss><channel><item><title>${title}</title><link>https://example.org/report/${index}</link><pubDate>Sun, 25 Oct 2026 01:00:00 GMT</pubDate></item></channel></rss>`,
      );
    },
    "2026-10-25T02:00:00.000Z",
  );
  assert.equal(seen.length, 16);
  assert.equal(validators?.get("If-None-Match"), '"cached"');
  assert.equal(
    validators?.get("If-Modified-Since"),
    "Sat, 24 Oct 2026 12:00:00 GMT",
  );
  assert.equal(result.newArticles, 2);
  assert.equal(result.newEvents, 1);
});

test("longer ingestion renews only its own live lease", async () => {
  const store = new Store(testDatabase());
  assert.equal(
    await store.acquireLease("run", "2026-10-25T02:00:00.000Z"),
    true,
  );
  assert.equal(
    await store.renewLease("other", "2026-10-25T02:01:00.000Z"),
    false,
  );
  assert.equal(await store.renewLease("run", "2026-10-25T02:01:00.000Z"), true);
  assert.equal(
    await store.acquireLease("other", "2026-10-25T02:02:30.000Z"),
    false,
  );
  assert.equal(
    await store.renewLease("run", "2026-10-25T02:03:01.000Z"),
    false,
  );
});

test("slow waves schedule the next check after each actual successful fetch", async (t) => {
  let clock = 100_000;
  t.mock.method(Date, "now", () => clock);
  const db = testDatabase();
  const start = Date.parse("2026-10-25T02:00:00.000Z");
  await ingest(
    { DB: db } as Env,
    async () => {
      clock += 1500;
      return new Response(null, { status: 304 });
    },
    new Date(start).toISOString(),
  );
  const health = await new Store(db).sourceHealth();
  const first = health.find((s) => s.id === SOURCES[0].id)!;
  assert.ok(Date.parse(first.lastSuccess!) >= start + 6000);
  assert.ok(
    Date.parse(first.nextFetch!) >=
      Date.parse(first.lastSuccess!) + first.intervalSeconds * 1000,
  );
});

test("failed feeds close their response bodies and do not block healthy siblings", async () => {
  let cancelled = false;
  const db = testDatabase();
  const result = await ingest(
    { DB: db } as Env,
    async (input) => {
      if (String(input) === SOURCES[0].url)
        return new Response(
          new ReadableStream({
            cancel() {
              cancelled = true;
            },
          }),
          { status: 403 },
        );
      return new Response(null, { status: 304 });
    },
    "2026-10-25T02:00:00.000Z",
  );
  assert.equal(cancelled, true);
  assert.equal(result.failures, 1);
  const health = await new Store(db).sourceHealth();
  assert.equal(health.filter((s) => s.lastSuccess).length, 15);
});

test("a retry releases the failed HTTP response before opening another request", async () => {
  const { fetchBounded } = await import("../worker/providers");
  let cancelled = false,
    attempts = 0;
  await fetchBounded("https://example.org/feed", {}, async () => {
    if (++attempts === 1)
      return new Response(
        new ReadableStream({
          cancel() {
            cancelled = true;
          },
        }),
        { status: 503 },
      );
    assert.equal(cancelled, true);
    return new Response("ok");
  });
});

test("two feeds sharing a URL with different headlines cannot create two events", async () => {
  const db = testDatabase();
  let call = 0;
  const result = await ingest(
    { DB: db } as Env,
    async () => {
      const index = call++;
      if (index > 1) return new Response(null, { status: 304 });
      const title =
        index === 0
          ? "Federal Reserve interest rate decision"
          : "Federal Reserve announces interest rate decision";
      return new Response(
        `<rss><channel><item><title>${title}</title><link>https://example.org/shared-release</link><pubDate>Sun, 25 Oct 2026 01:00:00 GMT</pubDate></item></channel></rss>`,
      );
    },
    "2026-10-25T02:00:00.000Z",
  );
  assert.equal(result.newArticles, 1);
  assert.equal(result.newEvents, 1);
  assert.equal(
    await db.prepare("SELECT COUNT(*) AS n FROM events").first("n"),
    1,
  );
  assert.equal(
    await db.prepare("SELECT COUNT(*) AS n FROM event_sources").first("n"),
    1,
  );
});

test("an existing URL identity takes precedence over a new matching headline in the same chunk", async () => {
  const { parseFeed, extractEvent } = await import("../worker/intelligence");
  const db = testDatabase();
  const store = new Store(db);
  await store.initializeSources();
  const xml = (title: string, url: string) =>
    `<rss><channel><item><title>${title}</title><link>${url}</link><pubDate>Sun, 25 Oct 2026 01:00:00 GMT</pubDate></item></channel></rss>`;
  const [original] = await parseFeed(
    xml("Federal Reserve policy announcement", "https://example.org/shared"),
    SOURCES[0],
    "2026-10-25T01:30:00Z",
  );
  await store.saveArticle(original, extractEvent(original));
  await db.prepare("UPDATE sources SET next_fetch='2030-01-01T00:00:00Z'").run();
  for(const source of SOURCES.filter(source=>!source.history).slice(0,16))await db.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(source.id).run();
  let call = 0;
  const result = await ingest(
    { DB: db } as Env,
    async () => {
      const index = call++;
      return index > 1
        ? new Response(null, { status: 304 })
        : new Response(
            xml(
              "Federal Reserve announces interest rate decision",
              index === 0
                ? "https://example.org/shared"
                : "https://example.org/new-report",
            ),
          );
    },
    "2026-10-25T02:00:00.000Z",
  );
  assert.equal(result.newEvents, 0);
  const articles = await db
    .prepare("SELECT cluster_id FROM articles")
    .all<{ cluster_id: string }>();
  assert.ok(articles.results.every((a) => a.cluster_id === original.clusterId));
});
