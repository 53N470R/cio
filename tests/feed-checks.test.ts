import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../worker/store';
import { testDatabase } from './helpers/sqlite';
import { checkFeeds } from '../worker/feed-checks';
import { sourceAvailability, feedCheckState } from '../shared/source-availability';

test('parallel feed checks prove reachability without inventing articles or delaying news ingestion', async () => {
  const db=testDatabase();const store=new Store(db);await store.initializeSources();
  let active=0,peak=0;
  const result=await checkFeeds({DB:db} as any,async()=>{peak=Math.max(peak,++active);await new Promise(r=>setImmediate(r));active--;return new Response('<rss><channel><item><title>Company announces investment</title><link>https://example.org/news</link><pubDate>Mon, 26 Oct 2026 01:00:00 GMT</pubDate></item></channel></rss>')},'2026-10-26T02:00:00.000Z');
  assert.equal(result.checked,12);assert.equal(peak,6);
  const checked=(await store.sourceHealth()).filter(s=>s.probeAt);assert.ok(checked.length);
  assert.ok(checked.every(s=>s.lastAttempt===null));
  assert.equal((await store.statistics({})).eventCount,0);
  assert.ok(sourceAvailability(checked).availablePublishers>0);
});

test('newer ingestion failures supersede earlier successful checks', () => {
  const s={publisherId:'test',lastAttempt:'2026-10-26T02:10:00Z',lastSuccess:null,failures:1,probeAt:'2026-10-26T02:00:00Z',probeOk:true,probeError:null};
  assert.equal(feedCheckState(s).status,'failed');
  assert.equal(sourceAvailability([s]).availablePublishers,0);
});

test('failed first-pass checks are visible and honor rate-limit backoff without marking news imported', async () => {
  const db=testDatabase();await checkFeeds({DB:db} as any,async()=>new Response('limited',{status:429,headers:{'retry-after':'86400'}}),'2026-10-26T02:00:00.000Z');
  const checked=(await new Store(db).sourceHealth()).filter(s=>s.probeAt);
  assert.equal(checked.length,12);assert.ok(checked.every(s=>feedCheckState(s).status==='failed'&&s.lastAttempt===null));
  assert.ok(checked.every(s=>Date.parse(s.nextFetch!)>=Date.parse('2026-10-27T02:00:00.000Z')));
});

test('atomic claims do not duplicate checks, and unsigned public requests cannot launch them', async () => {
  const db=testDatabase();const store=new Store(db);await store.initializeSources();
  const [a,b]=await Promise.all([store.claimFeedChecks('2026-10-26T02:00:00.000Z'),store.claimFeedChecks('2026-10-26T02:00:00.000Z')]);
  assert.equal(new Set([...a,...b].map(s=>s.id)).size,8);
  const worker=(await import('../worker/index')).default;
  const r=await worker.fetch(new Request('https://cio.example.org/internal/check-feeds',{method:'POST'}),{DB:db,AUTH_MODE:'public',TURSO_AUTH_TOKEN:'test'} as any,{} as any);
  assert.equal(r.status,404);
});

test('redundant catalogue registration does not erase completed first-pass metadata', async () => {
  const db=testDatabase();const store=new Store(db);await store.initializeSources();
  const {SOURCES}=await import('../worker/providers');
  await db.prepare("UPDATE sources SET definition=json_set(definition,'$._probeAt','2026-10-26T02:00:00Z','$._probeOk',1) WHERE id=?").bind(SOURCES[1].id).run();
  await db.prepare("UPDATE sources SET definition=json_set(definition,'$._catalogueRevision','stale') WHERE id=?").bind(SOURCES[0].id).run();
  await store.initializeSources();
  assert.equal((await store.sourceHealth([SOURCES[1].id]))[0].probeOk,true);
});
