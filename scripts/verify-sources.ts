import { SOURCES, fetchBounded, readBounded } from "../worker/providers";
import { parseFeed } from "../worker/intelligence";
// Read-only checks of configured endpoints. Redirects and access refusals are
// reported; this command never probes guessed URLs or bypasses provider access.
const results: unknown[] = new Array(SOURCES.length);
let next = 0;
async function verify() {
  while (next < SOURCES.length) {
    const index = next++;
    const source = SOURCES[index];
    const checkedAt = new Date().toISOString();
    try {
      const response = await fetchBounded(source.url, {
        headers: {
          Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml",
          "User-Agent": "CIOAtlas/0.1 (+https://cio.strr.tech)",
        },
      }, fetch, 1);
      const articles = response.ok
        ? await parseFeed(await readBounded(response), source, checkedAt)
        : [];
      if (!response.ok) await response.body?.cancel();
      results[index] = {
        id: source.id, url: source.url, discovery: source.discoveryUrl,
        checkedAt, status: response.status, usableItems: articles.length,
        valid: response.ok && articles.length > 0,
        latestPublication: articles.map(a => a.publishedAt).filter(Boolean).sort().at(-1) ?? null,
      };
    } catch (error) {
      results[index] = {
        id: source.id, url: source.url, checkedAt, valid: false,
        error: error instanceof Error ? error.message : "Verification failed",
      };
    }
  }
}
await Promise.all(Array.from({ length: 8 }, verify));
console.log(JSON.stringify(results, null, 2));
