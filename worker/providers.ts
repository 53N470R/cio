import type { SourceDefinition } from "../shared/types";
import catalogue from "./source-catalogue";

export const SOURCES: SourceDefinition[] = catalogue as SourceDefinition[];
export const SOURCE_BY_ID = new Map(SOURCES.map(source=>[source.id,source]));
export const PUBLISHER_FEED_COUNTS = new Map<string,number>();
for(const source of SOURCES)PUBLISHER_FEED_COUNTS.set(source.publisherId,(PUBLISHER_FEED_COUNTS.get(source.publisherId)??0)+1);

export type FetcherFn = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;
export async function fetchBounded(
  url: string,
  init: RequestInit = {},
  fetcher: FetcherFn = fetch,
  attempts = 2,
): Promise<Response> {
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetcher(url, {
        ...init,
        redirect: "manual",
        signal: AbortSignal.timeout(12000),
      });
      if (r.status >= 300 && r.status < 400 && r.status !== 304) {
        await r.body?.cancel();
        throw new Error(
          "Provider redirect refused; review the configured feed URL",
        );
      }
      if ([429, 503].includes(r.status) && r.headers.has("retry-after"))
        return r;
      if ([429, 500, 502, 503, 504].includes(r.status) && i < attempts - 1) {
        await r.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, 250 * (i + 1)));
        continue;
      }
      return r;
    } catch (e) {
      if (i === attempts - 1) throw e;
    }
  }
  throw new Error("Provider unavailable");
}
export async function readBounded(
  response: Response,
  maxBytes = 1_500_000,
): Promise<string> {
  if (Number(response.headers.get("content-length") ?? 0) > maxBytes) {
    await response.body?.cancel();
    throw new Error("Provider response exceeds size limit");
  }
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("Provider response exceeds size limit");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}
