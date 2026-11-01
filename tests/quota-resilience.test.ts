import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index";
import { persistRecords } from "../worker/persistence";
import { testDatabase } from "./helpers/sqlite";
import { Store } from "../worker/store";
import { parseFeed, extractEvent } from "../worker/intelligence";
import { SOURCES } from "../worker/providers";
import type { Env } from "../shared/types";
test("unchanged articles skip all deduplication candidate scans and writes", async () => {
  const db = testDatabase();
  await new Store(db).initializeSources();
  const articles = await parseFeed(
    "<rss><channel><item><title>Example Fund invests in infrastructure</title><link>https://example.org/deal</link><pubDate>Sun, 25 Oct 2026 12:00:00 GMT</pubDate></item></channel></rss>",
    SOURCES[0],
    "2026-10-25T13:00:00Z",
  );
  const events = articles.map(extractEvent).filter((e) => e !== null);
  await persistRecords(db, articles, events);
  let calls = 0;
  const counted = {
    prepare(sql: string) {
      calls++;
      return db.prepare(sql);
    },
    batch() {
      throw Error("unchanged data must not be written");
    },
  } as unknown as D1Database;
  assert.deepEqual(await persistRecords(counted, articles, events), {
    articles: 0,
    events: 0,
  });
  assert.equal(calls, 1);
});
test("D1 daily quota exhaustion has a clear retryable response instead of a migration error", async () => {
  const db = {
    prepare() {
      throw Error(
        "D1_ERROR: Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue.",
      );
    },
  } as unknown as D1Database;
  const r = await worker.fetch(
    new Request("https://cio.example.org/api/sources"),
    { DB: db, AUTH_MODE: "public", ENVIRONMENT: "production" } as Env,
    {} as ExecutionContext,
  );
  assert.equal(r.status, 503);
  assert.equal(((await r.json()) as any).code, "D1_DAILY_QUOTA");
  assert.ok(Number(r.headers.get("retry-after")) > 0);
});
test("public research responses share a short edge cache while private mode never uses it", async (t) => {
  const entries = new Map<string, Response>();
  let puts = 0;
  const cache = {
    async match(r: Request) {
      return entries.get(r.url)?.clone();
    },
    async put(r: Request, res: Response) {
      puts++;
      entries.set(r.url, res.clone());
    },
  };
  Object.defineProperty(globalThis, "caches", {
    value: { default: cache },
    configurable: true,
  });
  t.after(() => Reflect.deleteProperty(globalThis, "caches"));
  const db = testDatabase();
  const env = { DB: db, AUTH_MODE: "public", ENVIRONMENT: "production" } as Env;
  const request = () => new Request("https://cio.example.org/api/sources?limit=60&status=all");
  const first = await worker.fetch(request(), env, {} as ExecutionContext);
  assert.equal(first.status, 200);
  assert.equal(puts, 2);
  const broken = {
    DB: {
      prepare() {
        throw Error("database should not be queried");
      },
    },
    AUTH_MODE: "public",
    ENVIRONMENT: "production",
  } as unknown as Env;
  const second = await worker.fetch(request(), broken, {} as ExecutionContext);
  assert.equal(second.status, 200);
  assert.equal(second.headers.get("cache-control"), "no-store");
  const privateResponse = await worker.fetch(
    request(),
    { ...broken, AUTH_MODE: "access" },
    {} as ExecutionContext,
  );
  assert.equal(privateResponse.status, 401);
});
test("stored URLs can gain an event or a newly supported section without new alerts or duplicate events", async () => {
  const db = testDatabase();
  await new Store(db).initializeSources();
  const [a] = await parseFeed(
    "<rss><channel><item><title>Private Family-Office invests in software</title><link>https://example.org/previously-unclassified</link><pubDate>Sun, 25 Oct 2026 12:00:00 GMT</pubDate></item></channel></rss>",
    SOURCES[0],
    "2026-10-25T13:00:00Z",
  );
  await persistRecords(db, [a], []);
  const e = extractEvent(a)!;
  assert.equal(
    (await persistRecords(db, [a], [{ ...e, domains: ["global"] }])).events,
    1,
  );
  assert.equal((await persistRecords(db, [a], [e])).events, 0);
  const result = await new Store(db).events("", { domain: "family-offices" });
  assert.equal(result.total, 1);
  assert.ok(result.items[0].domains.includes("family-offices"));
});

test('public research falls back to marked saved data on database failure and never caches notebooks', async(t)=>{
 const entries=new Map<string,Response>();
 Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:{
  async match(r:Request){return entries.get(r.url)?.clone()},
  async put(r:Request,res:Response){entries.set(r.url,res.clone())}
 }}});t.after(()=>Reflect.deleteProperty(globalThis,'caches'));
 const env={DB:testDatabase(),AUTH_MODE:'public',ENVIRONMENT:'production'} as Env;
 const request=()=>new Request('https://cio.example.org/api/events?limit=1');
 assert.equal((await worker.fetch(request(),env,{} as ExecutionContext)).status,200);
 for(const key of entries.keys())if(!key.includes('stale-copy'))entries.delete(key);
 const broken={...env,DB:{prepare(){throw Error('database offline')}}} as unknown as Env;
 const fallback=await worker.fetch(request(),broken,{} as ExecutionContext);
 assert.equal(fallback.status,200);assert.equal(fallback.headers.get('X-CIO-Data-Stale'),'1');
 const before=entries.size;
 assert.equal((await worker.fetch(new Request('https://cio.example.org/api/notes'),env,{} as ExecutionContext)).status,401);
 assert.equal(entries.size,before);
});
