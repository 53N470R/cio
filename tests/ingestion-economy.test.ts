import test from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../worker/store';
import {ingest} from '../worker/ingestion';
import {SOURCES} from '../worker/providers';
import {testDatabase} from './helpers/sqlite';
const at='2026-10-26T06:00:00.000Z';
async function setup(source=SOURCES[0]){const db=testDatabase();await new Store(db).initializeSources();await db.prepare("UPDATE sources SET next_fetch='2030-01-01T00:00:00Z'").run();await db.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(source.id).run();return db;}
test('routine successful checks retain real health without duplicating diagnostic log rows',async()=>{
 const db=await setup();
 await ingest({DB:db} as any,async()=>new Response(null,{status:304}),at,1);
 await db.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(SOURCES[0].id).run();
 await ingest({DB:db} as any,async()=>new Response(null,{status:304}),'2026-10-26T12:00:00.000Z',1);
 assert.equal(await db.prepare('SELECT count(*) n FROM source_fetches').first('n'),1);
 let state=(await new Store(db).sourceHealth([SOURCES[0].id]))[0];assert.ok(state.lastAttempt!>at);assert.equal(state.failures,0);
 await db.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(SOURCES[0].id).run();
 await ingest({DB:db} as any,async()=>new Response(null,{status:403}),'2026-10-26T18:00:00.000Z',1);
 assert.equal(await db.prepare('SELECT count(*) n FROM source_fetches').first('n'),2);
 await db.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(SOURCES[0].id).run();
 await ingest({DB:db} as any,async()=>new Response(null,{status:304}),'2026-10-27T12:00:00.000Z',1);
 assert.equal(await db.prepare('SELECT count(*) n FROM source_fetches').first('n'),3);
});
test('broad investment-only sources count all fetched items but persist only classified investment observations',async()=>{
 const source=SOURCES.find(s=>s.reliability==="editorial"&&!s.contextDomains?.length&&s.id.startsWith("feed-"))!;const db=await setup(source);source.investmentOnly=true;
 try{
  const response=async()=>new Response('<rss><channel><item><title>Mubadala invests USD 20 million in a factory</title><link>https://example.org/investment-only/deal</link><pubDate>Mon, 26 Oct 2026 04:00:00 GMT</pubDate></item><item><title>Local festival opens on Saturday</title><link>https://example.org/investment-only/festival</link><pubDate>Mon, 26 Oct 2026 03:00:00 GMT</pubDate></item></channel></rss>');
  const result=await ingest({DB:db} as any,response,at,1);assert.equal(result.newArticles,1);assert.equal(result.newEvents,1);
  assert.equal(await db.prepare('SELECT count(*) n FROM articles').first('n'),1);
  assert.equal((await new Store(db).sourceHealth([source.id]))[0].itemCount,2);
 }finally{delete source.investmentOnly;}
});
