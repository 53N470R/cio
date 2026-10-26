import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyNewsBoundary, newsRefreshDue } from '../worker/news-schedule';
import { ingest } from '../worker/ingestion';
import { SOURCES } from '../worker/providers';
import { Store } from '../worker/store';
import { testDatabase } from './helpers/sqlite';

test('six-hour cycles follow 06:00, 12:00, 18:00 and midnight IST', () => {
  assert.equal(dailyNewsBoundary('2026-10-26T06:29:59.000Z'), '2026-10-26T00:30:00.000Z');
  assert.equal(dailyNewsBoundary('2026-10-26T06:30:00.000Z'), '2026-10-26T06:30:00.000Z');
  assert.equal(dailyNewsBoundary('2026-10-26T18:30:00.000Z'), '2026-10-26T18:30:00.000Z');
  assert.equal(newsRefreshDue({lastAttempt:'2026-10-26T00:31:00.000Z',nextFetch:'2026-10-26T06:31:00.000Z'},'2026-10-26T06:31:00.000Z'),true);
});

test('due selection reads bounded health, preserves backoff and excludes retired rows', async () => {
  const db=testDatabase();const store=new Store(db);await store.initializeSources();
  await db.prepare("UPDATE sources SET last_attempt='2026-10-26T00:00:00.000Z',next_fetch='2026-10-27T00:00:00.000Z'").run();
  await db.prepare("UPDATE sources SET last_attempt=NULL,next_fetch=NULL WHERE id=?").bind(SOURCES[0].id).run();
  await db.prepare("INSERT INTO sources(id,definition) VALUES('retired',?)").bind(JSON.stringify({...SOURCES[0],id:'retired'})).run();
  const calls:string[]=[];const observed=new Store({prepare(sql:string){calls.push(sql);return db.prepare(sql)},batch:db.batch.bind(db)});
  const health=await observed.dueSourceHealth('2026-10-26T06:31:00.000Z',6);
  assert.deepEqual(health.map(s=>s.id),[SOURCES[0].id]);
  assert.ok(calls.some(sql=>sql.includes('WHERE s.id IN')));
  assert.ok(!calls.some(sql=>sql.includes('FROM sources s ORDER BY')));
});

test('production ingestion fetches only the bounded due selection and uses the due index', async () => {
  const db=testDatabase();const store=new Store(db);await store.initializeSources();
  await db.prepare("UPDATE sources SET last_attempt='2026-10-26T00:00:00.000Z',next_fetch='2026-10-27T00:00:00.000Z'").run();
  await db.prepare("UPDATE sources SET last_attempt=NULL,next_fetch=NULL WHERE id=?").bind(SOURCES[0].id).run();
  const requested:string[]=[];
  const result=await ingest({DB:db,ENVIRONMENT:'production'} as any,async input=>{requested.push(String(input));return new Response(null,{status:304})},'2026-10-26T06:31:00.000Z',6);
  assert.equal(result.checked,1);assert.deepEqual(requested,[SOURCES[0].url]);
  const revision=await db.prepare("SELECT json_extract(definition,'$._catalogueRevision') AS revision FROM sources WHERE id=?").bind(SOURCES[0].id).first<{revision:string}>();
  const plan=await store.rows("EXPLAIN QUERY PLAN SELECT id FROM sources WHERE json_extract(definition,'$._catalogueRevision')=? AND COALESCE(next_fetch,'')<=? ORDER BY COALESCE(next_fetch,''),id LIMIT ?",revision!.revision,'2026-10-26T06:31:00.000Z',6);
  assert.ok(plan.some(row=>row.detail.includes('sources_due_revision')));
});
