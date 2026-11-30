import {discoverNews} from "./related-news";
import {triggerDailyNews} from "./news-trigger";
import {ensureTranslationSchema, withTranslations, drainTranslationQueue} from "./translations";
import { allowRequest, validResearchQuery } from "./request-guard";
import noteAccounts from "./note-accounts.json";
import { createPrivateWorkspace } from "./private-workspace";
import catalogueManifest from "./catalogue-manifest.json";
import requestedSourceIds from "../shared/requested-source-ids.json";
import { SOURCES } from "./providers";
import { checkFeeds, checkPendingFeeds } from "./feed-checks";
import { INGESTION_POLICY } from "../shared/ingestion-policy";
import { DAILY_REFRESH_CRON } from "./news-schedule";
import { sweepSources, validIngestionSignature } from "./sweep";
import { databaseFor } from "./database";
import type { Env } from "../shared/types";
import { Hono } from "hono";
import { z } from "zod";
import { authenticate } from "./auth";
import { Store } from "./store";
import { ingest } from "./ingestion";
import { marketSeries, refreshCurrencies } from "./market";
import type { Filters } from "../shared/types";
const app = new Hono<{
  Bindings: Env;
  Variables: { userId: string; store: Store };
}>();
const filterSchema = z.object({
  datedOnly: z.enum(["true", "false"]).optional(),
  domain: z.string().max(60).optional(),
  q: z.string().max(200).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  status: z.enum(["announced", "completed", "unknown"]).optional(),
  verification: z
    .enum(["verified", "source_supported", "review_required"])
    .optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  bookmarked: z.enum(["true", "false"]).optional(),
  watched: z.enum(["true", "false"]).optional(),
  unread: z.enum(["true", "false"]).optional(),
});
const filters = (query: Record<string, string>): Filters => {
  const r = filterSchema.parse(query);
  if (r.from && r.to && r.from > r.to) throw new Error("INVALID_RANGE");
  return {
    ...r,
    datedOnly: r.datedOnly === "true",
    bookmarked: r.bookmarked === "true",
    watched: r.watched === "true",
    unread: r.unread === "true",
  };
};
async function body<T extends z.ZodType>(
  req: Request,
  schema: T,
): Promise<z.output<T>> {
  if (!req.headers.get("content-type")?.includes("application/json"))
    throw new Error("INVALID_BODY");
  const reader = req.body?.getReader();
  let size = 0,
    text = "";
  const decoder = new TextDecoder();
  if (!reader) throw new Error("INVALID_BODY");
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) {
      await reader.cancel();
      throw new Error("INVALID_BODY");
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    throw new Error("INVALID_BODY");
  }
}
app.post("/internal/ingest", async (c) => {
  if (c.env.INGESTION_RUNNER === "github") return c.json({ error: "Not found" }, 404);
  const secret = c.env.TURSO_AUTH_TOKEN;
  if (
    !secret ||
    !(await validIngestionSignature(
      secret,
      c.req.header("X-CIO-Time") ?? "",
      c.req.header("X-CIO-Signature") ?? "",
    ))
  )
    return c.json({ error: "Not found" }, 404);
  return c.json(
    await ingest(
      c.env,
      fetch,
      new Date().toISOString(),
      INGESTION_POLICY.scheduledSourcesPerRun,
    ),
  );
});
app.post("/internal/check-feeds", async (c) => {
  if (c.env.INGESTION_RUNNER === "github") return c.json({ error: "Not found" }, 404);
  const secret = c.env.TURSO_AUTH_TOKEN;
  if (
    !secret ||
    !(await validIngestionSignature(
      secret,
      c.req.header("X-CIO-Time") ?? "",
      c.req.header("X-CIO-Signature") ?? "",
    ))
  )
    return c.json({ error: "Not found" }, 404);
  return c.json(await checkFeeds(c.env));
});
app.use("*", async (c, next) => {
  await next();
  c.res = new Response(c.res.body, c.res);
  const response = c.res;
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  response.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; worker-src 'self'",
  );
  response.headers.set("Cache-Control", "no-store");
  if (new URL(c.req.url).protocol === "https:")
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
});
// Reject bursts and cache-busting input before any SQL work.
app.use("/api/*", async (c, next) => {
  if (
    !(await allowRequest(
      c.env.API_RATE_LIMITER,
      `api:${c.req.header("CF-Connecting-IP") ?? "unknown"}`,
    ))
  ) {
    c.header("Retry-After", "60");
    return c.json(
      { error: "Too many requests. Please retry in a minute." },
      429,
    );
  }
  if (c.env.AUTH_MODE === "public" && !validResearchQuery(new URL(c.req.url)))
    return c.json({ error: "Unknown or duplicate query parameters." }, 400);
  await next();
});
// Account cookies protect only private notebooks; public research remains unchanged.
app.route("/", createPrivateWorkspace(noteAccounts));
app.use("*", async (c, next) => {
  // Public, non-sensitive install assets. The application shell and data always require auth.
  if (
    [
      "/manifest.webmanifest",
      "/icon.svg",
      "/icon-192.png",
      "/icon-512.png",
      "/sw.js",
      "/offline.html",
    ].includes(c.req.path)
  ) {
    const r = await c.env.ASSETS.fetch(c.req.raw);
    return r;
  }
  if (c.env.AUTH_MODE === "basic" && new URL(c.req.url).protocol !== "https:") {
    const secure = new URL(c.req.url);
    secure.protocol = "https:";
    return c.redirect(secure.toString(), 308);
  }
  const publicView = c.env.AUTH_MODE === "public";
  if (publicView) {
    if (!["GET", "HEAD"].includes(c.req.method))
      return c.json({ error: "This public workspace is read-only." }, 403);
    if (c.req.path === "/api/preferences")
      return c.json({
        theme: "dark",
        mode: "executive",
        timezone: "Asia/Kolkata",
      });
    if (c.req.path === "/api/watchlists") return c.json([]);
    if (c.req.path === "/api/notifications/counts") return c.json({});
    if (c.req.path === "/api/notifications")
      return c.json({ items: [], total: 0, page: 1, limit: 30 });
    if (
      c.req.path.startsWith("/api/") &&
      !/^\/api\/(?:dashboard|events(?:\/[^/]+(?:\/related)?)?|statistics|sources|source-summary|market|brief|translations)$/.test(
        c.req.path,
      )
    )
      return c.json({ error: "This endpoint is private." }, 403);
  }
  const user = publicView ? "" : ((await authenticate(c.req.raw, c.env)) ?? "");
  if (!user && !publicView) {
    if (c.env.AUTH_MODE === "basic")
      c.header("WWW-Authenticate", 'Basic realm="CIO Atlas", charset="UTF-8"');
    return c.json(
      {
        error:
          c.env.AUTH_MODE === "basic"
            ? "Private workspace. Sign in with your configured workspace credentials."
            : "Private workspace. Sign in through the configured Cloudflare Access application.",
      },
      401,
    );
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("Origin");
    if (
      origin &&
      origin !== new URL(c.req.url).origin &&
      !(
        c.env.ENVIRONMENT === "development" &&
        /^http:\/\/(127\.0\.0\.1|localhost):5173$/.test(origin)
      )
    )
      return c.json({ error: "Cross-origin write rejected." }, 403);
    if (c.req.header("Sec-Fetch-Site") === "cross-site")
      return c.json({ error: "Cross-site write rejected." }, 403);
  }
  c.set("userId", user);
  const db = databaseFor(c.env);
  const store = new Store(db, c.env.ENVIRONMENT === "production");
  c.set("store", store);
  if (c.req.path.startsWith("/api/")) {
    if (!publicView) await store.ensureUser(user);
    if (c.req.method !== "GET") {
      const window = Math.floor(Date.now() / 60000);
      const key = `write:${user}`;
      const row = await db
        .prepare(
          "INSERT INTO rate_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window RETURNING count",
        )
        .bind(key, window)
        .first<number>("count");
      if ((row ?? 0) > 60)
        return c.json(
          { error: "Too many changes. Try again in a minute." },
          429,
        );
    }
  }
  await next();
});
// Only the anonymous, read-only research surface may share edge responses.
// Keep browser caching disabled; this short internal cache reduces D1 reads.
app.use("/api/*", async (c, next) => {
  const cache =
    typeof caches !== "undefined"
      ? (caches as CacheStorage & { default: Cache }).default
      : undefined;
  if (
    !cache ||
    c.env.AUTH_MODE !== "public" ||
    c.req.method !== "GET" ||
    !/^\/api\/(?:dashboard|events(?:\/[^/]+(?:\/related)?)?|statistics|sources|source-summary|market|brief|translations)$/.test(
      c.req.path,
    )
  )
    return next();
  const url = new URL(c.req.url);
  url.searchParams.sort();
  url.searchParams.set(
    "_cio_edge_cache",
    `public-research-v5-private-markets-${c.env.DATABASE_PROVIDER ?? "d1"}-${catalogueManifest.revision}`,
  );
  const key = new Request(url.toString());
  const staleUrl = new URL(url);
  staleUrl.searchParams.set("_cio_edge_cache", url.searchParams.get("_cio_edge_cache") + "-stale-copy");
  const staleKey = new Request(staleUrl);
  try {
    const hit = await cache.match(key);
    if (hit) return new Response(hit.body, hit);
  } catch {
    /* Cache availability must not prevent database access. */
  }
  await next();
  if (c.res.status === 200) {
    const copy = new Response(c.res.clone().body, c.res);
    copy.headers.set("Cache-Control", c.req.path === "/api/translations" ? "public, max-age=60" : "public, max-age=300");
    copy.headers.delete("Set-Cookie");
    try {
      await cache.put(key, copy.clone());
      copy.headers.set("Cache-Control", "public, max-age=86400");
      await cache.put(staleKey, copy);
    } catch {
      /* Optional edge cache. */
    }
  } else if (c.res.status >= 500) {
    try {
      const saved = await cache.match(staleKey);
      if (saved) {
        const response = new Response(saved.body, saved);
        response.headers.set("X-CIO-Data-Stale", "1");
        c.res = response;
        return;
      }
    } catch { /* Preserve the original failure when no saved copy exists. */ }
  }
});
async function translated<T extends {headline:string;summary?:string}>(c:any,items:T[]):Promise<T[]> {
  if(c.env.TRANSLATION_ENABLED!=="true")return items;
  try{const db=c.get("store").db;await ensureTranslationSchema(db);return await withTranslations(db,items,true);}catch{return items;}
}
app.get('/api/translations', async c => {
  const ids = [...new Set((c.req.query('ids') ?? '').split(','))];
  if (!ids.length || ids.length > 100 || ids.some(id => !/^[a-f0-9]{64}$/.test(id))) return c.json({error:'Invalid translation identifiers'},400);
  const rows = await c.get('store').db.prepare(`SELECT id,state,record FROM news_translations WHERE id IN (${ids.map(()=>'?').join(',')})`).bind(...ids).all<{id:string;state:string;record:string|null}>();
  return c.json(Object.fromEntries(rows.results.map(row => [row.id, row.state==='ready' && row.record ? JSON.parse(row.record) : {state:'pending',key:row.id}])));
});
app.get("/api/dashboard", async (c) => {
  const store = c.get("store"),
    user = c.get("userId"),
    f = filters(c.req.query());
  const [stats, list, counts, sources, times, capital] = await Promise.all([
    store.statistics(f, user),
    store.events(user, { ...f, limit: 12 }),
    store.unreadCounts(user),
    c.req.query("compactSources") === "1" || SOURCES.length > 12000
      ? Promise.resolve([])
      : store.sourceHealth(),
    store.db
      .prepare(
        "SELECT MAX(completed_at) lastUpdate,MIN(started_at) coverageStart FROM ingestion_runs",
      )
      .first<any>(),
    !f.domain && !f.bookmarked
      ? store.events(user, { ...f, domain: "capital-flows", limit: 8 })
      : Promise.resolve({ items: [] }),
  ]);
  return c.json({
    stats,
    events: await translated(c,[
      ...capital.items,
      ...list.items.filter((e) => !capital.items.some((c) => c.id === e.id)),
    ].slice(0, 12)),
    counts,
    sources,
    configuredSourceCount: SOURCES.length,
    lastUpdate: times?.lastUpdate ?? null,
    coverageStart: times?.coverageStart ?? null,
  });
});
app.get("/api/events", async (c) => {
  const page=await c.get("store").events(c.get("userId"),filters(c.req.query()));
  return c.json({...page,items:await translated(c,page.items)});
});
app.get("/api/events/:id/related", async c => {
  const id=c.req.param('id');
  if(id.length>200)return c.json({error:'Invalid event ID'},400);
  const cache=typeof caches!=='undefined'?(caches as CacheStorage & {default:Cache}).default:undefined;
  const key=new Request(new URL('/_cio/related-snapshot-v1',c.req.url));
  const result=await discoverNews(c.get('store').db,id,cache,key);
  return result?c.json(result):c.json({error:'Event not found'},404);
});
app.get("/api/events/:id", async (c) => {
  const detail = await c
    .get("store")
    .detail(c.get("userId"), c.req.param("id"));
  if(!detail)return c.json({error:"Event not found"},404);
  const [event]=await translated(c,[detail.event]);
  return c.json({...detail,event,sources:await translated(c,detail.sources),related:await translated(c,detail.related)});
});
app.post("/api/events/:id/review", async (c) => {
  const b = await body(
    c.req.raw,
    z.object({ confirmEvidence: z.literal(true) }),
  );
  return (await c.get("store").review(c.req.param("id")))
    ? c.json({ ok: b.confirmEvidence })
    : c.json({ error: "Event not found" }, 404);
});
app.get("/api/statistics", async (c) =>
  c.json(
    await c.get("store").statistics(filters(c.req.query()), c.get("userId")),
  ),
);
app.get("/api/notifications/counts", async (c) =>
  c.json(await c.get("store").unreadCounts(c.get("userId"))),
);
app.get("/api/notifications", async (c) => {
  const store = c.get("store"),
    user = c.get("userId"),
    f = filters(c.req.query());
  const condition = f.unread ? " AND n.read_at IS NULL" : "";
  const items = await store.rows(
    `SELECT MIN(n.id) id,e.id eventId,group_concat(DISTINCT n.domain) domain,MIN(n.created_at) createdAt,CASE WHEN SUM(n.read_at IS NULL)>0 THEN NULL ELSE MAX(n.read_at) END readAt,e.headline,json_extract(e.record,'$.sourceName') sourceName,e.importance,EXISTS(SELECT 1 FROM watchlists w WHERE w.user_id=? AND instr(lower(e.headline||' '||e.summary),lower(w.term))>0) watched FROM notifications n JOIN events e ON e.id=n.event_id WHERE n.user_id=?${condition} GROUP BY e.id ORDER BY createdAt DESC LIMIT ? OFFSET ?`,
    user,
    user,
    f.limit,
    (f.page! - 1) * f.limit!,
  );
  const total = await store.db
    .prepare(
      `SELECT COUNT(DISTINCT n.event_id) total FROM notifications n WHERE n.user_id=?${condition}`,
    )
    .bind(user)
    .first<number>("total");
  return c.json({ items: await translated(c,items as any[]), total, page: f.page, limit: f.limit });
});
app.post("/api/notifications/read", async (c) => {
  const b = await body(
    c.req.raw,
    z
      .object({
        eventId: z.string().min(1).max(100).optional(),
        all: z.boolean().optional(),
      })
      .refine((x) => x.all || x.eventId),
  );
  await c.get("store").markRead(c.get("userId"), b.all ? undefined : b.eventId);
  return c.json({ ok: true });
});
app.get("/api/watchlists", async (c) =>
  c.json(await c.get("store").watches(c.get("userId"))),
);
app.post("/api/watchlists", async (c) => {
  const b = await body(
    c.req.raw,
    z.object({
      term: z.string().trim().min(2).max(80),
      kind: z.enum([
        "investor",
        "sector",
        "company",
        "commodity",
        "country",
        "theme",
      ]),
    }),
  );
  await c.get("store").addWatch(c.get("userId"), b.term, b.kind);
  return c.json({ ok: true });
});
app.delete("/api/watchlists/:id", async (c) => {
  await c.get("store").removeWatch(c.get("userId"), c.req.param("id"));
  return c.json({ ok: true });
});
app.put("/api/bookmarks/:id", async (c) => {
  const b = await body(c.req.raw, z.object({ enabled: z.boolean() }));
  if (!(await c.get("store").detail(c.get("userId"), c.req.param("id"))))
    return c.json({ error: "Event not found" }, 404);
  await c.get("store").bookmark(c.get("userId"), c.req.param("id"), b.enabled);
  return c.json({ ok: true });
});
app.get("/api/preferences", async (c) =>
  c.json(await c.get("store").preferences(c.get("userId"))),
);
app.put("/api/preferences", async (c) => {
  const b = await body(
    c.req.raw,
    z.object({
      theme: z.enum(["dark", "light"]),
      mode: z.enum(["executive", "terminal"]),
      timezone: z.string().max(80).optional(),
    }),
  );
  if (b.timezone)
    try {
      new Intl.DateTimeFormat("en", { timeZone: b.timezone }).format();
    } catch {
      return c.json({ error: "Invalid timezone" }, 400);
    }
  await c.get("store").savePreferences(c.get("userId"), b);
  return c.json({ ok: true });
});
app.get("/api/brief", async (c) => {
  const date = c.req.query("date") ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)))
    return c.json({ error: "Invalid date" }, 400);
  const brief=await c.get("store").brief(date);
  return c.json({...brief,sections:await Promise.all(brief.sections.map(async section=>({...section,events:await translated(c,section.events)})))});
});
app.get("/api/source-summary", async (c) => {
  await c.get("store").initializeSources();
  return c.json({
    ...(await c.get("store").sourceSummary()),
    revision: catalogueManifest.revision,
  });
});
app.get("/api/sources", async (c) => {
  const store = c.get("store");
  const ready = await store.initializeSources();
  if (c.req.query("requested") === "1") {
    const items = [];
    for (
      let start = 0;
      start < Math.min(requestedSourceIds.length, 1500);
      start += 100
    )
      items.push(
        ...(await store.sourceHealth(
          requestedSourceIds.slice(start, start + 100),
        )),
      );
    return c.json(items);
  }
  if (c.req.query("ids")) {
    const ids = c.req.query("ids")!.split(",");
    if (
      !ids.length ||
      ids.length > 100 ||
      ids.some((id) => !/^[a-z0-9-]{1,100}$/.test(id))
    )
      return c.json({ error: "Supply at most 100 valid source IDs." }, 400);
    return c.json(await store.sourceHealth(ids));
  }
  const limitText = c.req.query("limit");
  if (!limitText) {
    if (SOURCES.length > 12000)
      return c.json(
        { error: "Use /api/sources?limit=60 for this large catalogue." },
        400,
      );
    return c.json(await store.sourceHealth());
  }
  const limit = Number(limitText),
    status = c.req.query("status") ?? "all";
  if (
    !/^\d+$/.test(limitText) ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !["all", "available", "failed", "pending"].includes(status)
  )
    return c.json(
      { error: "Source pages require limit 1–100 and a valid status." },
      400,
    );
  let after = "";
  const cursor = c.req.query("cursor");
  if (cursor) {
    try {
      if (cursor.length > 2000) throw Error();
      const data = JSON.parse(atob(cursor));
      if (
        typeof data.id !== "string" ||
        !/^[a-z0-9-]{1,100}$/.test(data.id) ||
        data.status !== status
      )
        throw Error();
      if (data.revision !== catalogueManifest.revision)
        return c.json(
          { error: "Source catalogue changed. Reload the first page." },
          409,
        );
      after = data.id;
    } catch {
      return c.json({ error: "Invalid source-page cursor." }, 400);
    }
  }
  const page = await store.sourcePage({ limit, after, status });
  return c.json({
    items: ready ? page.items : [],
    revision: page.revision,
    total: page.total,
    nextCursor:
      ready && page.after
        ? btoa(
            JSON.stringify({ id: page.after, revision: page.revision, status }),
          )
        : null,
    initializing: !ready,
  });
});

app.get("/api/health", async (c) => {
  const s = c.get("store");
  return c.json({
    environment: c.env.ENVIRONMENT,
    authentication:
      c.env.ENVIRONMENT === "development"
        ? "Local development only"
        : c.env.AUTH_MODE === "basic"
          ? "HTTPS username/password"
          : "Signed Cloudflare Access JWT",
    pollSeconds: 60,
    providerIntervalSeconds: 300,
    sources:
      c.req.query("compact") === "1" || SOURCES.length > 12000
        ? []
        : await s.sourceHealth(),
    runs: await s.rows(
      "SELECT * FROM ingestion_runs ORDER BY started_at DESC LIMIT 20",
    ),
    fetches: await s.rows(
      "SELECT * FROM source_fetches ORDER BY fetched_at DESC LIMIT 30",
    ),
  });
});
app.get("/api/market", async (c) => {
  const currency = z
    .enum(["USD", "INR", "WTI"])
    .parse(c.req.query("currency") ?? "USD");
  const from =
      c.req.query("from") ??
      new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10),
    to = c.req.query("to") ?? new Date().toISOString().slice(0, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
    from > to
  )
    return c.json({ error: "Invalid market date range" }, 400);
  return c.json(await marketSeries(c.get("store"), currency, from, to));
});
app.post("/api/ingest", async (c) => c.json(await ingest(c.env)));
app.all("/api/*", (c) => c.json({ error: "API route not found" }, 404));
app.get("*", (c) => c.env.ASSETS.fetch(c.req.raw));
app.onError((err, c) => {
  if (
    err instanceof z.ZodError ||
    ["INVALID_BODY", "INVALID_RANGE"].includes(err.message)
  )
    return c.json(
      { error: "Invalid input. Check the submitted fields and date range." },
      400,
    );
  const quotaError = [
    err.message,
    err.cause instanceof Error ? err.cause.message : "",
  ].join(" ");
  if (
    /D1.*(?:free tier daily|daily row (?:read|write) limit)/i.test(quotaError)
  ) {
    const reset = new Date();
    reset.setUTCHours(24, 0, 0, 0);
    c.header(
      "Retry-After",
      String(Math.max(1, Math.ceil((reset.getTime() - Date.now()) / 1000))),
    );
    return c.json(
      {
        code: "D1_DAILY_QUOTA",
        error:
          "Cloudflare's free daily database allowance is exhausted. Research updates resume after 00:00 UTC (05:30 IST). Existing records have not been deleted.",
        retryAt: reset.toISOString(),
      },
      503,
    );
  }
  console.error("Atlas request failed", { path: c.req.path, type: err.name });
  return c.json(
    { error: "Request failed. Check database migrations and system health." },
    500,
  );
});
export default {
  fetch: app.fetch,
  scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    if(env.TRANSLATION_ENABLED==="true"&&env.AI)ctx.waitUntil((async()=>{const db=databaseFor(env);await ensureTranslationSchema(db);await drainTranslationQueue(db,env);})().catch(()=>{console.error("Translation queue deferred");}));
    if (env.INGESTION_RUNNER === "github") {
      if (controller.cron === "* * * * *") ctx.waitUntil(triggerDailyNews(env, controller.scheduledTime));
      return;
    }
    ctx.waitUntil(
      controller.cron === DAILY_REFRESH_CRON
        ? refreshCurrencies(new Store(databaseFor(env))).then(() => undefined)
        : Promise.all([checkPendingFeeds(env), sweepSources(env)]).then(
            () => undefined,
          ),
    );
  },
};
