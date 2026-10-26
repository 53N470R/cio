import test from 'node:test';
import assert from 'node:assert/strict';
import { INGESTION_POLICY } from '../shared/ingestion-policy';
import { ingest } from '../worker/ingestion';
import { SOURCES } from '../worker/providers';
import { testDatabase } from './helpers/sqlite';
import { Store } from '../worker/store';

test('ten full feeds fetch concurrently and preserve headroom under fifty combined provider/database calls', async () => {
  const raw=testDatabase();const store=new Store(raw);await store.initializeSources();
  await raw.prepare("UPDATE sources SET next_fetch='2027-01-01T00:00:00.000Z'").run();
  const selected=SOURCES.filter(s=>!s.history).slice(0,10);
  for(const s of selected)await raw.prepare('UPDATE sources SET next_fetch=NULL WHERE id=?').bind(s.id).run();
  let databaseCalls=0,providerCalls=0,active=0,peak=0;
  const counted={prepare(sql:string){function wrap(s:any):any{return new Proxy(s,{get(t,k){if(k==='bind')return(...a:any[])=>wrap(t.bind(...a));if(['first','all','run'].includes(String(k)))return(...a:any[])=>{databaseCalls++;return t[k](...a)};return t[k]}})}return wrap(raw.prepare(sql))},batch(s:any[]){databaseCalls++;return raw.batch(s)}};
  const result=await ingest({DB:counted,ENVIRONMENT:'production'} as any,async()=>{
    const n=++providerCalls;peak=Math.max(peak,++active);await new Promise(r=>setImmediate(r));active--;
    return new Response(`<rss><channel>${Array.from({length:40},(_,i)=>`<item><title>Example Fund ${n}-${i} commits USD 2 billion to infrastructure</title><link>https://example.org/deal/${n}/${i}</link><pubDate>Mon, 26 Oct 2026 01:00:00 GMT</pubDate></item>`).join('')}</channel></rss>`);
  },'2026-10-26T02:00:00.000Z',10);
  assert.equal(peak,6);assert.equal(result.checked,10);assert.equal(result.newArticles,400);assert.equal(result.failures,0);
  // Reserve an extra provider call for each source's bounded transport retry.
  assert.ok(databaseCalls+providerCalls*2<=50,`${databaseCalls} database + ${providerCalls*2} provider calls`);
  assert.equal(INGESTION_POLICY.scheduledSourcesPerRun,10);
});
