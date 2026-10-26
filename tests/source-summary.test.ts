import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../worker/store";
import { sourceAvailability } from "../shared/source-availability";
import { SOURCES } from "../worker/providers";
import app from "../worker/index";
import { testDatabase } from "./helpers/sqlite";
import type { Env } from "../shared/types";

test("compact source counts preserve latest check precedence and exclude retired rows", async () => {
  const db = testDatabase(), store = new Store(db);
  await store.initializeSources();
  const old = "2026-10-26T00:00:00Z", newer = "2026-10-26T01:00:00Z";
  await db.prepare("UPDATE sources SET last_attempt=?,last_success=?,failures=1,definition=json_set(definition,'$._probeAt',?,'$._probeOk',1) WHERE id=?")
    .bind(newer,old,old,SOURCES[0].id).run();
  await db.prepare("UPDATE sources SET definition=json_set(definition,'$._probeAt',?,'$._probeOk',1) WHERE id=?")
    .bind(newer,SOURCES[1].id).run();
  await db.prepare("INSERT INTO sources(id,definition) VALUES(?,?)").bind("retired-summary",JSON.stringify({publisherId:"retired-summary"})).run();
  const expected = sourceAvailability(await store.sourceHealth());
  const summary = await store.sourceSummary();
  assert.deepEqual(summary, expected);
  assert.equal(summary.totalFeeds, SOURCES.length);
  assert.equal(summary.availableFeeds,1);
  assert.equal(summary.failedFeeds,1);
  assert.ok(JSON.stringify(summary).length < 500);
});

test("public summary and compact dashboard avoid sending the full catalogue and bound legacy responses", async () => {
  const env={ DB:testDatabase(), AUTH_MODE:"public", ENVIRONMENT:"production" } as Env;
  await new Store(env.DB!).initializeSources();
  const response=await app.fetch(new Request("https://cio.example/api/source-summary"),env,{} as ExecutionContext);
  assert.equal(response.status,200);
  const summary=await response.json() as {totalFeeds:number};
  assert.equal(summary.totalFeeds,SOURCES.length);
  const dashboard=await app.fetch(new Request("https://cio.example/api/dashboard?compactSources=1"),env,{} as ExecutionContext);
  assert.equal(dashboard.status,200);
  const data=await dashboard.json() as {sources:unknown[]; configuredSourceCount:number};
  assert.deepEqual(data.sources,[]);
  assert.equal(data.configuredSourceCount,SOURCES.length);
  assert.ok(JSON.stringify(data).length<20000);
  const legacy=await app.fetch(new Request("https://cio.example/api/dashboard"),env,{} as ExecutionContext);
  assert.equal((await legacy.json() as {sources:unknown[]}).sources.length,SOURCES.length>12000?0:SOURCES.length);
  const denied=await app.fetch(new Request("https://cio.example/api/source-summary",{method:"POST"}),env,{} as ExecutionContext);
  assert.equal(denied.status,403);
});

test('a ready catalogue summary transfers aggregate rows rather than every source state', async()=>{
 const db=testDatabase(),store=new Store(db);await store.initializeSources();
 const original=store.rows.bind(store);
 store.rows=async <T=any>(sql:string,...args:any[]):Promise<T[]>=>{
  const rows=await original<T>(sql,...args);assert.ok(rows.length<=1,'Summary transferred the whole catalogue');return rows;
 };
 const summary=await store.sourceSummary();assert.equal(summary.totalFeeds,SOURCES.length);
 assert.equal(summary.pendingPublishers,new Set(SOURCES.map(s=>s.publisherId)).size);
});
