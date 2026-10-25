import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./helpers/sqlite";
import { Store } from "../worker/store.ts";
import { extractEvent } from "../worker/intelligence.ts";
import { SOURCES } from "../worker/providers.ts";
import type { Article } from "../shared/types.ts";
const at = "2026-10-16T02:00:00.000Z";
const fixture = (
  id: string,
  title = "Mubadala commits USD 2 billion to AI infrastructure",
): Article => ({
  id: `a-${id}`,
  clusterId: id,
  sourceId: SOURCES[0].id,
  sourceName: SOURCES[0].name,
  url: `https://example.org/${id}`,
  headline: title,
  summary: "Synthetic automated-test fixture.",
  publishedAt: at,
  fetchedAt: at,
});
test("duplicate coverage persists one event and one unread alert per domain per user", async () => {
  const store = new Store(testDatabase());
  await store.initializeSources();
  await store.ensureUser("alice");
  const a = fixture("deal");
  await store.saveArticle(a, extractEvent(a));
  await store.saveArticle(
    { ...a, id: "syndication", url: "https://other.org/deal" },
    extractEvent(a),
  );
  const list = await store.events("alice", {});
  assert.equal(list.total, 1);
  assert.equal((await store.unreadCounts("alice"))["ai-technology"], 1);
  const detail = await store.detail("alice", "deal");
  assert.equal(detail?.sources.length, 2);
  await store.markRead("alice", "deal");
  assert.equal((await store.unreadCounts("alice"))["global"] ?? 0, 0);
  await store.saveArticle(a, extractEvent(a));
  assert.equal((await store.unreadCounts("alice"))["global"] ?? 0, 0);
});
test("an updated headline at the same canonical URL cannot create a duplicate transaction", async () => {
  const store = new Store(testDatabase());
  await store.initializeSources();
  const a = fixture("deal");
  await store.saveArticle(a, extractEvent(a));
  const updated = {
    ...a,
    clusterId: "changed-headline",
    headline: "Mubadala commits USD 2 billion to additional AI infrastructure",
  };
  await store.saveArticle(updated, extractEvent(updated));
  assert.equal((await store.events("alice", {})).total, 1);
});
test("statistics count multi-sector events once and separate currencies, status and amount purpose", async () => {
  const store = new Store(testDatabase());
  await store.initializeSources();
  await store.ensureUser("alice");
  for (const [id, title] of [
    ["a", "Mubadala commits USD 2 billion to AI infrastructure"],
    ["b", "Atlas targets EUR 500 million for a private equity fund"],
    ["c", "Atlas completes acquisition of Example for GBP 12.5 million"],
    [
      "d",
      "Atlas acquires Example for USD 5 million and assumes USD 2 million of debt",
    ],
  ]) {
    const a = fixture(id, title);
    await store.saveArticle(a, extractEvent(a));
  }
  const stats = await store.statistics({});
  assert.equal(stats.eventCount, 4);
  assert.equal(stats.reviewCount, 1);
  assert.equal(stats.verifiedCount, 0);
  assert.deepEqual(
    { ...stats.capital.find((x) => x.currency === "USD") },
    {
      currency: "USD",
      kind: "commitment",
      status: "announced",
      value: 2e9,
      count: 1,
    },
  );
  assert.equal(stats.capital.length, 3);
  assert.equal(stats.completedCount, 1);
});
test("bookmarks, watch relevance, read state and preferences are isolated by user", async () => {
  const store = new Store(testDatabase());
  await store.initializeSources();
  await store.ensureUser("alice");
  await store.ensureUser("bob");
  const a = fixture("deal");
  await store.saveArticle(a, extractEvent(a));
  await store.bookmark("alice", "deal", true);
  await store.addWatch("alice", "Mubadala", "investor");
  await store.markRead("alice", "deal");
  assert.equal(
    (await store.events("alice", { bookmarked: true, watched: true })).total,
    1,
  );
  assert.equal((await store.events("bob", { bookmarked: true })).total, 0);
  assert.equal((await store.unreadCounts("bob")).global, 1);
  assert.equal((await store.watches("alice"))[0].relatedCount, 1);
  await store.savePreferences("alice", { theme: "light", mode: "terminal" });
  assert.deepEqual(await store.preferences("alice"), {
    theme: "light",
    mode: "terminal",
  });
  assert.deepEqual(await store.preferences("bob"), {});
});
test("lease excludes concurrent ingestion and expires without stealing a live lease", async () => {
  const store = new Store(testDatabase());
  assert.equal(await store.acquireLease("first", at), true);
  assert.equal(await store.acquireLease("second", at), false);
  await store.releaseLease("second");
  assert.equal(await store.acquireLease("third", at), false);
  assert.equal(
    await store.acquireLease("third", "2026-10-16T02:03:00.000Z"),
    true,
  );
});
