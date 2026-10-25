import { INGESTION_POLICY } from "../shared/ingestion-policy";
import { test } from "node:test";
import assert from "node:assert/strict";
import { SOURCES } from "../worker/providers";
import { Store } from "../worker/store";
import { testDatabase } from "./helpers/sqlite";
import { ingest } from "../worker/ingestion";
import type { Env } from "../shared/types";

test("catalogue has over ninety distinct publishers, unique endpoints and discovery evidence", () => {
  assert.ok(new Set(SOURCES.map((s) => s.publisherId)).size >= 91);
  assert.equal(new Set(SOURCES.map((s) => s.id)).size, SOURCES.length);
  assert.equal(new Set(SOURCES.map((s) => s.url)).size, SOURCES.length);
  for (const source of SOURCES) {
    assert.match(source.publisherId, /^[a-z0-9-]+$/);
    assert.equal(new URL(source.url).protocol, "https:");
    assert.ok(source.discoveryUrl.startsWith("https://"));
    assert.ok(Number.isFinite(Date.parse(source.verifiedAt)));
    assert.ok(source.contentPolicy.length > 40);
  }
  assert.equal(SOURCES[0].id, "admo-economy");
  assert.equal(
    SOURCES.find((s) => s.id === "admo-economy")?.publisherId,
    SOURCES.find((s) => s.id === "admo-energy")?.publisherId,
  );
  assert.equal(
    SOURCES.find((s) => s.id === "prnewswire")?.publisherId,
    SOURCES.find((s) => s.id === "prnewswire-deals")?.publisherId,
  );
  assert.equal(
    SOURCES.find((s) => s.id === "techcrunch")?.reliability,
    "editorial",
  );
});

test("every configured feed is attempted within a bounded rotation without starving the original sources", async () => {
  const store = new Store(testDatabase());
  const seen = new Set<string>();
  const start = Date.parse("2026-10-25T01:00:00.000Z");
  const cycles = Math.ceil(SOURCES.length / INGESTION_POLICY.sourcesPerRun);
  for (let i = 0; i < cycles * 2; i++) {
    let requests = 0;
    await ingest(
      { DB: store.db } as Env,
      async (input) => {
        requests++;
        seen.add(String(input));
        return new Response(null, { status: 304 });
      },
      new Date(start + i * 60_000).toISOString(),
    );
    assert.ok(requests <= INGESTION_POLICY.sourcesPerRun);
    if (i === cycles - 1) assert.equal(seen.size, SOURCES.length);
  }
  const health = await store.sourceHealth();
  assert.equal(health.length, SOURCES.length);
  assert.ok(health.every((s) => s.lastSuccess && !s.failures));
  assert.ok(health.every((s) => Date.parse(s.lastAttempt!) > start));
});

test("a publisher's teaser limit applies to stored excerpts while full-content fields are ignored", async () => {
  const { parseFeed } = await import("../worker/intelligence");
  const source = SOURCES.find((s) => s.id === "esg-news")!;
  const [article] = await parseFeed(
    `<rss><channel><item><title>Example investment announcement</title><link>https://example.org/investment</link><pubDate>Sat, 24 Oct 2026 12:00:00 GMT</pubDate><description>${"Short feed teaser. ".repeat(30)}</description><content:encoded>Full article text must not be stored</content:encoded></item></channel></rss>`,
    source,
    "2026-10-25T00:00:00.000Z",
  );
  assert.equal(article.summary.length, 140);
  assert.ok(!article.summary.includes("Full article"));
});

test("new catalogue entries match successful dated production-parser evidence", async () => {
  const { readFile } = await import("node:fs/promises");
  const evidence = JSON.parse(
    await readFile(
      new URL(
        "../docs/source-evidence/2026-10-25-expansion.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const specialist = JSON.parse(
    await readFile(
      new URL(
        "../docs/source-evidence/2026-10-25-specialists.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const expanded = JSON.parse(
    await readFile(
      new URL(
        "../docs/source-evidence/2026-10-25-636-feeds.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const checks = new Map(
    [
      ...evidence.verifiedSources,
      ...specialist.verifiedSources,
      ...expanded.verifiedSources,
    ].map((x: any) => [x.id, x]),
  );
  for (const source of SOURCES.slice(9)) {
    const check: any = checks.get(source.id);
    assert.ok(check, source.id);
    assert.equal(check.url, source.url);
    assert.equal(check.publisherId, source.publisherId);
    assert.equal(check.status, 200);
    assert.ok(check.usableItems > 0 && check.datedItems > 0, source.id);
    assert.ok(check.bytes <= 1_500_000);
  }
});
test("expanded catalogue contains exactly 636 distinct endpoints and counts publishers separately", () => {
  assert.equal(SOURCES.length, 636);
  assert.equal(new Set(SOURCES.map((s) => s.url)).size, 636);
  assert.ok(new Set(SOURCES.map((s) => s.publisherId)).size < SOURCES.length);
});

test("headline-only syndication preserves attribution and directs readers to the publisher", async () => {
  const { parseFeed, extractEvent } = await import("../worker/intelligence");
  const [article] = await parseFeed(
    `<rss><channel><item><title>Example Capital invests USD 5 million in Atlas</title><link>https://example.org/deal</link><pubDate>Sat, 24 Oct 2026 12:00:00 GMT</pubDate><description>Licensed body must not be retained.</description></item></channel></rss>`,
    {
      id: "licensed",
      name: "Original Publisher",
      directHeadlineLink: true,
      excerptMaxCharacters: 0,
    },
    "2026-10-25T00:00:00.000Z",
  );
  assert.equal(article.summary, "");
  assert.equal(article.directHeadlineLink, true);
  assert.equal(article.sourceName, "Original Publisher");
  assert.equal(extractEvent(article)?.directHeadlineLink, true);
  assert.equal(article.url, "https://example.org/deal");
  const longHeadline = await parseFeed(
    `<rss><channel><item><title>${"x".repeat(351)}</title><link>https://example.org/long</link></item></channel></rss>`,
    { id: "licensed", name: "Original Publisher", directHeadlineLink: true },
    "2026-10-25T00:00:00.000Z",
  );
  assert.equal(longHeadline.length, 0);
});

test("overlapping topic feeds cannot count one article as multiple investments", async () => {
  const { parseFeed, extractEvent } = await import("../worker/intelligence");
  const store = new Store(testDatabase());
  await store.initializeSources();
  const xml = `<rss><channel><item><title>Mubadala commits USD 2 billion to AI infrastructure</title><link>https://example.org/one-transaction</link><pubDate>Sat, 24 Oct 2026 12:00:00 GMT</pubDate></item></channel></rss>`;
  for (const source of SOURCES.slice(0, 2)) {
    const [article] = await parseFeed(xml, source, "2026-10-25T00:00:00.000Z");
    await store.saveArticle(article, extractEvent(article));
  }
  assert.equal((await store.statistics({})).eventCount, 1);
  assert.equal(
    (
      await store.db
        .prepare("SELECT COUNT(*) count FROM articles")
        .first<{ count: number }>()
    )?.count,
    1,
  );
});
