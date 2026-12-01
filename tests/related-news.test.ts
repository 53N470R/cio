import test from 'node:test';
import assert from 'node:assert/strict';
import {relatedNews} from '../shared/related-news';
const story=(id:string,investor:string|null,recipient:string|null)=>({id,headline:id,sourceName:'Fixture',url:'https://example.com/'+id,publishedAt:null,investor,recipient});
test('BFS returns shortest paths across sectors without repeat visits',()=>{
 const root=story('root','Cedar Capital','Harbor');
 const result=relatedNews(root,[root,story('direct',' cedar  CAPITAL ','Logistics'),story('far','Logistics','Terminal'),story('cycle','Terminal','Harbor'),story('alone','Other','Unrelated')]);
 assert.deepEqual(result.items.map(x=>x.story.id),['direct','cycle','far']);
 assert.equal(result.items[0].distance,2);assert.equal(result.items[2].distance,4);
 assert.deepEqual(result.items[2].path.map(x=>x.label),['root','Cedar Capital','direct','Logistics','far']);
 assert.equal(new Set(result.items.map(x=>x.story.id)).size,result.items.length);
});
test('explicit aliases match but substrings and unknown names never connect',()=>{
 const root=story('root','ADIA',null);
 const r=relatedNews(root,[story('match','Abu Dhabi Investment Authority',null),story('wrong','ADIA Investments',null)]);
 assert.deepEqual(r.items.map(x=>x.story.id),['match']);
 assert.equal(relatedNews(story('empty',null,null),[story('other',null,null)]).items.length,0);
 assert.equal(relatedNews(story('empty','Unknown',null),[story('other','unknown',null)]).items.length,0);
});
test('BFS limits depth, result count and duplicate event records',()=>{
 const root=story('root','A company',null);
 const rows=Array.from({length:30},(_,i)=>story('s'+i,'A company','B company'));
 const r=relatedNews(root,[...rows,rows[0],story('too-far','B company','C company'),story('outside','C company','D company')]);
 assert.equal(r.items.length,20);assert.equal(r.truncated,true);
 assert.ok(r.items.every(x=>x.distance<=4));
});

test('database discovery is bounded, shares a public cache and keeps account fields private',async()=>{
 const {testDatabase,resetQueryBudget}=await import('./helpers/sqlite');
 const {discoverNews}=await import('../worker/related-news');
 const db=testDatabase();
 const insert=async(s:ReturnType<typeof story>)=>{
   await db.prepare('INSERT INTO news_clusters(id,created_at) VALUES(?,?)').bind(s.id,'2026-11-30').run();
   await db.prepare("INSERT INTO events(id,headline,summary,detected_at,status,verification,capital_kind,importance,record) VALUES(?,?,'','2026-11-30','unknown','review_required','none','normal',?)").bind(s.id,s.headline,JSON.stringify({...s,bookmarked:true,privateNotes:'must not leak'})).run();
 };
 await insert(story('root','ADIA',null));await insert(story('connected','Abu Dhabi Investment Authority',null));
 let cached:Response|undefined;const cache={match:async()=>cached?.clone(),put:async(_k:Request,r:Response)=>{cached=r.clone();}} as unknown as Cache;
 const key=new Request('https://cio.example/_cio/related-snapshot-v1');
 resetQueryBudget(db,2);
 const result=await discoverNews(db,'root',cache,key);
 assert.equal(result?.items[0].story.id,'connected');assert.ok(cached);
 assert.ok(!JSON.stringify(result).includes('privateNotes'));assert.ok(!JSON.stringify(result).includes('bookmarked'));
 resetQueryBudget(db,1);assert.equal((await discoverNews(db,'root',cache,key))?.items.length,1);
 resetQueryBudget(db,1);assert.equal(await discoverNews(db,'missing',cache,key),null);
});
test('public related-news route is read-only, validates query strings and handles unknown events',async()=>{
 const {testDatabase}=await import('./helpers/sqlite');const {default:worker}=await import('../worker/index');
 const env={DB:testDatabase(),AUTH_MODE:'public',ENVIRONMENT:'production'} as any;
 const get=(suffix:string)=>worker.fetch(new Request('https://cio.example/api/events/missing/related'+suffix),env,{} as any);
 assert.equal((await get('')).status,404);assert.equal((await get('?limit=100000')).status,400);
 assert.equal((await worker.fetch(new Request('https://cio.example/api/events/missing/related',{method:'POST'}),env,{} as any)).status,403);
});

test('company mentions connect articles even when structured investor extraction is missing',()=>{
 const root={...story('intel-root',null,null),headline:'Intel contributes new AI code'};
 const other={...story('intel-other',null,null),headline:'Intel新CPU供应面临压力'};
 const unrelated={...story('other',null,null),headline:'Smartphones worth investing in'};
 assert.deepEqual(relatedNews(root,[other,unrelated]).items.map(x=>x.story.id),['intel-other']);
});

test('Kepler company alias connects real headline variants without generic satellite matches',()=>{
 const root={...story('kepler-root',null,'Kepler Communications'),headline:'Kepler Communications Raises $430M Series D for 100 Gbps Laser Links; Fleet Is 40 Times Slower'};
 const connected={...story('kepler-funding',null,'Satellite developer Kepler'),headline:'Satellite developer Kepler raises $430M in funding'};
 const unrelated={...story('satellite-other',null,'Other Satellite Company'),headline:'Satellite developer raises funding for laser links'};
 const result=relatedNews(root,[connected,unrelated]);
 assert.deepEqual(result.items.map(x=>x.story.id),['kepler-funding']);
 assert.equal(result.items[0].distance,2);
 assert.equal(result.items[0].path[1].id,'kepler communications');
});
