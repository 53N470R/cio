import { SOURCE_STATE_SQL } from './source-state';
import type {Database} from '../shared/database';
import type {SourceDefinition} from '../shared/types';
export interface CatalogueManifest {
  generation:number; revision:string; count:number;
  chunks:{id:number;start:number;end:number;count:number;hash:string}[];
}
const schema=[
  `CREATE INDEX IF NOT EXISTS sources_catalogue_status ON sources(json_extract(definition,'$._catalogueRevision'),${SOURCE_STATE_SQL},id)`,
  "CREATE INDEX IF NOT EXISTS sources_catalogue_id ON sources(json_extract(definition,'$._catalogueRevision'),id)",
  'CREATE TABLE IF NOT EXISTS catalogue_revisions(revision TEXT PRIMARY KEY,generation INTEGER NOT NULL,source_count INTEGER NOT NULL,chunk_count INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS catalogue_stage(revision TEXT NOT NULL,id TEXT NOT NULL,chunk_id INTEGER NOT NULL,definition TEXT NOT NULL,PRIMARY KEY(revision,id))',
  'CREATE INDEX IF NOT EXISTS catalogue_stage_chunk ON catalogue_stage(revision,chunk_id)',
  'CREATE TABLE IF NOT EXISTS catalogue_chunks(revision TEXT NOT NULL,chunk_id INTEGER NOT NULL,chunk_hash TEXT NOT NULL,source_count INTEGER NOT NULL,PRIMARY KEY(revision,chunk_id))',
  'CREATE TABLE IF NOT EXISTS catalogue_state(id INTEGER PRIMARY KEY CHECK(id=1),revision TEXT NOT NULL,generation INTEGER NOT NULL,source_count INTEGER NOT NULL,activated_at TEXT NOT NULL)',
  "CREATE INDEX IF NOT EXISTS sources_probe_due ON sources(json_extract(definition,'$._catalogueRevision'),last_attempt,COALESCE(json_extract(definition,'$._probeAfter'),''))",
  "CREATE INDEX IF NOT EXISTS sources_due_revision ON sources(json_extract(definition,'$._catalogueRevision'),COALESCE(next_fetch,''),id)",
];
export const CATALOGUE_SCHEMA=schema;
const digest=async(input:string)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input)))].map(n=>n.toString(16).padStart(2,'0')).join('');
export class CatalogueRegistrar {
  constructor(readonly sources:readonly SourceDefinition[],readonly manifest:CatalogueManifest){}
  private async state(db:Database){
    return db.prepare("SELECT (SELECT revision FROM catalogue_state WHERE id=1) revision,(SELECT generation FROM catalogue_state WHERE id=1) generation,(SELECT source_count FROM catalogue_state WHERE id=1) source_count,(SELECT json_extract(definition,'$._catalogueRevision') FROM sources WHERE id=?) source_revision").bind(this.sources[0].id).first<{revision:string|null;generation:number|null;source_count:number|null;source_revision:string|null}>();
  }
  async ensure(db:Database,maxChunks=4):Promise<{status:'ready'|'preparing'|'superseded';revision:string}>{
    const m=this.manifest;
    const budget=Math.max(1,Math.min(8,Math.floor(maxChunks)||1));
    let state;
    try{state=await this.state(db)}catch(error){
      if(!/no such table.*catalogue_/i.test(String(error)))throw error;
      await db.batch(schema.map(sql=>db.prepare(sql)));state=await this.state(db);
    }
    if((state?.generation??-1)>m.generation||state?.generation===m.generation&&state.revision!==m.revision)return {status:'superseded',revision:state!.revision!};
    if(state?.revision===m.revision&&state.generation===m.generation&&state.source_count===m.count&&state.source_revision===m.revision)return {status:'ready',revision:m.revision};
    await db.prepare('INSERT INTO catalogue_revisions(revision,generation,source_count,chunk_count) VALUES(?,?,?,?) ON CONFLICT(revision) DO UPDATE SET generation=excluded.generation,source_count=excluded.source_count,chunk_count=excluded.chunk_count WHERE catalogue_revisions.generation<excluded.generation').bind(m.revision,m.generation,m.count,m.chunks.length).run();
    const completed=(await db.prepare('SELECT chunk_id,chunk_hash,source_count FROM catalogue_chunks WHERE revision=?').bind(m.revision).all<{chunk_id:number;chunk_hash:string;source_count:number}>()).results;
    const done=new Map(completed.map(c=>[c.chunk_id,c]));
    const missing=m.chunks.filter(c=>done.get(c.id)?.chunk_hash!==c.hash||done.get(c.id)?.source_count!==c.count);
    for(const chunk of missing.slice(0,budget)){
      const payload=JSON.stringify(this.sources.slice(chunk.start,chunk.end));
      if(new TextEncoder().encode(payload).length>256000)throw Error('Catalogue chunk exceeds byte limit');
      if(await digest(payload)!==chunk.hash)throw Error('Catalogue chunk hash mismatch');
      await db.batch([
        db.prepare('INSERT INTO catalogue_stage(revision,id,chunk_id,definition) SELECT ?,json_extract(value,\'$.id\'),?,value FROM json_each(?) WHERE NOT EXISTS(SELECT 1 FROM catalogue_chunks WHERE revision=? AND chunk_id=? AND chunk_hash=?) ON CONFLICT(revision,id) DO UPDATE SET chunk_id=excluded.chunk_id,definition=excluded.definition').bind(m.revision,chunk.id,payload,m.revision,chunk.id,chunk.hash),
        db.prepare('INSERT INTO catalogue_chunks(revision,chunk_id,chunk_hash,source_count) SELECT ?,?,?,? WHERE (SELECT count(*) FROM catalogue_stage WHERE revision=? AND chunk_id=?)=? ON CONFLICT(revision,chunk_id) DO UPDATE SET chunk_hash=excluded.chunk_hash,source_count=excluded.source_count').bind(m.revision,chunk.id,chunk.hash,chunk.count,m.revision,chunk.id,chunk.count),
      ]);
    }
    if(missing.length>budget)return {status:'preparing',revision:m.revision};
    const checks=JSON.stringify(m.chunks.map(c=>({id:c.id,hash:c.hash,count:c.count})));
    const ready="EXISTS(SELECT 1 FROM catalogue_revisions r WHERE r.revision=? AND r.generation=? AND r.source_count=? AND r.chunk_count=? AND (SELECT count(*) FROM catalogue_stage s WHERE s.revision=r.revision)=r.source_count AND (SELECT count(*) FROM catalogue_chunks c WHERE c.revision=r.revision)=r.chunk_count AND NOT EXISTS(SELECT 1 FROM json_each(?) e LEFT JOIN catalogue_chunks c ON c.revision=r.revision AND c.chunk_id=json_extract(e.value,'$.id') AND c.chunk_hash=json_extract(e.value,'$.hash') AND c.source_count=json_extract(e.value,'$.count') WHERE c.chunk_id IS NULL) AND NOT EXISTS(SELECT 1 FROM catalogue_state a WHERE a.id=1 AND (a.generation>r.generation OR (a.generation=r.generation AND a.revision<>r.revision))))";
    const args=[m.revision,m.generation,m.count,m.chunks.length,checks];
    await db.batch([
      db.prepare("INSERT INTO sources(id,definition) SELECT id,json_set(definition,'$._catalogueRevision',?) FROM catalogue_stage WHERE revision=? AND "+ready+" ON CONFLICT(id) DO UPDATE SET next_fetch=CASE WHEN sources.last_attempt IS NOT NULL AND sources.failures=0 AND json_extract(sources.definition,'$.intervalSeconds')<>json_extract(excluded.definition,'$.intervalSeconds') THEN strftime('%Y-%m-%dT%H:%M:%fZ',sources.last_attempt,'+'||json_extract(excluded.definition,'$.intervalSeconds')||' seconds') ELSE sources.next_fetch END,definition=json_patch(excluded.definition,json_object('_probeAt',json_extract(sources.definition,'$._probeAt'),'_probeOk',json_extract(sources.definition,'$._probeOk'),'_probeError',json_extract(sources.definition,'$._probeError'),'_probeAfter',json_extract(sources.definition,'$._probeAfter'))) WHERE COALESCE(json_extract(sources.definition,'$._catalogueRevision'),'')<>COALESCE(json_extract(excluded.definition,'$._catalogueRevision'),'')").bind(m.revision,m.revision,...args),
      db.prepare('INSERT INTO catalogue_state(id,revision,generation,source_count,activated_at) SELECT 1,?,?,?,? WHERE '+ready+' ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,generation=excluded.generation,source_count=excluded.source_count,activated_at=excluded.activated_at WHERE catalogue_state.generation<excluded.generation OR (catalogue_state.generation=excluded.generation AND catalogue_state.revision=excluded.revision)').bind(m.revision,m.generation,m.count,new Date().toISOString(),...args),
    ]);
    state=await this.state(db);
    if(state?.revision===m.revision&&state.generation===m.generation&&state.source_count===m.count&&state.source_revision===m.revision)return {status:'ready',revision:m.revision};
    if((state?.generation??-1)>=m.generation)return {status:'superseded',revision:state!.revision!};
    return {status:'preparing',revision:m.revision};
  }
}
