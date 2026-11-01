import test from 'node:test';
import assert from 'node:assert/strict';
import { ingest } from '../worker/ingestion';
import { Store } from '../worker/store';
import { SOURCES } from '../worker/providers';
import { testDatabase } from './helpers/sqlite';
import type { Env } from '../shared/types';
test('a targeted refresh checks only the requested due feed and rejects invalid selections',async()=>{
 const db=testDatabase();await new Store(db).initializeSources();
 const source=SOURCES.find(s=>s.name==='Financial IT')!;const seen:string[]=[];
 const options={sourceIds:[source.id]};
 const result=await ingest({DB:db} as Env,async input=>{seen.push(String(input));return new Response(null,{status:304})},'2026-11-01T04:00:00.000Z',1,options);
 assert.deepEqual(seen,[source.url]);assert.equal(result.checked,1);
 assert.equal(await db.prepare('SELECT count(*) n FROM sources WHERE last_attempt IS NOT NULL').first('n'),1);
 for(const sourceIds of [[],['not-configured'],Array(101).fill(source.id)]) await assert.rejects(ingest({DB:db} as Env,fetch,'2026-11-01T04:00:00.000Z',1,{sourceIds}),/Invalid source selection/);
});
