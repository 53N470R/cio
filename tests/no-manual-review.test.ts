import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StatCards,Verification} from '../src/components/Common';
import worker from '../worker/index';
import {testDatabase} from './helpers/sqlite';
test('coverage and badges expose no manual verification or awaiting review workflow',()=>{
 const stats={eventCount:10,supportedCount:6,verifiedCount:1,reviewCount:3,announcedCount:4,completedCount:2} as any;
 const html=renderToStaticMarkup(createElement(StatCards,{stats}));
 assert.match(html,/Observed events/);assert.match(html,/Source-supported/);
 assert.doesNotMatch(html,/Manually verified|Awaiting review|Reviewed against/);
 for(const value of ['verified','review_required'])assert.equal(renderToStaticMarkup(createElement(Verification,{value})), '');
});
test('manual review endpoint cannot promote a stored record to verified',async()=>{
 const db=testDatabase();
 await db.prepare("INSERT INTO news_clusters(id,created_at) VALUES('fixture','2026-11-30')").run();
 await db.prepare("INSERT INTO events(id,headline,summary,detected_at,status,verification,capital_kind,importance,record) VALUES('fixture','Fixture','','2026-11-30','unknown','review_required','none','normal','{}')").run();
 const env={DB:db,AUTH_MODE:'local',ENVIRONMENT:'development',ASSETS:{fetch:async()=>new Response('not found',{status:404})}} as any;
 const response=await worker.fetch(new Request('http://127.0.0.1:8787/api/events/fixture/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmEvidence:true})}),env,{} as any);
 assert.equal(response.status,404);
 assert.equal(await db.prepare("SELECT COUNT(*) n FROM events WHERE verification='verified'").first('n'),0);
});
