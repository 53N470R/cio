import {englishNews} from "../shared/english-news";
import {queueTranslations} from "./translations";
import { newsRefreshDue } from "./news-schedule";
import { databaseFor } from "./database";
import type { Database, DatabaseStatement } from "../shared/database";
import type {
  Article,
  Env,
  SourceDefinition,
  SourceHealth,
} from "../shared/types";
import { INGESTION_POLICY } from "../shared/ingestion-policy";
import {
  SOURCES, SOURCE_BY_ID,
  fetchBounded,
  readBounded,
  type FetcherFn,
} from "./providers";
import { Store } from "./store";
import { extractEvent, parseFeed } from "./intelligence";
import { historyUrl, parseHistory } from "./history";
import { persistRecords } from "./persistence";

type FetchedSource = {
  historyPage?: number;
  historyComplete?: boolean;
  source: SourceDefinition;
  previous: SourceHealth;
  articles: Article[];
  status: number | null;
  error: string | null;
  retryAfterSeconds: number;
  started: number;
  attemptedAt: string;
  checkedAt: string;
};

export async function ingest(
  env: Env,
  fetcher: FetcherFn = fetch,
  at = new Date().toISOString(),
  sourceLimit: number = INGESTION_POLICY.sourcesPerRun,
  options: { concurrency?: number; shouldStop?: () => boolean; database?: Database; sourceIds?: string[] } = {},
) {
  if (options.sourceIds && (!options.sourceIds.length || options.sourceIds.length > 100 || options.sourceIds.some(id => !SOURCE_BY_ID.has(id)))) throw new Error("Invalid source selection");
  const concurrency = Math.max(1, Math.min(32, Math.floor(options.concurrency ?? INGESTION_POLICY.concurrency)));
  const started = Date.now();
  const clock = () =>
    new Date(Date.parse(at) + Date.now() - started).toISOString();
  const db = options.database ?? databaseFor(env);
  const store = new Store(db, env.ENVIRONMENT === "production");
  const owner = crypto.randomUUID();
  const result = {
    newEvents: 0,
    newArticles: 0,
    failures: 0,
    skipped: false,
    checked: 0,
  };
  if (!(await store.acquireLease(owner, at)))
    return { ...result, skipped: true };
  let lastRenewedAt = Date.parse(at);
  const renew = async () => {
    const current = clock();
    if (Date.parse(current)-lastRenewedAt < 30_000) return;
    if (!(await store.renewLease(owner, current)))
      throw new Error("Ingestion lease expired before persistence");
    lastRenewedAt = Date.parse(current);
  };
  try {
    if (!(await store.initializeSources())) return { ...result, skipped: true, preparing: true };
    await db
      .prepare("INSERT INTO ingestion_runs(id,started_at) VALUES(?,?)")
      .bind(owner, at)
      .run();
    const selectedHealth = options.sourceIds
      ? await store.sourceHealth([...new Set(options.sourceIds)])
      : await store.dueSourceHealth(at, sourceLimit);
    const health = new Map(selectedHealth.map((s) => [s.id, s]));
    const due = selectedHealth.map(state=>SOURCE_BY_ID.get(state.id)!).filter(
      (s) => s && (env.ENVIRONMENT !== "production" || newsRefreshDue(health.get(s.id), at)),
    )
      .sort((a, b) =>
        (health.get(a.id)?.nextFetch ?? "").localeCompare(
          health.get(b.id)?.nextFetch ?? "",
        ),
      )
      .slice(0, sourceLimit);
    result.checked = 0;

    const fetchSource = async (
      source: SourceDefinition,
    ): Promise<FetchedSource> => {
      const previous = health.get(source.id);
      if (!previous)
        throw new Error("Source state missing after initialization");
      const fetched: FetchedSource = {
        source,
        previous,
        articles: [],
        status: null,
        error: null,
        retryAfterSeconds: 0,
        started: Date.now(),
        attemptedAt: clock(),
        checkedAt: clock(),
      };
      try {
        const headers: Record<string, string> = {
          "User-Agent": `CIOAtlas/0.1 (+${env.FEED_CONTACT || source.website})`,
          Accept:
            "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9",
        };
        const page = source.history
          ? previous.historyComplete ||
            (previous.historyPage &&
              previous.lastSuccess === previous.historyLastSuccess)
            ? 1
            : (previous.historyPage ?? 0) + 1
          : undefined;
        if (source.history) headers.Accept = "application/json";
        if (!source.history && previous.etag)
          headers["If-None-Match"] = previous.etag;
        if (!source.history && previous.lastModified)
          headers["If-Modified-Since"] = previous.lastModified;
        const response = await fetchBounded(
          source.history ? historyUrl(source, page!) : source.url,
          { headers },
          fetcher,
        );
        fetched.status = response.status;
        const retryAfter = response.headers.get("retry-after");
        if (retryAfter) {
          const seconds = Number(retryAfter);
          const delay = Number.isFinite(seconds)
            ? Math.max(0, seconds)
            : Math.max(
                0,
                (Date.parse(retryAfter) - Date.parse(clock())) / 1000,
              );
          fetched.retryAfterSeconds = Number.isFinite(delay)
            ? Math.min(delay, 7 * 86400)
            : 0;
        }
        if (response.status !== 304) {
          if (!response.ok) {
            await response.body?.cancel();
            throw new Error(`Feed HTTP ${response.status}`);
          }
          const body = await readBounded(response);
          fetched.articles = source.history
            ? await parseHistory(body, source, clock())
            : await parseFeed(body, source, clock());
          if (!source.history && !fetched.articles.length)
            throw new Error("Provider response contains no usable feed items");
          if (source.history) {
            const pages = Number(response.headers.get("X-WP-TotalPages"));
            if (!Number.isSafeInteger(pages) || pages < 1 || pages > 10000)
              throw new Error(
                "Provider response lacks valid archive pagination",
              );
            fetched.historyPage = page;
            fetched.historyComplete = page! >= pages;
          }
          // Preserve conditional metadata only after a successful parse/write.
          fetched.previous = {
            ...previous,
            etag: response.headers.get("etag"),
            lastModified: response.headers.get("last-modified"),
          };
        }
      } catch (error) {
        if (env.ENVIRONMENT === "development")
          console.error("Provider diagnostic", {
            source: source.id,
            type: error instanceof Error ? error.name : "unknown",
            message: error instanceof Error ? error.message : "unknown",
          });
        fetched.error =
          error instanceof Error &&
          /^Feed HTTP|Invalid or oversized|Response is not|Provider response/.test(
            error.message,
          )
            ? error.message
            : "Feed request or processing failed";
      }
      fetched.checkedAt = clock();
      return fetched;
    };

    for (let i = 0; i < due.length; i += concurrency) {
      if (options.shouldStop?.()) break;
      // Fetches have no database side effects. Settle every sibling before
      // persistence or releasing the shared cross-source deduplication lease.
      const settled = await Promise.allSettled(
        due.slice(i, i + concurrency).map(fetchSource),
      );
      const rejected = settled.find((r) => r.status === "rejected");
      if (rejected?.status === "rejected") throw rejected.reason;
      const wave = settled.map(
        (r) => (r as PromiseFulfilledResult<FetchedSource>).value,
      );
      result.checked += wave.length;
      const observed = wave.flatMap((s) => s.articles);
      const extracted = new Map(observed.map(article => [article, extractEvent(article)]));
      const policies = new Map(wave.map(fetched => [fetched.source.id, fetched.source.investmentOnly]));
      const articles = observed.filter(article => englishNews(article) && (!policies.get(article.sourceId) || extracted.get(article)));
      // Serialize bounded chunks across sources and waves. Existing matching sees
      // earlier chunks, so faster fetching cannot create duplicate deal alerts.
      for (
        let j = 0;
        j < articles.length;
        j += INGESTION_POLICY.recordsPerBatch
      ) {
        await renew();
        const chunk = articles.slice(j, j + INGESTION_POLICY.recordsPerBatch);
        const saved = await persistRecords(
          db,
          chunk,
          chunk
            .map(article => extracted.get(article) ?? null)
            .filter((e): e is NonNullable<typeof e> => e !== null),
        );
        if (env.TRANSLATION_ENABLED === "true") {
          try { await queueTranslations(db, chunk, at); } catch { console.warn("News translation queue deferred"); }
        }
        result.newArticles += saved.articles;
        result.newEvents += saved.events;
      }
      await renew();
      const writes: DatabaseStatement[] = [];
      for (const fetched of wave) {
        const { source, previous, status, error } = fetched;
        if (error) {
          result.failures++;
          const backoff = Math.max(
            fetched.retryAfterSeconds,
            Math.min(
              7 * 86400,
              source.intervalSeconds * 2 ** Math.min(previous.failures + 1, 4),
            ),
          );
          writes.push(
            db
              .prepare(
                "UPDATE sources SET last_attempt=?,next_fetch=?,failures=failures+1,last_error=? WHERE id=?",
              )
              .bind(
                fetched.attemptedAt,
                new Date(
                  Date.parse(fetched.checkedAt) + backoff * 1000,
                ).toISOString(),
                error,
                source.id,
              ),
          );
        } else if (status === 304) {
          writes.push(
            db
              .prepare(
                "UPDATE sources SET last_attempt=?,last_success=?,next_fetch=?,failures=0,last_error=NULL WHERE id=?",
              )
              .bind(
                fetched.attemptedAt,
                fetched.checkedAt,
                new Date(
                  Date.parse(fetched.checkedAt) + source.intervalSeconds * 1000,
                ).toISOString(),
                source.id,
              ),
          );
        } else {
          const lastPublished =
            fetched.articles
              .map((a) => a.publishedAt)
              .filter(Boolean)
              .sort()
              .at(-1) ?? null;
          writes.push(
            db
              .prepare(
                "UPDATE sources SET last_attempt=?,last_success=?,next_fetch=?,failures=0,last_error=NULL,item_count=?,etag=?,last_modified=?,last_published=MAX(COALESCE(?,last_published),COALESCE(last_published,?)) WHERE id=?",
              )
              .bind(
                fetched.attemptedAt,
                fetched.checkedAt,
                new Date(
                  Date.parse(fetched.checkedAt) + source.intervalSeconds * 1000,
                ).toISOString(),
                fetched.articles.length,
                previous.etag,
                previous.lastModified,
                lastPublished,
                lastPublished,
                source.id,
              ),
          );
        }
        if (!error && fetched.historyPage && !previous.historyComplete) {
          for (const suffix of [
            String(fetched.historyPage),
            ...(fetched.historyComplete ? ["complete"] : []),
          ]) {
            writes.push(
              db
                .prepare(
                  "INSERT OR IGNORE INTO ingestion_runs(id,started_at,completed_at,new_articles) VALUES(?,?,?,?)",
                )
                .bind(
                  `history:${source.id}:${suffix}`,
                  fetched.attemptedAt,
                  fetched.checkedAt,
                  fetched.articles.length,
                ),
            );
          }
        }
        if (error || previous.failures > 0 || !previous.lastAttempt) writes.push(
          db
            .prepare(
              "INSERT INTO source_fetches(id,source_id,fetched_at,status,item_count,error,duration_ms) VALUES(?,?,?,?,?,?,?)",
            )
            .bind(
              crypto.randomUUID(),
              source.id,
              fetched.attemptedAt,
              status,
              fetched.articles.length,
              error,
              Date.now() - fetched.started,
            ),
        );
      }
      // One API call per wave, with health and its fetch log committed together.
      await db.batch(writes);
    }
    if (result.newEvents) await store.brief(at.slice(0, 10));
    // Final bookkeeping shares one transaction/API call so even a cold
    // catalogue initialization stays within the free invocation budget.
    await db.batch([
      db
        .prepare(
          "UPDATE ingestion_runs SET completed_at=?,new_articles=?,new_events=?,failures=? WHERE id=?",
        )
        .bind(
          new Date().toISOString(),
          result.newArticles,
          result.newEvents,
          result.failures,
          owner,
        ),
      db
        .prepare("DELETE FROM source_fetches WHERE id IN (SELECT id FROM source_fetches WHERE fetched_at<? LIMIT 500)")
        .bind(new Date(Date.parse(at) - 30 * 864e5).toISOString()),
    ]);
    return result;
  } finally {
    await store.releaseLease(owner);
  }
}
