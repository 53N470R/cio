import type { Env } from "../shared/types";
import { Store } from "./store";
import { databaseFor } from "./database";
import { fetchBounded, readBounded, type FetcherFn } from "./providers";
import { parseFeed } from "./intelligence";
import { historyUrl, parseHistory } from "./history";
import { ingestionSignature } from "./sweep";

// First-pass reachability only. It never creates articles/events, moves news
// last_attempt, changes validators or marks news as already ingested.
export async function checkFeeds(env: Env, fetcher: FetcherFn = fetch, at = new Date().toISOString()) {
  const store = new Store(databaseFor(env), env.ENVIRONMENT === "production");
  if (!(await store.initializeSources())) return { checked: 0, preparing: true };
  const sources = await store.claimFeedChecks(at,12);
  const results = [];
  for(let start=0;start<sources.length;start+=6) results.push(...await Promise.all(sources.slice(start,start+6).map(async source => {
    let error: string | null = null;
    let retrySeconds = source.intervalSeconds * 2;
    try {
      const r = await fetchBounded(source.history ? historyUrl(source, 1) : source.url, {
        headers: { "User-Agent": "CIOAtlas/0.1 (+https://cio.strr.tech)", Accept: source.history ? "application/json" : "application/rss+xml, application/atom+xml, application/xml" },
      }, fetcher, 1);
      if (!r.ok) {
        const retry = r.headers.get("retry-after");
        const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : retry ? (Date.parse(retry) - Date.parse(at)) / 1000 : 0;
        if (Number.isFinite(seconds)) retrySeconds = Math.min(7 * 86400, Math.max(retrySeconds, seconds));
        await r.body?.cancel();
        throw Error(`Feed HTTP ${r.status}`);
      }
      const body = await readBounded(r);
      const articles = source.history ? await parseHistory(body, source, at) : await parseFeed(body, source, at);
      if (!articles.length) throw Error("Provider response contains no usable feed items");
    } catch (e) { error = e instanceof Error ? e.message : "Feed check failed"; }
    return { source, error, retrySeconds };
  })));
  if (results.length) await store.db.batch(results.map(({source,error,retrySeconds}) => store.db.prepare(
    "UPDATE sources SET definition=json_set(definition,'$._probeAt',?,'$._probeOk',?,'$._probeError',?),next_fetch=CASE WHEN last_attempt IS NULL AND ? IS NOT NULL THEN MAX(COALESCE(next_fetch,''),?) ELSE next_fetch END WHERE id=?",
  ).bind(at, error ? 0 : 1, error, error, new Date(Date.parse(at)+retrySeconds*1000).toISOString(), source.id)));
  return { checked: sources.length };
}

// Bounded first-pass jobs run independently of serialized investment persistence.
export async function checkPendingFeeds(env: Env) {
  if (!env.SELF || !env.TURSO_AUTH_TOKEN) return;
  for (let wave=0; wave<10; wave++) {
    const checked = await Promise.all(Array.from({length:2}, async () => {
      const time=String(Date.now());
      const r=await env.SELF!.fetch(new Request("https://cio.internal/internal/check-feeds", {method:"POST", headers:{"X-CIO-Time":time,"X-CIO-Signature":await ingestionSignature(env.TURSO_AUTH_TOKEN!,time)}}));
      if (!r.ok) throw Error("Feed check batch failed");
      return await r.json() as {checked:number;preparing?:boolean};
    }));
    if (checked.every(r=>r.checked===0&&!r.preparing)) break;
  }
}
