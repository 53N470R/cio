import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index';
import { ingest } from '../worker/ingestion';
import { SOURCES } from '../worker/providers';
import { Store } from '../worker/store';
import { testDatabase } from './helpers/sqlite';
import type { Env } from '../shared/types';
test('external mode dispatches the GitHub scheduler and disables signed batch routes without database access', async()=>{
 let dbCalls=0,waits=0;
 const env={INGESTION_RUNNER:'github',DB:{prepare(){dbCalls++;throw Error('not expected')}}} as unknown as Env;
 worker.scheduled({cron:'* * * * *'} as ScheduledController,env,{waitUntil(){waits++}} as unknown as ExecutionContext);
 assert.equal(waits,1);assert.equal(dbCalls,0);
 const response=await worker.fetch(new Request('https://cio.internal/internal/ingest',{method:'POST'}),env,{} as ExecutionContext);
 assert.equal(response.status,404);assert.equal(dbCalls,0);
});
test('external ingestion bounds concurrent fetches and stops before a deadline without marking unprocessed feeds',async()=>{
 const db=testDatabase();await new Store(db).initializeSources();
 await db.prepare("UPDATE sources SET next_fetch='2035-01-01T00:00:00Z'").run();
 const selected=SOURCES.filter(s=>!s.history).slice(0,8);
 for(const s of selected)await db.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(s.id).run();
 let active=0,peak=0,calls=0,stop=false;
 const result=await ingest({DB:db} as Env,async()=>{
  calls++;peak=Math.max(peak,++active);await new Promise(r=>setTimeout(r,5));active--;stop=true;return new Response(null,{status:304});
 },new Date().toISOString(),8,{concurrency:4,shouldStop:()=>stop});
 assert.equal(peak,4);assert.equal(calls,4);assert.equal(result.checked,4);
 assert.equal(await db.prepare('SELECT count(*) n FROM sources WHERE last_attempt IS NOT NULL').first('n'),4);
 assert.equal(await db.prepare("SELECT count(*) n FROM leases WHERE id='ingestion'").first('n'),0);
});
