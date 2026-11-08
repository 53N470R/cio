import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMAIN_GROUPS} from '../shared/domains';
import {extractEvent} from '../worker/intelligence';
import {Store} from '../worker/store';
import {testDatabase} from './helpers/sqlite';
import type {Article} from '../shared/types';
const article=(headline:string):Article=>({id:'test',clusterId:'test',sourceId:'test',sourceName:'Test',headline,summary:'',url:'https://example.com/test',publishedAt:'2026-11-07T10:00:00Z',fetchedAt:'2026-11-07T10:00:00Z'});
test('Private Markets sits immediately below Public Markets',()=>{
 const ids=DOMAIN_GROUPS.find(group=>group.label==='Markets')!.items.map(([id])=>String(id));assert.equal(ids[ids.indexOf('public-markets')+1],'private-markets');
});
test('private-market classifications include PE, VC, credit and explicit private assets',()=>{
 for(const headline of ['Private equity fund closes at $500 million','Startup raises $20 million in Series B funding','Private credit manager launches new fund','Manager expands private real estate strategy'])assert.ok(extractEvent(article(headline))?.domains.includes('private-markets'),headline);
 assert.ok(!extractEvent(article('NASDAQ stocks rally after earnings'))?.domains.includes('private-markets'));
 assert.ok(!extractEvent(article('This startup gave employees a Diwali week off'))?.domains.includes('private-markets'));
});
test('existing classified events appear without a backfill or duplicate counts',async()=>{
 const db=testDatabase();const event=extractEvent(article('Private equity fund closes at $500 million'))!;event.domains=event.domains.filter(d=>d!=='private-markets');
 await db.prepare("INSERT INTO news_clusters(id,created_at) VALUES('test','2026-11-07')").run();
 await db.prepare("INSERT INTO events(id,headline,summary,detected_at,status,verification,capital_kind,importance,record) VALUES('test',?,'','2026-11-07','announced','source_supported','fund_close','normal',?)").bind(event.headline,JSON.stringify(event)).run();
 await db.batch(['private-equity','venture-capital'].map(domain=>db.prepare("INSERT INTO event_domains(event_id,domain) VALUES('test',?)").bind(domain)));
 const noise=extractEvent(article('This startup gave employees a Diwali week off'))!;noise.id='noise';noise.clusterId='noise';
 await db.prepare("INSERT INTO news_clusters(id,created_at) VALUES('noise','2026-11-07')").run();
 await db.prepare("INSERT INTO events(id,headline,summary,detected_at,status,verification,capital_kind,importance,record) VALUES('noise',?,'','2026-11-07','unknown','source_supported','none','normal',?)").bind(noise.headline,JSON.stringify(noise)).run();
 await db.prepare("INSERT INTO event_domains(event_id,domain) VALUES('noise','venture-capital')").run();
 const page=await new Store(db).events('anonymous',{domain:'private-markets'});assert.equal(page.total,1);assert.equal(page.items.length,1);
});
