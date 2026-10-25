import { test } from "node:test";
import assert from "node:assert/strict";
import { extractEvent } from "../worker/intelligence";
import * as history from "../worker/history";
import type { Article, Env } from "../shared/types";
import { SOURCES } from "../worker/providers";
import { ingest } from "../worker/ingestion";
import { Store } from "../worker/store";
import { testDatabase } from "./helpers/sqlite";
const at = "2026-10-25T12:00:00.000Z";
const article = (headline: string): Article => ({
  id: "a",
  clusterId: "a",
  sourceId: "test",
  sourceName: "Test",
  url: "https://example.org/a",
  headline,
  summary: "",
  publishedAt: at,
  fetchedAt: at,
});
test("private and multi family office variants share a case-insensitive domain without classifying family-owned businesses", () => {
  for (const title of [
    "PRIVATE FAMILY-OFFICE investment outlook",
    "Multi–Family Office market outlook",
    "SINGLE FAMILY INVESTMENT OFFICE outlook",
    "sOrOs FuNd MaNaGeMeNt investment outlook",
  ])
    assert.ok(
      extractEvent(article(title))?.domains.includes("family-offices"),
      title,
    );
  assert.ok(
    !extractEvent(
      article("Family-owned company invests in software"),
    )?.domains.includes("family-offices"),
  );
  assert.ok(
    !extractEvent(
      article("PremjiInvest invests in software"),
    )?.domains.includes("family-offices"),
  );
  for (const title of [
    "PRIVATE DEBT market outlook",
    "Unitranche financing outlook",
    "Pre-seed funding round",
    "Growth equity investment",
  ])
    assert.ok(extractEvent(article(title)), title);
});
test("public WordPress adapter requires dated same-publisher metadata and ignores protected, placeholder and non-English duplicates", async () => {
  const source = {
    id: "test",
    name: "Test",
    website: "https://example.org/",
    excerptMaxCharacters: 0,
    history: {
      endpoint: "https://example.org/wp-json/wp/v2/posts",
      pathPrefix: "/en/",
    },
  };
  const item = {
    link: "https://example.org/en/investment/",
    date_gmt: "2010-01-02T03:04:05",
    title: { rendered: "Fund &amp; Co invests in software" },
    excerpt: { rendered: "Do not copy" },
  };
  const rows = await history.parseHistory(
    JSON.stringify([
      item,
      { ...item, link: "https://evil.org/en/investment/" },
      { ...item, link: "https://example.org/de/investment/" },
      { ...item, date_gmt: null },
      { ...item, title: { rendered: "Hello world!" } },
      { ...item, excerpt: { protected: true } },
    ]),
    source,
    at,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].publishedAt, "2010-01-02T03:04:05.000Z");
  assert.equal(rows[0].summary, "");
  assert.equal(rows[0].headline, "Fund & Co invests in software");
  await assert.rejects(history.parseHistory("{}", source, at));
});
test("history resumes only after successful persistence, completes, then refreshes latest without resetting source recency", async () => {
  const source = SOURCES.find((s) => s.history)!;
  assert.ok(source);
  const db = testDatabase();
  const store = new Store(db);
  await store.initializeSources();
  await db
    .prepare("UPDATE sources SET next_fetch='2099-01-01' WHERE id<>?")
    .bind(source.id)
    .run();
  const pageRequests: number[] = [];
  const fetcher = async (input: string | URL | Request) => {
    const page = Number(new URL(String(input)).searchParams.get("page"));
    pageRequests.push(page);
    return new Response(
      JSON.stringify([
        {
          link: source.website + "archive-" + page,
          date_gmt: page === 1 ? "2026-10-24T00:00:00" : "2001-01-01T00:00:00",
          title: { rendered: "Private family office market outlook " + page },
        },
      ]),
      { headers: { "X-WP-TotalPages": "2" } },
    );
  };
  await ingest({ DB: db } as Env, fetcher, at);
  await ingest(
    { DB: db } as Env,
    async () => new Response("blocked", { status: 403 }),
    "2026-10-26T00:02:00Z",
  );
  assert.equal(
    (await store.sourceHealth()).find((s) => s.id === source.id)?.historyPage,
    1,
  );
  await ingest({ DB: db } as Env, fetcher, "2026-10-27T01:00:00Z");
  assert.equal(
    (await store.sourceHealth()).find((s) => s.id === source.id)?.historyPage,
    1,
  );
  await ingest({ DB: db } as Env, fetcher, "2026-10-27T13:02:00Z");
  const completed = (await store.sourceHealth()).find(
    (s) => s.id === source.id,
  )!;
  assert.equal(completed.historyComplete, true);
  assert.equal(completed.lastPublished, "2026-10-24T00:00:00.000Z");
  await store.initializeSources();
  await ingest({ DB: db } as Env, fetcher, "2026-10-28T02:00:00Z");
  assert.deepEqual(pageRequests, [1, 1, 2, 1]);
});

test("issuer metadata can link only to its explicitly verified newswire hosts", async () => {
  const source = {
    id: "issuer",
    name: "Issuer",
    website: "https://example.org/",
    history: {
      endpoint: "https://example.org/wp-json/wp/v2/posts",
      linkOrigins: ["https://www.prnewswire.com"],
    },
  };
  const row = {
    link: "https://www.prnewswire.com/news-releases/issuer-announcement.html",
    date_gmt: "2010-01-01T00:00:00",
    title: { rendered: "Issuer invests in software" },
  };
  assert.equal(
    (
      await history.parseHistory(
        JSON.stringify([row, { ...row, link: "https://other.example.com/a" }]),
        source,
        at,
      )
    ).length,
    1,
  );
});

test("dated-history targets exclude undated records and old imports create no new alerts", async () => {
  const db = testDatabase();
  const store = new Store(db);
  await store.initializeSources();
  await db
    .prepare("INSERT INTO users(id,created_at) VALUES('researcher',?)")
    .bind(at)
    .run();
  for (const [id, date] of [
    ["old", "2000-01-01T00:00:00Z"],
    ["undated", null],
  ] as const) {
    const a = {
      ...article("Family office market outlook " + id),
      id,
      url: "https://example.org/" + id,
      clusterId: id,
      sourceId: SOURCES[0].id,
      publishedAt: date,
    };
    await store.saveArticle(a, extractEvent(a));
  }
  assert.equal(
    (await store.statistics({ domain: "family-offices", datedOnly: true }))
      .eventCount,
    1,
  );
  assert.equal(
    await db
      .prepare("SELECT COUNT(*) n FROM notifications WHERE event_id='old'")
      .first("n"),
    0,
  );
});
