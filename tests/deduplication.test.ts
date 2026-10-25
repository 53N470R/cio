import { test } from "node:test";
import assert from "node:assert/strict";
import { extractEvent } from "../worker/intelligence";
import { sameInvestment } from "../worker/event-identity";
import { Store } from "../worker/store";
import { testDatabase } from "./helpers/sqlite";
import type { Article } from "../shared/types";
const article = (
  id: string,
  headline: string,
  date = "2026-10-15T12:00:00.000Z",
): Article => ({
  id,
  clusterId: id,
  sourceId: "prnewswire",
  sourceName: "Synthetic fixture only",
  url: `https://example.org/${id}`,
  headline,
  summary: "",
  publishedAt: date,
  fetchedAt: "2026-10-16T00:00:00.000Z",
});
const event = (id: string, title: string, date?: string) =>
  extractEvent(article(id, title, date))!;
test("different reports of the same acquisition match aliases, parties, value and publication window", () => {
  assert.equal(
    sameInvestment(
      event("a", "Mubadala acquires Atlas Data Centers for USD 2 billion"),
      event(
        "b",
        "Atlas Data Centers acquired by Mubadala Investment Company for USD 2 billion",
      ),
    ),
    true,
  );
  assert.equal(
    sameInvestment(
      event("a", "ADIA invests USD 500 million in Atlas Robotics"),
      event(
        "b",
        "Atlas Robotics raises USD 500 million from Abu Dhabi Investment Authority",
      ),
    ),
    true,
  );
});
test("similar investors or amounts cannot merge different deals, stages, statuses or distant dates", () => {
  const original = event(
    "a",
    "Mubadala acquires Atlas Data Centers for USD 2 billion",
  );
  for (const other of [
    event("b", "Mubadala acquires Beta Logistics for USD 2 billion"),
    event("b", "Mubadala acquires Atlas Data Centers for USD 3 billion"),
    event(
      "b",
      "Mubadala completes acquisition of Atlas Data Centers for USD 2 billion",
    ),
    event("b", "Mubadala acquires Atlas Data Centers for EUR 2 billion"),
    event(
      "b",
      "Mubadala acquires Atlas Data Centers for USD 2 billion",
      "2026-09-15T12:00:00.000Z",
    ),
  ])
    assert.equal(sameInvestment(original, other), false);
  assert.equal(
    sameInvestment(
      event(
        "a",
        "Atlas Robotics raises USD 50 million in Series B from Mubadala",
      ),
      event(
        "b",
        "Atlas Robotics raises USD 50 million in Series C from Mubadala",
      ),
    ),
    false,
  );
  assert.equal(
    sameInvestment(
      event("a", "ADIA commits USD 500 million to infrastructure"),
      event("b", "ADIA commits USD 500 million to global infrastructure"),
    ),
    false,
  );
});
test("cross-source coverage adds traceable sources without increasing totals or repeating read alerts", async () => {
  const store = new Store(testDatabase());
  await store.initializeSources();
  await store.ensureUser("alice");
  const first = article(
    "first",
    "Mubadala acquires Atlas Data Centers for USD 2 billion",
  );
  await store.saveArticle(first, extractEvent(first));
  await store.markRead("alice", "first");
  await store.bookmark("alice", "first", true);
  const second = {
    ...article(
      "second",
      "Atlas Data Centers acquired by Mubadala Investment Company for USD 2 billion",
    ),
    sourceId: "ecb",
  };
  await store.saveArticle(second, extractEvent(second));
  assert.equal((await store.events("alice", {})).total, 1);
  assert.equal((await store.detail("alice", "first"))?.sources.length, 2);
  assert.equal((await store.unreadCounts("alice")).global ?? 0, 0);
  const stats = await store.statistics({});
  assert.equal(stats.eventCount, 1);
  assert.equal(stats.capital[0].value, 2e9);
  assert.equal((await store.events("alice", { bookmarked: true })).total, 1);
});

test("simultaneous provider arrivals serialize identity resolution before persistence", async () => {
  const { ingest } = await import("../worker/ingestion");
  const db = testDatabase();
  const store = new Store(db);
  await store.ensureUser("alice");
  const result = await ingest(
    { DB: db } as import("../shared/types").Env,
    async (input) => {
      const title = String(input).includes("/economy/")
        ? "Mubadala acquires Atlas Robotics for USD 2 billion"
        : "Atlas Robotics acquired by Mubadala Investment Company for USD 2 billion";
      return new Response(
        `<rss><channel><item><title>${title}</title><link>https://example.org/${String(input).includes("/economy/") ? "one" : "two"}</link><pubDate>Fri, 16 Oct 2026 01:00:00 GMT</pubDate></item></channel></rss>`,
      );
    },
    "2026-10-16T02:00:00.000Z",
  );
  assert.equal(result.newEvents, 1);
  assert.equal(result.newArticles, 2);
  assert.equal((await store.events("alice", {})).total, 1);
});

test("same parties and amount cannot merge explicitly different project scopes", () => {
  assert.equal(
    sameInvestment(
      event(
        "solar",
        "ADIA invests USD 100 million in Atlas Energy for a solar project",
      ),
      event(
        "wind",
        "ADIA invests USD 100 million in Atlas Energy for a wind project",
      ),
    ),
    false,
  );
});
