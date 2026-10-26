import { test } from "node:test";
import assert from "node:assert/strict";
import { sourceAvailability } from "../shared/source-availability";
const success = {
  lastAttempt: "2026-10-26T00:00:00Z",
  lastSuccess: "2026-10-26T00:00:00Z",
  failures: 0,
};
const failure = { ...success, failures: 1 };
const pending = { lastAttempt: null, lastSuccess: null, failures: 0 };
test("publisher availability requires a successful feed and never counts topic feeds twice", () => {
  assert.deepEqual(
    sourceAvailability([
      { ...success, publisherId: "Publisher-A" },
      { ...failure, publisherId: "publisher-a" },
      { ...pending, publisherId: "publisher-a" },
      { ...pending, publisherId: "publisher-b" },
      { ...failure, publisherId: "publisher-b" },
      { ...failure, publisherId: "publisher-c" },
    ]),
    {
      totalPublishers: 3,
      availablePublishers: 1,
      pendingPublishers: 1,
      unavailablePublishers: 1,
      totalFeeds: 6,
      availableFeeds: 1,
      pendingFeeds: 2,
      failedFeeds: 3,
    },
  );
});
test("old successful data does not conceal the latest failed check", () => {
  assert.equal(
    sourceAvailability([{ ...failure, publisherId: "one" }])
      .availablePublishers,
    0,
  );
  assert.equal(sourceAvailability([]).totalPublishers, 0);
});

test("displayed article attribution follows the verified catalogue name", async () => {
  const { Store } = await import("../worker/store");
  const { SOURCES } = await import("../worker/providers");
  const { testDatabase } = await import("./helpers/sqlite");
  const { parseFeed, extractEvent } = await import("../worker/intelligence");
  const store = new Store(testDatabase());
  await store.initializeSources();
  const [article] = await parseFeed(
    "<rss><channel><item><title>Mubadala commits USD 2 billion to infrastructure</title><link>https://example.org/attribution</link><pubDate>Sun, 25 Oct 2026 12:00:00 GMT</pubDate></item></channel></rss>",
    { ...SOURCES[0], name: "Incorrect discovery-list label" },
    "2026-10-26T00:00:00Z",
  );
  await store.saveArticle(article, extractEvent(article));
  const events = await store.events("", {});
  assert.equal(events.items[0].sourceName, SOURCES[0].name);
  assert.equal(
    (await store.detail("", events.items[0].id))?.sources[0].sourceName,
    SOURCES[0].name,
  );
});

test("retired source rows remain in storage and cannot inflate active availability", async () => {
  const { Store } = await import("../worker/store");
  const { SOURCES } = await import("../worker/providers");
  const { testDatabase } = await import("./helpers/sqlite");
  const db = testDatabase();
  const store = new Store(db);
  await store.initializeSources();
  await db
    .prepare(
      "INSERT INTO sources(id,definition,last_attempt,last_success) VALUES('retired-source',?,'2026-10-26','2026-10-26')",
    )
    .bind(
      JSON.stringify({
        ...SOURCES[0],
        id: "retired-source",
        publisherId: "retired-publisher",
      }),
    )
    .run();
  const health = await store.sourceHealth();
  assert.equal(health.length, SOURCES.length);
  assert.equal(
    health.some((s) => s.id === "retired-source"),
    false,
  );
  assert.equal(sourceAvailability(health).totalPublishers, new Set(SOURCES.map(s => s.publisherId)).size);
  assert.ok(
    await db
      .prepare("SELECT id FROM sources WHERE id='retired-source'")
      .first(),
  );
});
