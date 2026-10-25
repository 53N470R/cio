import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractEvent,
  normalizeUrl,
  parseFeed,
} from "../worker/intelligence.ts";
import type { Article } from "../shared/types.ts";
const article = (headline: string, summary = ""): Article => ({
  id: "fixture",
  clusterId: "fixture-cluster",
  sourceId: "test",
  sourceName: "Synthetic fixture — tests only",
  url: "https://example.org/release",
  headline,
  summary,
  publishedAt: "2026-10-15T10:00:00.000Z",
  fetchedAt: "2026-10-16T02:00:00.000Z",
});
test("explicit commitments preserve evidence, currency, announcement status and multiple sectors", () => {
  const e = extractEvent(
    article("Mubadala commits USD 2 billion to AI data center infrastructure"),
  )!;
  assert.equal(e.amount, 2_000_000_000);
  assert.equal(e.currency, "USD");
  assert.equal(e.status, "announced");
  assert.equal(e.capitalKind, "commitment");
  assert.equal(e.investor, "Mubadala");
  assert.equal(e.completedAt, null);
  assert.ok(
    e.domains.includes("gcc") &&
      e.domains.includes("ai-technology") &&
      e.domains.includes("infrastructure"),
  );
  assert.ok(
    e.evidence.some(
      (x) => x.field === "amount" && x.quote.includes("USD 2 billion"),
    ),
  );
});
test("currency codes normalize casing into the same aggregation currency", () => {
  assert.equal(
    extractEvent(article("Atlas commits usd 5 million to infrastructure"))!
      .currency,
    "USD",
  );
  assert.equal(
    extractEvent(article("Atlas commits us$ 5 million to infrastructure"))!
      .currency,
    "USD",
  );
});
test("fundraising targets never become deployments and ambiguous multi-amount text requires review", () => {
  const target = extractEvent(
    article("Atlas Capital targets EUR 500 million for a private equity fund"),
  )!;
  assert.equal(target.capitalKind, "fundraising_target");
  assert.equal(target.status, "announced");
  const many = extractEvent(
    article(
      "Atlas acquires a company for USD 50 million",
      "The company reported USD 80 million in revenue.",
    ),
  )!;
  assert.equal(many.verification, "review_required");
});
test("funding recipient is not misrepresented as investor; dollar sign alone has no assumed currency", () => {
  const e = extractEvent(
    article("Example AI raises $40 million in Series B funding round"),
  )!;
  assert.equal(e.investor, null);
  assert.equal(e.recipient, "Example AI");
  assert.equal(e.currency, null);
  assert.equal(e.verification, "review_required");
});
test("completion is only recorded when directly asserted and publication is not claimed as occurrence", () => {
  const e = extractEvent(
    article("Atlas completes acquisition of Example for GBP 12.5 million"),
  )!;
  assert.equal(e.status, "completed");
  assert.equal(e.completedAt, null);
  assert.equal(e.occurredAt, null);
  assert.equal(
    extractEvent(
      article(
        "Atlas announces acquisition of Example",
        "The transaction is expected to close in December.",
      ),
    )!.status,
    "announced",
  );
});
test("non-investment marketing is excluded and policy remains non-capital intelligence", () => {
  assert.equal(
    extractEvent(article("New mobile phone case launches in five colors")),
    null,
  );
  const e = extractEvent(
    article("Federal Reserve announces monetary policy decision"),
  )!;
  assert.equal(e.amount, null);
  assert.equal(e.capitalKind, "none");
  assert.ok(e.domains.includes("macro"));
});
test("policy consultation, revenue guidance and distribution amounts are never capital deployment", () => {
  const a = extractEvent(
    article(
      "Federal Reserve agencies seek comment on proposed investment risk guidance",
    ),
  )!;
  assert.equal(a.capitalKind, "none");
  assert.equal(a.status, "unknown");
  const b = extractEvent(
    article(
      "Example REIT announces cash distribution",
      "Its investment portfolio generated USD 50 million of income.",
    ),
  );
  assert.ok(!b || (b.capitalKind === "none" && b.amount === null));
  const c = extractEvent(
    article("Example AI raises revenue guidance to USD 50 million"),
  )!;
  assert.equal(c.capitalKind, "none");
  assert.equal(c.amount, null);
});
test("prospective or procedural completion does not become a completed investment", () => {
  for (const headline of [
    "Acme expects to complete acquisition of Beta for USD 100 million",
    "Acme completes acquisition review of Beta for USD 100 million",
    "Acme has not completed acquisition of Beta for USD 100 million",
  ])
    assert.notEqual(extractEvent(article(headline))?.status, "completed");
});
test("revenue mentions are not transaction values and predecessor fund closings cannot complete a new fund", () => {
  const a = extractEvent(
    article(
      "Acme acquires Beta, a company with USD 2 billion in annual revenue",
    ),
  )!;
  assert.equal(a.verification, "review_required");
  const b = extractEvent(
    article(
      "Acme launches USD 500 million private equity fund",
      "It follows the final closing of its predecessor fund.",
    ),
  )!;
  assert.notEqual(b.status, "completed");
  assert.notEqual(b.capitalKind, "fund_close");
  const c = extractEvent(
    article(
      "Acme targets USD 100 million in annual cost savings after acquisition of Beta",
    ),
  );
  assert.ok(!c || c.amount === null || c.verification === "review_required");
});
test("normalization removes tracking but preserves meaningful query parameters and rejects unsafe links", () => {
  assert.equal(
    normalizeUrl("https://example.org/deal?id=42&utm_source=mail#read"),
    "https://example.org/deal?id=42",
  );
  assert.equal(normalizeUrl("javascript:alert(1)"), null);
  assert.equal(normalizeUrl("http://127.0.0.1/internal"), null);
});
test("RSS/Atom parsing strips HTML and preserves source times; malformed source is rejected", async () => {
  const raw =
    "<rss><channel><item><title>Example raises USD 5 million</title><link>https://example.org/a?utm_source=x</link><description><![CDATA[<p>Financing <b>announcement</b></p>]]></description><pubDate>Thu, 15 Oct 2026 10:00:00 GMT</pubDate></item></channel></rss>";
  const result = await parseFeed(
    raw,
    { id: "test", name: "Test" },
    "2026-10-16T00:00:00Z",
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].summary, "Financing announcement");
  assert.equal(result[0].publishedAt, "2026-10-15T10:00:00.000Z");
  const atom = await parseFeed(
    '<feed><entry><title>Policy</title><link href="https://example.org/b"/><updated>2026-10-15T10:00:00Z</updated></entry></feed>',
    { id: "test", name: "Test" },
    "2026-10-16T00:00:00Z",
  );
  assert.equal(atom[0].url, "https://example.org/b");
  await assert.rejects(() =>
    parseFeed(
      "<html>Access denied</html>",
      { id: "t", name: "t" },
      "2026-10-16T00:00:00Z",
    ),
  );
});
test("syndicated headlines and tracking links share stable cluster ids", async () => {
  const xml = (url: string) =>
    `<rss><channel><item><title>Atlas commits USD 5 million</title><link>${url}</link></item></channel></rss>`;
  const a = await parseFeed(
    xml("https://example.org/a"),
    { id: "a", name: "A" },
    "2026-10-16T00:00:00Z",
  );
  const b = await parseFeed(
    xml("https://other.org/a?utm_campaign=abc"),
    { id: "b", name: "B" },
    "2026-10-16T00:00:00Z",
  );
  assert.equal(a[0].clusterId, b[0].clusterId);
  assert.notEqual(a[0].id, b[0].id);
});
