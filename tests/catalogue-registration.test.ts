import test from 'node:test';
import assert from 'node:assert/strict';
import {CatalogueRegistrar,type CatalogueManifest} from '../worker/catalogue-registration';
import {testDatabase} from './helpers/sqlite';
import {SOURCES} from '../worker/providers';
const hex=async(s:string)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(n=>n.toString(16).padStart(2,'0')).join('');
async function fixture(generation:number,name='Original'){
 const sources=SOURCES.slice(0,3).map((s,i)=>({...s,id:`registration-${i}`,name:`${name} ${i}`}));
 const revision=await hex(JSON.stringify({registrationVersion:3,sources}));
 const chunks=await Promise.all(sources.map(async(s,i)=>({id:i,start:i,end:i+1,count:1,hash:await hex(JSON.stringify([s]))})));
 return {sources,manifest:{generation,revision,count:sources.length,chunks} as CatalogueManifest};
}
test('bounded staging never exposes partial source definitions and resumes before atomic activation',async()=>{
 const db=testDatabase(),old=await fixture(1),next=await fixture(2,'Updated');
 const initial=new CatalogueRegistrar(old.sources,old.manifest);assert.equal((await initial.ensure(db,3)).status,'ready');
 const update=new CatalogueRegistrar(next.sources,next.manifest);
 assert.equal((await update.ensure(db,1)).status,'preparing');
 assert.equal((await db.prepare('SELECT json_extract(definition,\'$.name\') name FROM sources WHERE id=?').bind(old.sources[0].id).first<{name:string}>())?.name,'Original 0');
 await db.prepare("UPDATE sources SET definition=json_set(definition,'$._probeAt','2026-10-26T00:00:00Z','$._probeOk',1,'$._probeError','retained','$._probeAfter','2026-10-26T00:01:00Z'),last_attempt='2026-10-26T00:00:00Z',last_success='2026-10-26T00:00:00Z',failures=2,next_fetch='2026-11-01T00:00:00Z',etag='unchanged' WHERE id=?").bind(old.sources[0].id).run();
 assert.equal((await update.ensure(db,1)).status,'preparing');
 assert.equal((await update.ensure(db,1)).status,'ready');
 const row=await db.prepare('SELECT * FROM sources WHERE id=?').bind(old.sources[0].id).first<any>();
 const definition=JSON.parse(row.definition);assert.equal(definition.name,'Updated 0');assert.equal(definition._probeOk,1);assert.equal(definition._probeError,'retained');assert.equal(definition._probeAfter,'2026-10-26T00:01:00Z');assert.equal(row.failures,2);assert.equal(row.next_fetch,'2026-11-01T00:00:00Z');assert.equal(row.etag,'unchanged');
 assert.equal((await initial.ensure(db,3)).status,'superseded');
 assert.equal(JSON.parse((await db.prepare('SELECT definition FROM sources WHERE id=?').bind(old.sources[0].id).first<any>()).definition).name,'Updated 0');
});
test('failed activation rolls back every active change and retry converges without restaging',async()=>{
 const db=testDatabase(),old=await fixture(10),next=await fixture(11,'New');await new CatalogueRegistrar(old.sources,old.manifest).ensure(db,3);
 const bad={prepare:db.prepare.bind(db),batch:(statements:any[])=>db.batch(statements.some(s=>s.__activation)?[...statements,db.prepare('INSERT INTO nonexistent_catalogue_table VALUES(1)')]:statements)};
 // Instrument SQL preparation rather than mutate the actual database statements.
 const failing={prepare(sql:string){const s=db.prepare(sql) as any;if(sql.startsWith('INSERT INTO sources'))s.__activation=true;return s;},batch:bad.batch};
 const registrar=new CatalogueRegistrar(next.sources,next.manifest);
 await assert.rejects(()=>registrar.ensure(failing as any,3));
 assert.equal((await db.prepare('SELECT generation FROM catalogue_state WHERE id=1').first<{generation:number}>())?.generation,10);
 assert.equal((await registrar.ensure(db,3)).status,'ready');
 assert.equal((await db.prepare('SELECT generation FROM catalogue_state WHERE id=1').first<{generation:number}>())?.generation,11);
});
test('same-revision concurrent registration is idempotent and malformed chunks cannot activate',async()=>{
 const db=testDatabase(),data=await fixture(20);const a=new CatalogueRegistrar(data.sources,data.manifest);
 await Promise.all([a.ensure(db,3),a.ensure(db,3)]);assert.equal((await a.ensure(db,3)).status,'ready');
 const count=await db.prepare('SELECT count(*) n FROM sources').first<{n:number}>();assert.equal(count?.n,3);
 const corrupt=await fixture(21,'Corrupt');corrupt.manifest.chunks[0].hash='0'.repeat(64);
 await assert.rejects(()=>new CatalogueRegistrar(corrupt.sources,corrupt.manifest).ensure(db,3),/hash/i);
 assert.equal((await db.prepare('SELECT generation FROM catalogue_state WHERE id=1').first<{generation:number}>())?.generation,20);
});
test('a deliberate newer generation can restore earlier content without allowing the old runtime to roll back',async()=>{
 const db=testDatabase(),a=await fixture(30,'Version A'),b=await fixture(31,'Version B'),restored=await fixture(32,'Version A');
 await new CatalogueRegistrar(a.sources,a.manifest).ensure(db,3);
 await new CatalogueRegistrar(b.sources,b.manifest).ensure(db,3);
 assert.equal((await new CatalogueRegistrar(restored.sources,restored.manifest).ensure(db,3)).status,'ready');
 assert.equal((await new CatalogueRegistrar(a.sources,a.manifest).ensure(db,3)).status,'superseded');
 assert.equal((await db.prepare('SELECT generation FROM catalogue_state WHERE id=1').first<{generation:number}>())?.generation,32);
});
