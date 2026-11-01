import test from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES, SOURCE_BY_ID } from '../worker/providers';
import selection from '../worker/active-sources.json';
import { Store } from '../worker/store';
import { testDatabase } from './helpers/sqlite';

test('only the explicitly selected topic-focused publisher identities are active',()=>{
 assert.equal(new Set(SOURCES.map(s=>s.publisherId)).size,selection.publisherCount);
 assert.equal(new Set(SOURCES.map(s=>s.id)).size,SOURCES.length);
 assert.equal(new Set(SOURCES.map(s=>s.url)).size,SOURCES.length);
 assert.equal(SOURCES.length,selection.sourceIds.length);
 assert.ok(SOURCES.filter(s=>s.reliability!=='official').every(s=>s.investmentOnly),'general publishers must persist only topic-related observations');
 for(const source of SOURCES){assert.ok(source.discoveryUrl);assert.ok(source.contentPolicy);assert.equal(new URL(source.url).protocol,'https:');}
});
test('activating a smaller catalogue preserves historical source rows, events and private notes',async()=>{
 const db=testDatabase();
 await db.prepare("INSERT INTO sources(id,definition,last_attempt,last_success) VALUES('retained-archive-source','{}','2026-10-26','2026-10-26')").run();
 await db.prepare("INSERT INTO private_notes(id,user_id,title,content,updated_at,version) VALUES('preserved','jayesh','Keep','private note','2026-10-26',1)").run();
 await db.prepare("INSERT INTO news_clusters(id,created_at) VALUES('historical-event','2026-10-26')").run();
 await db.prepare("INSERT INTO events(id,headline,summary,detected_at,status,verification,capital_kind,importance,record) VALUES('historical-event','Keep event','Keep summary','2026-10-26','announced','source_supported','investment','high','{}')").run();
 const store=new Store(db);while(!(await store.initializeSources())){}
 assert.ok(await db.prepare("SELECT id FROM sources WHERE id='retained-archive-source'").first());
 assert.equal(await db.prepare("SELECT content FROM private_notes WHERE id='preserved'").first('content'),'private note');
 assert.equal((await store.sourceSummary()).totalPublishers,selection.publisherCount);
 assert.ok(await db.prepare("SELECT id FROM events WHERE id='historical-event'").first());
 assert.equal(SOURCE_BY_ID.has('retained-archive-source'),false);
});

test('all previously supplied Middle East outlets remain represented with honest connection outcomes',async()=>{
 const {default:directory}=await import('../shared/middle-east-publishers.json');
 const {default:inputs}=await import('../docs/source-evidence/2026-10-26-csv-outlets.json');
 const domains=new Set(directory.map(r=>new URL(r.website).hostname.replace(/^www\./,'')));
 for(const row of inputs.outlets)assert.ok(domains.has(new URL(row.website).hostname.replace(/^www\./,'')),row.name);
 for(const row of directory)for(const id of row.sourceIds)assert.ok(SOURCE_BY_ID.has(id),id);
 assert.ok(directory.length>=inputs.outlets.length);
});
