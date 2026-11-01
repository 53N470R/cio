import test from 'node:test';
import assert from 'node:assert/strict';
import { MeteredDatabase } from '../scripts/ingestion-budget';
import { testDatabase } from './helpers/sqlite';
test('runner counts query calls and row mutations without changing transaction semantics', async()=>{
 const db=new MeteredDatabase(testDatabase());
 await db.batch([db.prepare("INSERT INTO leases VALUES('a','owner','2030')"),db.prepare("INSERT INTO leases VALUES('b','owner','2030')")]);
 assert.equal(db.calls,1);assert.equal(db.changes,2);
 assert.equal(await db.prepare('SELECT count(*) n FROM leases').first('n'),2);
 assert.equal(db.calls,2);
 await assert.rejects(db.batch([db.prepare("INSERT INTO leases VALUES('c','owner','2030')"),db.prepare("INSERT INTO leases VALUES('a','owner','2030')")]));
 assert.equal(db.changes,2);assert.equal(await db.prepare('SELECT count(*) n FROM leases').first('n'),2);
});
