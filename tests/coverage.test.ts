import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFeed, extractEvent } from "../worker/intelligence";
import { SOURCES } from "../worker/providers";
test("exchange feed times without offsets use the documented India timezone", async () => {
  const xml =
    "<rss><channel><item><title>Example Limited</title><link>https://example.org/filing.pdf</link><description>Corporate announcement</description><pubDate>16-Oct-2026 09:48:36</pubDate></item></channel></rss>";
  // The endpoint is retired from active polling, while its timezone adapter is retained.
  const { readFile } = await import("node:fs/promises");
  const archive = JSON.parse(
    await readFile(
      new URL(
        "../docs/source-evidence/2026-10-26-availability.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const source =
    SOURCES.find((s) => s.id === "nse-announcements") ??
    archive.retiredSources.find((s: any) => s.id === "nse-announcements")
      ?.definition;
  assert.ok(source);
  const rows = await parseFeed(xml, source, "2026-10-16T05:00:00.000Z");
  assert.equal(rows[0].publishedAt, "2026-10-16T04:18:36.000Z");
});
test("official regional feeds classify news without inventing investment amounts or target geography", () => {
  const a = {
    id: "fixture",
    clusterId: "fixture",
    sourceId: "admo-economy",
    sourceName: "Official synthetic fixture",
    url: "https://example.org/statement",
    headline: "Official institutional partnership announced",
    summary: "A publicly disclosed institutional development.",
    publishedAt: "2026-10-16T00:00:00.000Z",
    fetchedAt: "2026-10-16T01:00:00.000Z",
  };
  const e = extractEvent(a);
  assert.ok(e?.domains.includes("gcc"));
  assert.equal(e?.amount, null);
  assert.deepEqual(e?.geographies, []);
  const r = extractEvent({
    ...a,
    sourceId: "rbi-press",
    headline: "Auction of State Government Securities",
  });
  assert.ok(r?.domains.includes("macro"));
  assert.equal(r?.capitalKind, "none");
});
