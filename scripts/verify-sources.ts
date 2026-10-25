import { SOURCES, fetchBounded, readBounded } from "../worker/providers";
import { parseFeed } from "../worker/intelligence";
// Read-only verification of the exact allowlist. Never follow a publisher redirect.
const results = [];
for (const source of SOURCES) {
  const checkedAt = new Date().toISOString();
  try {
    const response = await fetchBounded(source.url, {
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml",
        "User-Agent": "CIOAtlas/0.1 source verification",
      },
    });
    const articles = response.ok
      ? await parseFeed(await readBounded(response), source, checkedAt)
      : [];
    results.push({
      id: source.id,
      url: source.url,
      discovery: source.website,
      checkedAt,
      status: response.status,
      usableItems: articles.length,
      latestPublication:
        articles
          .map((a) => a.publishedAt)
          .filter(Boolean)
          .sort()
          .at(-1) ?? null,
    });
  } catch (error) {
    results.push({
      id: source.id,
      url: source.url,
      checkedAt,
      error: error instanceof Error ? error.message : "Verification failed",
    });
  }
}
console.log(JSON.stringify(results, null, 2));
