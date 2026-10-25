import type { Article, SourceDefinition } from "../shared/types";
import { normalizeUrl, plainText, stableId } from "./intelligence";

// Only catalogue endpoints advertised by the publisher are used. Never discover
// private APIs at runtime or request article bodies, authenticated posts or media.
export function historyUrl(source: SourceDefinition, page: number): string {
  const url = new URL(source.history!.endpoint);
  if (
    url.protocol !== "https:" ||
    url.origin !== new URL(source.website).origin ||
    !Number.isSafeInteger(page) ||
    page < 1
  )
    throw new Error("Invalid history endpoint");
  url.searchParams.set("_fields", "id,link,title,excerpt,date_gmt");
  url.searchParams.set("per_page", "40");
  url.searchParams.set("page", String(page));
  return url.toString();
}
export async function parseHistory(
  body: string,
  source: Pick<
    SourceDefinition,
    "id" | "name" | "website" | "history" | "excerptMaxCharacters"
  >,
  at: string,
): Promise<Article[]> {
  if (body.length > 1_500_000)
    throw new Error("Provider response exceeds size limit");
  const rows: unknown = JSON.parse(body);
  if (!Array.isArray(rows) || rows.length > 40)
    throw new Error("Provider response is not bounded public metadata");
  const output: Article[] = [];
  for (const row of rows) {
    if (
      !row ||
      typeof row !== "object" ||
      row.title?.protected ||
      row.excerpt?.protected
    )
      continue;
    const url = normalizeUrl(row.link);
    if (
      !url ||
      ![
        new URL(source.website).origin,
        ...(source.history?.linkOrigins ?? []),
      ].includes(new URL(url).origin) ||
      (source.history?.pathPrefix &&
        !new URL(url).pathname.startsWith(source.history.pathPrefix))
    )
      continue;
    if (
      typeof row.date_gmt !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(row.date_gmt)
    )
      continue;
    const date = new Date(row.date_gmt + "Z");
    if (
      !Number.isFinite(date.getTime()) ||
      date.getUTCFullYear() < 1900 ||
      date.getTime() > Date.parse(at) + 86400000
    )
      continue;
    const headline = plainText(row.title?.rendered, 350);
    if (!headline || /^(hello world!?|sample page|lorem ipsum)/i.test(headline))
      continue;
    output.push({
      id: await stableId(url),
      clusterId: await stableId(
        headline
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, " ")
          .trim(),
      ),
      sourceId: source.id,
      sourceName: source.name,
      url,
      headline,
      summary: plainText(
        row.excerpt?.rendered,
        Math.min(800, Math.max(0, source.excerptMaxCharacters ?? 0)),
      ),
      publishedAt: date.toISOString(),
      rawPublishedAt: row.date_gmt + "Z",
      fetchedAt: at,
    });
  }
  return output;
}
