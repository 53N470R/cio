import test from 'node:test';
import assert from 'node:assert/strict';
import { testDatabase } from './helpers/sqlite';
test('expired fetch log cleanup uses a date index instead of scanning every retained log',async()=>{
 const db=testDatabase();
 const plan=await db.prepare('EXPLAIN QUERY PLAN SELECT id FROM source_fetches WHERE fetched_at<? LIMIT 500').bind('2026-01-01').all<{detail:string}>();
 assert.match(plan.results.map(r=>r.detail).join(' '),/SEARCH source_fetches USING.*fetches_expiry/);
});
