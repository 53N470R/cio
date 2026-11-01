import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index';
import {Store} from '../worker/store';
import {SOURCES} from '../worker/providers';
import manifest from '../worker/catalogue-manifest.json';
import {testDatabase} from './helpers/sqlite';
const request=(url:string,env:any)=>worker.fetch(new Request('https://cio.example/api/sources'+url),env,{} as ExecutionContext);
test('source pages enforce bounds, retain global status filtering and do not expose retired rows',async()=>{
 const db=testDatabase();await new Store(db).initializeSources();const env={DB:db,AUTH_MODE:'public',ENVIRONMENT:'production'};
 await db.prepare("INSERT INTO sources(id,definition) VALUES('000-retired','{\"publisherId\":\"retired\"}')").run();
 await db.prepare("UPDATE sources SET last_attempt='2026-10-26T04:00:00Z',failures=1,last_error='Feed HTTP 403' WHERE id=?").bind(SOURCES.at(-1)!.id).run();
 const failed=await request('?limit=60&status=failed',env);assert.equal(failed.status,200);const f=await failed.json() as any;assert.equal(f.total,1);assert.equal(f.items[0].id,SOURCES.at(-1)!.id);assert.equal(f.items[0].lastError,'Feed HTTP 403');
 const first=await request('?limit=100&status=all',env);const p1=await first.json() as any;assert.equal(p1.items.length,100);assert.ok(p1.nextCursor);assert.equal(p1.total,SOURCES.length);assert.ok(!p1.items.some((s:any)=>s.id==='000-retired'));
 const second=await request('?limit=100&status=all&cursor='+encodeURIComponent(p1.nextCursor),env);const p2=await second.json() as any;assert.equal(p2.items.length,100);assert.ok(p2.items.every((s:any)=>s.id>p1.items.at(-1).id));assert.equal(new Set([...p1.items,...p2.items].map((s:any)=>s.id)).size,200);
 for(const query of ['?limit=0','?limit=101','?limit=3.5','?limit=NaN','?limit=5&status=unknown','?limit=5&cursor=invalid'])assert.equal((await request(query,env)).status,400,query);
 const changed=btoa(JSON.stringify({revision:'0'.repeat(64),id:p1.items[0].id,status:'all'}));assert.equal((await request('?limit=5&cursor='+encodeURIComponent(changed),env)).status,409);
 assert.equal((await request('?ids='+Array.from({length:101},()=>SOURCES[0].id).join(','),env)).status,400);
 const lookup=await request('?ids='+SOURCES[0].id,env);assert.equal((await lookup.json() as any[])[0].id,SOURCES[0].id);
});
test('a cold topic catalogue reports bounded staging progress without inventing availability',async()=>{
 const db=testDatabase(),env={DB:db,AUTH_MODE:'public',ENVIRONMENT:'production'};
 const summary=await worker.fetch(new Request('https://cio.example/api/source-summary'),env as any,{} as ExecutionContext);const s=await summary.json() as any;
 assert.equal(s.totalFeeds,SOURCES.length);assert.equal(s.availablePublishers,0);assert.equal(s.pendingPublishers,new Set(SOURCES.map(s=>s.publisherId)).size);
 const page=await request('?limit=60&status=pending',env);const data=await page.json() as any;assert.equal(page.status,200);const stillPreparing=manifest.chunks.length>8;assert.equal(data.initializing,stillPreparing);assert.equal(data.items.length,stillPreparing?0:60);
 await new Store(db).initializeSources();
 const ready=await request('?limit=60&status=pending',env);const r=await ready.json() as any;assert.equal(r.initializing,false);assert.equal(r.items.length,60);
});
