import test from 'node:test';
import assert from 'node:assert/strict';
import { testDatabase } from './helpers/sqlite';
test('an empty first-pass queue uses its partial index instead of scanning all publishers',async()=>{
 const db=testDatabase();
 const plan=await db.prepare("EXPLAIN QUERY PLAN SELECT id FROM sources WHERE json_extract(definition,'$._catalogueRevision')=? AND last_attempt IS NULL AND COALESCE(json_extract(definition,'$._probeAfter'),'')<=? AND json_extract(definition,'$._probeAt') IS NULL LIMIT ?").bind('revision','2026-11-01T00:00:00Z',12).all<{detail:string}>();
 assert.match(plan.results.map(r=>r.detail).join(' '),/SEARCH sources USING INDEX sources_pending_probe/);
});
