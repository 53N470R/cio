import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyPrioritySources } from '../scripts/scheduled-ingestion';
import { SOURCES } from '../worker/providers';
test('daily refresh reserves the front of the queue for core investment feeds and verified replacements',()=>{
 const priority=dailyPrioritySources();const ids=new Set(priority);
 for(const name of ['Abu Dhabi Media Office · Economy','Asian Development Bank','Financial IT']){
  const source=SOURCES.find(s=>s.name===name)!;assert.ok(source,name);assert.ok(ids.has(source.id),name);
 }
 assert.equal(priority[0],SOURCES[0].id);assert.equal(ids.size,priority.length);
 assert.ok(priority.length<1000,'priority work must leave room in a bounded daily run');
 assert.ok(priority.every(id=>SOURCES.some(s=>s.id===id)));
});
