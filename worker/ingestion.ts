import type { Env } from "../shared/types";
import {
  SOURCES,
  fetchBounded,
  readBounded,
  type FetcherFn,
} from "./providers";
import { Store } from "./store";
import { extractEvent, parseFeed } from "./intelligence";
import { persistRecords } from "./persistence";
export async function ingest(
  env: Env,
  fetcher: FetcherFn = fetch,
  at = new Date().toISOString(),
) {
  const store = new Store(env.DB);
  const owner = crypto.randomUUID();
  const result = { newEvents: 0, newArticles: 0, failures: 0, skipped: false };
  if (!(await store.acquireLease(owner, at)))
    return { ...result, skipped: true };
  try {
    await store.initializeSources();
    await env.DB.prepare(
      "INSERT INTO ingestion_runs(id,started_at) VALUES(?,?)",
    )
      .bind(owner, at)
      .run();
    const health = await store.sourceHealth();
    const due = SOURCES.filter((s) => {
      const state = health.find((h) => h.id === s.id);
      return !state?.nextFetch || state.nextFetch <= at;
    })
      .sort((a, b) =>
        (health.find((h) => h.id === a.id)?.nextFetch ?? "").localeCompare(
          health.find((h) => h.id === b.id)?.nextFetch ?? "",
        ),
      )
      .slice(0, 2);
    let persistenceQueue: Promise<void> = Promise.resolve();
    const process = async (source: (typeof SOURCES)[number]) => {
      const start = Date.now();
      let status: number | null = null,
        count = 0,
        error: string | null = null,
        retryAfterSeconds = 0;
      const previous = await env.DB.prepare("SELECT * FROM sources WHERE id=?")
        .bind(source.id)
        .first<any>();
      try {
        const headers: Record<string, string> = {
          "User-Agent": `CIOAtlas/0.1 (+${env.FEED_CONTACT || source.website})`,
          Accept:
            "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9",
        };
        if (previous.etag) headers["If-None-Match"] = previous.etag;
        if (previous.last_modified)
          headers["If-Modified-Since"] = previous.last_modified;
        const response = await fetchBounded(source.url, { headers }, fetcher);
        status = response.status;
        const retryAfter = response.headers.get("retry-after");
        if (retryAfter) {
          const seconds = Number(retryAfter);
          retryAfterSeconds = Number.isFinite(seconds)
            ? Math.max(0, seconds)
            : Math.max(0, (Date.parse(retryAfter) - Date.parse(at)) / 1000);
          if (!Number.isFinite(retryAfterSeconds)) retryAfterSeconds = 0;
          retryAfterSeconds = Math.min(retryAfterSeconds, 7 * 86400);
        }
        if (status === 304) {
          await env.DB.prepare(
            "UPDATE sources SET last_attempt=?,last_success=?,next_fetch=?,failures=0,last_error=NULL WHERE id=?",
          )
            .bind(
              at,
              at,
              new Date(
                Date.parse(at) + source.intervalSeconds * 1000,
              ).toISOString(),
              source.id,
            )
            .run();
        } else {
          if (!response.ok) throw new Error(`Feed HTTP ${status}`);
          const articles = await parseFeed(
            await readBounded(response),
            source,
            at,
          );
          count = articles.length;
          // Parallel fetches share the lease; serialize matching + writes so two
          // publishers arriving in this cycle see the same canonical event.
          const saving = persistenceQueue.then(() =>
            persistRecords(
              env.DB,
              articles,
              articles
                .map(extractEvent)
                .filter((e): e is NonNullable<typeof e> => e !== null),
            ),
          );
          persistenceQueue = saving.then(
            () => undefined,
            () => undefined,
          );
          const saved = await saving;
          result.newArticles += saved.articles;
          result.newEvents += saved.events;
          const lastPublished =
            articles
              .map((a) => a.publishedAt)
              .filter(Boolean)
              .sort()
              .at(-1) ?? null;
          await env.DB.prepare(
            "UPDATE sources SET last_attempt=?,last_success=?,next_fetch=?,failures=0,last_error=NULL,item_count=?,etag=?,last_modified=?,last_published=COALESCE(?,last_published) WHERE id=?",
          )
            .bind(
              at,
              at,
              new Date(
                Date.parse(at) + source.intervalSeconds * 1000,
              ).toISOString(),
              count,
              response.headers.get("etag"),
              response.headers.get("last-modified"),
              lastPublished,
              source.id,
            )
            .run();
        }
      } catch (e) {
        if (env.ENVIRONMENT === "development")
          console.error("Provider diagnostic", {
            source: source.id,
            type: e instanceof Error ? e.name : "unknown",
            message: e instanceof Error ? e.message : "unknown",
          });
        error =
          e instanceof Error &&
          /^Feed HTTP|Invalid or oversized|Response is not|Provider response/.test(
            e.message,
          )
            ? e.message
            : "Feed request or processing failed";
        result.failures++;
        const backoff = Math.max(
          retryAfterSeconds,
          Math.min(
            3600,
            source.intervalSeconds * 2 ** Math.min(previous.failures + 1, 4),
          ),
        );
        await env.DB.prepare(
          "UPDATE sources SET last_attempt=?,next_fetch=?,failures=failures+1,last_error=? WHERE id=?",
        )
          .bind(
            at,
            new Date(Date.parse(at) + backoff * 1000).toISOString(),
            error,
            source.id,
          )
          .run();
      }
      await env.DB.prepare(
        "INSERT INTO source_fetches(id,source_id,fetched_at,status,item_count,error,duration_ms) VALUES(?,?,?,?,?,?,?)",
      )
        .bind(
          crypto.randomUUID(),
          source.id,
          at,
          status,
          count,
          error,
          Date.now() - start,
        )
        .run();
    };
    // Two providers at a time; each provider is independent and failure-isolated.
    for (let i = 0; i < due.length; i += 2) {
      // A database failure in one provider must not release the shared lease
      // while another provider still owns an in-flight fetch or transaction.
      const settled = await Promise.allSettled(
        due.slice(i, i + 2).map(process),
      );
      const failure = settled.find((r) => r.status === "rejected");
      if (failure?.status === "rejected") throw failure.reason;
    }
    if (result.newEvents) await store.brief(at.slice(0, 10));
    await env.DB.prepare(
      "UPDATE ingestion_runs SET completed_at=?,new_articles=?,new_events=?,failures=? WHERE id=?",
    )
      .bind(
        new Date().toISOString(),
        result.newArticles,
        result.newEvents,
        result.failures,
        owner,
      )
      .run();
    await env.DB.prepare("DELETE FROM source_fetches WHERE fetched_at<?")
      .bind(new Date(Date.parse(at) - 30 * 864e5).toISOString())
      .run();
    return result;
  } finally {
    await store.releaseLease(owner);
  }
}
