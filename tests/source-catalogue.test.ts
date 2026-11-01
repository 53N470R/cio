import expansionEvidence from "../docs/source-evidence/2026-10-26-toward-fifty-thousand.json";
import csvEvidence from "../docs/source-evidence/2026-10-26-csv-outlets.json";
import fiveThousandEvidence from "../docs/source-evidence/2026-10-26-five-thousand.json";
import middleEastEvidence from "../docs/source-evidence/2026-10-26-middle-east.json";
import { INGESTION_POLICY } from "../shared/ingestion-policy";
import { test } from "node:test";
import assert from "node:assert/strict";
import { SOURCES } from "../worker/providers";
import { ARCHIVE_SOURCES } from "./helpers/archive-catalogue";
import { Store } from "../worker/store";
import { testDatabase } from "./helpers/sqlite";
import { ingest } from "../worker/ingestion";
import type { Env } from "../shared/types";

test("catalogue has over ninety distinct publishers, unique endpoints and discovery evidence", () => {
  const SOURCES = ARCHIVE_SOURCES;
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

test("historical catalogue entries retain successful dated production-parser evidence", async () => {
  const SOURCES = ARCHIVE_SOURCES;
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
  const publishers = JSON.parse(
    await readFile(
      new URL(
        "../docs/source-evidence/2026-10-26-publishers.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const availability = JSON.parse(
    await readFile(
      new URL(
        "../docs/source-evidence/2026-10-26-availability.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const doubled = JSON.parse(
    await readFile(
      new URL(
        "../docs/source-evidence/2026-10-26-doubled-publishers.json",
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
      ...publishers.verifiedSources,
      ...availability.verifiedSources,
      ...doubled.verifiedSources,
      ...middleEastEvidence.verifiedSources,
      ...fiveThousandEvidence.verifiedSources,
      ...fiveThousandEvidence.institutionSources,
      ...csvEvidence.verifiedSources,
      ...expansionEvidence.verifiedSources,
    ].map((x: any) => [x.id, x]),
  );
  for (const source of SOURCES.slice(9, expansionEvidence.activeFeeds)) {
    const check: any = checks.get(source.id);
    assert.ok(check, source.id);
    assert.equal(check.url, source.url);
    assert.equal(check.publisherId, source.publisherId);
    assert.equal(check.status, 200);
    assert.ok(check.usableItems > 0 && check.datedItems > 0, source.id);
    assert.ok(check.bytes <= 1_500_000);
  }
});
test("expanded catalogue includes verified Middle East additions with distinct endpoints", () => {
  const SOURCES = ARCHIVE_SOURCES;
  assert.ok(new Set(SOURCES.map((s) => s.publisherId)).size >= expansionEvidence.activePublishers);
  assert.equal(new Set(SOURCES.map((s) => s.url)).size, SOURCES.length);
  assert.ok(SOURCES.length > 2198);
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

test("a warm catalogue check avoids resending all source definitions and still initializes a fresh database", async () => {
  const db = testDatabase();
  const statements: string[] = [];
  const observed = {
    prepare(sql: string) {
      statements.push(sql);
      return db.prepare(sql);
    },
    batch: db.batch.bind(db),
  };
  const store = new Store(observed);
  await store.initializeSources();
  statements.length = 0;
  await store.initializeSources();
  assert.ok(
    !statements.some((sql) => /INSERT INTO sources/.test(sql)),
    "warm initialization must not resend the catalogue",
  );
  const second = testDatabase();
  await new Store(second).initializeSources();
  assert.equal(
    (
      await second
        .prepare("SELECT COUNT(*) n FROM sources")
        .first<{ n: number }>()
    )?.n,
    SOURCES.length,
  );
});

test("source health reads mutable state without transferring static definitions from the database", async () => {
  const db = testDatabase();
  await new Store(db).initializeSources();
  await db
    .prepare(
      "UPDATE sources SET failures=2,last_error='temporary',item_count=7 WHERE id=?",
    )
    .bind(SOURCES[0].id)
    .run();
  const statements: string[] = [];
  const store = new Store({
    prepare(sql: string) {
      statements.push(sql);
      return db.prepare(sql);
    },
    batch: db.batch.bind(db),
  });
  const health = await store.sourceHealth();
  assert.ok(!statements.some((sql) => /SELECT s\.\*|(?:SELECT|,)\s*s\.definition\s*(?:,|FROM)/.test(sql)));
  const entry = health.find((s) => s.id === SOURCES[0].id)!;
  assert.equal(entry.contentPolicy, SOURCES[0].contentPolicy);
  assert.equal(entry.failures, 2);
  assert.equal(entry.itemCount, 7);
});

test("new publisher evidence has one fresh, business-relevant primary feed per publisher", async () => {
  const SOURCES = ARCHIVE_SOURCES;
  const { readFile } = await import("node:fs/promises");
  const { verifiedSources: checks } = JSON.parse(
    await readFile(
      new URL(
        "../docs/source-evidence/2026-10-26-publishers.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  assert.equal(checks.length, 836);
  assert.equal(new Set(checks.map((c: any) => c.publisherDomain)).size, 836);
  assert.equal(new Set(checks.map((c: any) => c.publisherId)).size, 836);
  assert.equal(new Set(checks.map((c: any) => c.fingerprint)).size, 836);
  const availability = JSON.parse(
    await readFile(
      new URL(
        "../docs/source-evidence/2026-10-26-availability.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  for (const c of checks) {
    assert.ok(c.datedItems >= 2 && c.businessItems >= 1, c.id);
    assert.ok(
      Date.parse(c.latest) >= Date.parse(c.checkedAt) - 120 * 86400000,
      c.id,
    );
    const source = SOURCES.find((s) => s.id === c.id);
    if (!source) {
      const retirement = availability.retiredSources.find(
        (s: any) => s.id === c.id,
      );
      assert.ok(retirement?.reason, c.id);
      assert.ok(
        SOURCES.some((s) => s.id === retirement.replacementSourceId),
        c.id,
      );
      continue;
    }
    assert.equal(source.excerptMaxCharacters, 0);
    assert.equal(source.directHeadlineLink, true);
    assert.equal(source.discoveryUrl, source.url);
  }
});

test("a changed catalogue revision updates definitions without resetting source health", async () => {
  const db = testDatabase();
  const store = new Store(db);
  await store.initializeSources();
  await db
    .prepare(
      "UPDATE sources SET definition=json_set(definition,'$.name','old name','$._catalogueRevision','old version'),last_success='2026-10-25T12:00:00.000Z',failures=2 WHERE id=?",
    )
    .bind(SOURCES[0].id)
    .run();
  await store.initializeSources();
  const saved = await db
    .prepare("SELECT definition,last_success,failures FROM sources WHERE id=?")
    .bind(SOURCES[0].id)
    .first<any>();
  assert.equal(JSON.parse(saved.definition).name, SOURCES[0].name);
  assert.notEqual(
    JSON.parse(saved.definition)._catalogueRevision,
    "old version",
  );
  assert.equal(saved.last_success, "2026-10-25T12:00:00.000Z");
  assert.equal(saved.failures, 2);
});
