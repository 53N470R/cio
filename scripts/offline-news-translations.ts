import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import type {Database} from '../shared/database';
import {databaseFor} from '../worker/database';
import {ensureTranslationSchema,validateTranslation} from '../worker/translations';
import type {Env} from '../shared/types';
export type PendingTranslation={id:string;headline:string;summary:string;original_language:string|null};
type ModelResult={id:string;language:string;headline:string;summary:string};
export async function runOfflineTranslations(db:Database,translate:(rows:PendingTranslation[])=>Promise<ModelResult[]>,maxMs=11*60_000) {
 await ensureTranslationSchema(db);
 const at=new Date().toISOString(),owner=crypto.randomUUID();
 const lock=await db.prepare("INSERT INTO leases(id,owner,expires_at) VALUES('news-translation-offline',?,?) ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,expires_at=excluded.expires_at WHERE leases.expires_at<=?").bind(owner,new Date(Date.now()+20*60_000).toISOString(),at).run();
 const total={processed:0,rejected:0,attempted:0,busy:!lock.meta.changes};
 if(!lock.meta.changes)return total;
 const end=Date.now()+Math.min(Math.max(maxMs,0),11*60_000);
 try {
  // Offline inference has no Cloudflare daily quota; future next_attempt values
  // belong to that provider and must not prevent this independent backend.
  const rows=await db.prepare("SELECT id,headline,summary,original_language FROM news_translations WHERE state='pending' ORDER BY created_at DESC,id LIMIT 2000").all<PendingTranslation>();
  for(let offset=0;offset<rows.results.length&&Date.now()<end;offset+=8) {
   const batch=rows.results.slice(offset,offset+8),results=await translate(batch);
   const statements=[];
   for(const row of batch) {
    total.attempted++;
    try {
     const matches=results.filter(result=>result.id===row.id);if(matches.length!==1)throw Error('Missing or duplicate result');
     const record=validateTranslation(row,matches[0]);
     statements.push(db.prepare("UPDATE news_translations SET state='ready',original_language=?,record=? WHERE id=? AND state='pending'").bind(record.originalLanguage,JSON.stringify(record),row.id));
    }catch{total.rejected++;}
   }
   if(statements.length)for(const write of await db.batch(statements))total.processed+=write.meta.changes;
   console.log(JSON.stringify({offlineTranslationProgress:total}));
  }
  return total;
 } finally {await db.prepare("DELETE FROM leases WHERE id='news-translation-offline' AND owner=?").bind(owner).run();}
}
async function main() {
 const childEnv:NodeJS.ProcessEnv={...process.env,HF_HUB_DISABLE_IMPLICIT_TOKEN:'1'};
 delete childEnv.TURSO_AUTH_TOKEN;delete childEnv.CIO_INGESTION_TOKEN;
 const child=spawn(process.env.CIO_TRANSLATION_PYTHON??'python3',['scripts/offline-news-translator.py'],{stdio:['pipe','pipe','inherit'],env:childEnv});
 const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const next=async()=>{const line=await lines.next();if(line.done)throw Error('Local translator stopped');return JSON.parse(line.value);};
 try {
  if(!(await next()).ready)throw Error('Local translator unavailable');
  const db=databaseFor({DATABASE_PROVIDER:'turso',TURSO_DATABASE_URL:process.env.TURSO_DATABASE_URL,TURSO_AUTH_TOKEN:process.env.TURSO_AUTH_TOKEN} as Env);
  const result=await runOfflineTranslations(db,async rows=>{
   if(!child.stdin.write(JSON.stringify(rows)+'\n'))await once(child.stdin,'drain');
   const response=await next();if(!Array.isArray(response.items))throw Error('Invalid local translation');return response.items;
  });
  console.log(JSON.stringify({offlineTranslationComplete:result}));
 } finally {child.stdin.end();child.kill();}
}
if(process.argv[1]?.endsWith('offline-news-translations.ts'))main().catch(()=>{console.error('Offline translation could not finish; completed batches remain saved.');process.exitCode=1;});
