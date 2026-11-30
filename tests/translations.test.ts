import test from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from './helpers/sqlite';
import {queueTranslations,processTranslations,withTranslations,validateTranslation,TRANSLATION_DAILY_NEURONS} from '../worker/translations';
import {parseFeed} from '../worker/intelligence';
import {displayHeadline} from '../shared/translations';
const at='2026-11-07T12:00:00.000Z';
const item={headline:'صندوق يستثمر 50 مليون دولار',summary:'',originalLanguage:'ar'};
test('feed language metadata survives ingestion as original language',async()=>{
 const rows=await parseFeed('<rss version="2.0"><channel><language>ar</language><item><title>صندوق يستثمر 50 مليون دولار</title><link>https://example.com/news</link><pubDate>Sat, 07 Nov 2026 11:00:00 GMT</pubDate></item></channel></rss>',{id:'test',name:'Publisher'},at);
 assert.equal(rows[0].originalLanguage,'ar');assert.equal(rows[0].headline,item.headline);
});
test('translations are shared across publishers and keep originals unchanged',async()=>{
 const db=testDatabase();await queueTranslations(db,[item,{...item}],at);let calls=0;
 const AI={async run(_model:string,input:Record<string,any>){calls++;const data=JSON.parse(input.messages[1].content);return {response:JSON.stringify({items:data.map((r:any)=>({id:r.id,language:'ar',headline:'Fund invests 50 million dollars',summary:''}))})};}};
 assert.equal((await processTranslations(db,{AI},at)).processed,1);
 const [row]=await withTranslations(db,[item],true);assert.equal(row.headline,item.headline);assert.equal(displayHeadline(row),'Fund invests 50 million dollars');assert.equal(row.translation?.languageName,'Arabic');
 assert.equal((await processTranslations(db,{AI},at)).processed,0);assert.equal(calls,1);
});
test('bad numeric translations and invented excerpts are rejected',()=>{
 assert.throws(()=>validateTranslation(item,{language:'ar',headline:'Fund invests 500 million dollars',summary:''}),/numeric/);
 assert.throws(()=>validateTranslation(item,{language:'ar',headline:'Fund invests 50 million dollars',summary:'Invented'}),/excerpt/);
 assert.throws(()=>validateTranslation({headline:'Investment of 12 dollars',summary:''},{language:'en',headline:'Investment of 21 dollars',summary:''}),/numeric/);
 assert.throws(()=>validateTranslation({headline:'Fund raises capital',summary:''},{language:'en',headline:'Fund completes fundraising',summary:''}),/unchanged/);
});
test('quota exhaustion retains queued originals and blocks further calls that UTC day',async()=>{
 const db=testDatabase();await queueTranslations(db,[item],at);let calls=0;const AI={async run(){calls++;throw Error('daily neurons quota exceeded');}};
 assert.equal((await processTranslations(db,{AI},at)).deferred,true);
 assert.equal(await db.prepare("SELECT count FROM rate_limits WHERE key='news-translation-budget'").first('count'),TRANSLATION_DAILY_NEURONS);
 await queueTranslations(db,[{...item,headline:'صندوق يستثمر 60 مليون دولار'}],at);
 assert.equal((await processTranslations(db,{AI},at)).budgetReached,true);assert.equal(calls,1);
 const row=await db.prepare('SELECT headline,state FROM news_translations LIMIT 1').first<any>();assert.equal(row.state,'pending');assert.ok(row.headline);
});
test('translation outage does not break existing research responses',async()=>{
 const db=testDatabase();assert.deepEqual(await withTranslations(db,[item],false),[item]);
 assert.equal((await processTranslations(db,{},at)).disabled,true);
});
test('one broken item does not block other translations in its batch',async()=>{
 const db=testDatabase();const other={...item,headline:'صندوق يستثمر 60 مليون دولار'};await queueTranslations(db,[item,other],at);
 const AI={async run(_model:string,input:Record<string,any>){const data=JSON.parse(input.messages[1].content);return {response:JSON.stringify({items:data.map((r:any)=>({id:r.id,language:'ar',headline:r.headline.includes('50')?'Fund invests 500 million dollars':'Fund invests 60 million dollars',summary:''}))})};}};
 assert.equal((await processTranslations(db,{AI},at)).processed,1);
 const ready=await db.prepare("SELECT count(*) count FROM news_translations WHERE state='ready'").first('count');assert.equal(ready,1);
});
test('concurrent workers share a lease and cannot translate the same item twice',async()=>{
 const db=testDatabase();await queueTranslations(db,[item],at);let calls=0;
 const AI={async run(_model:string,input:Record<string,any>){calls++;const data=JSON.parse(input.messages[1].content);return {response:JSON.stringify({items:data.map((r:any)=>({id:r.id,language:'ar',headline:'Fund invests 50 million dollars',summary:''}))})};}};
 await Promise.all([processTranslations(db,{AI},at),processTranslations(db,{AI},at)]);assert.equal(calls,1);
});
test('translated cards disclose original language and preserve escaped original text',async()=>{
 const {createElement}=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');const {TranslationNote}=await import('../src/components/TranslationNote');
 const html=renderToStaticMarkup(createElement(TranslationNote,{item:{...item,translation:{state:'ready',originalLanguage:'ar',languageName:'Arabic',headline:'Fund invests 50 million dollars',summary:''}}}));
 assert.match(html,/Originally in Arabic/);assert.match(html,/lang="ar"/);assert.ok(html.includes(item.headline));
});
test('explicit publisher restrictions prevent translation requests',async()=>{
 const {SOURCES}=await import('../worker/providers');const {translationPermitted}=await import('../worker/translations');
 const restricted=SOURCES.find(s=>/rewritten source content/i.test(s.contentPolicy));assert.ok(restricted);
 const record={...item,sourceId:restricted.id};assert.equal(translationPermitted(record),false);
 const db=testDatabase();await queueTranslations(db,[record],at);assert.equal(await db.prepare('SELECT count(*) count FROM news_translations').first('count'),0);
 assert.equal((await withTranslations(db,[record],true))[0].translation?.state,'restricted');
});

test('pending translations display no queue notice or translated claim',async()=>{
 const {createElement}=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');const {TranslationNote}=await import('../src/components/TranslationNote');
 for(const originalLanguage of [undefined,'en','ar']) {
  const pending={...item,translation:{state:'pending' as const,originalLanguage,languageName:originalLanguage==='ar'?'Arabic':undefined}};
  assert.equal(renderToStaticMarkup(createElement(TranslationNote,{item:pending})), '');
  assert.equal(displayHeadline(pending),item.headline);
 }
});

test('measured provider usage returns unused reservations without bypassing the daily limit',async()=>{
 const db=testDatabase();await queueTranslations(db,[item],at);
 const AI={async run(_model:string,input:Record<string,any>){const data=JSON.parse(input.messages[1].content);return {usage:{prompt_tokens:100,completion_tokens:100},response:JSON.stringify({items:data.map((r:any)=>({id:r.id,language:'ar',headline:'Fund invests 50 million dollars',summary:''}))})};}};
 assert.equal((await processTranslations(db,{AI},at)).processed,1);
 assert.equal(await db.prepare("SELECT count FROM rate_limits WHERE key='news-translation-budget'").first('count'),9);
});

test('public translation polling reads only requested cached translations and never queues work',async()=>{
 const db=testDatabase();await queueTranslations(db,[item],at);
 const {translationKey}=await import('../worker/translations');const key=await translationKey(item);
 const {default:worker}=await import('../worker/index');
 const env={DB:db,AUTH_MODE:'public',ENVIRONMENT:'production'} as any;
 const response=await worker.fetch(new Request('https://cio.example/api/translations?ids='+key),env,{} as any);
 assert.equal(response.status,200);const data=await response.json() as any;assert.equal(data[key].state,'pending');assert.equal(data[key].key,key);
 assert.equal(await db.prepare('SELECT COUNT(*) count FROM news_translations').first('count'),1);
 assert.equal((await worker.fetch(new Request('https://cio.example/api/translations?ids=bad'),env,{} as any)).status,400);
});


test('a missing or duplicate model result does not discard valid translations',async()=>{
 for (const duplicate of [false,true]) {
  const db=testDatabase(); const other={...item,headline:'صندوق يستثمر 60 مليون دولار'};
  await queueTranslations(db,[item,other],at);
  const AI={async run(_model:string,input:Record<string,any>){
   const data=JSON.parse(input.messages[1].content);
   assert.deepEqual(data.map((r:any)=>r.id),['0','1']);
   const records=data.map((r:any)=>({id:r.id,language:'ar',headline:r.headline.includes('50')?'Fund invests 50 million dollars':'Fund invests 60 million dollars',summary:''}));
   return {response:JSON.stringify({items:duplicate?[...records,records[0]]:[records[0]]})};
  }};
  assert.equal((await processTranslations(db,{AI},at)).processed,1);
  assert.equal(await db.prepare("SELECT COUNT(*) count FROM news_translations WHERE state='pending'").first('count'),1);
 }
});

test('a scheduled translation drain processes multiple batches and stops when idle',async()=>{
 const {drainTranslationQueue}=await import('../worker/translations');
 const db=testDatabase();
 const items=Array.from({length:45},(_,i)=>({...item,headline:'صندوق يستثمر '+(100+i)+' مليون دولار'}));
 await queueTranslations(db,items,new Date(Date.now()-1000).toISOString()); let calls=0;
 const AI={async run(_model:string,input:Record<string,any>){calls++;const rows=JSON.parse(input.messages[1].content);return {response:JSON.stringify({items:rows.map((r:any)=>({id:r.id,language:'ar',headline:'Fund invests '+r.headline.match(/\d+/)[0]+' million dollars',summary:''}))})};}};
 assert.equal((await drainTranslationQueue(db,{AI})).processed,45);
 assert.ok(calls>=2 && calls<=8);
});

test('official same-host English article paths skip AI while explicit language wins',async()=>{
 const {SOURCES}=await import('../worker/providers');
 const source=SOURCES.find(s=>s.reliability==='official'&&s.website);assert.ok(source);
 const base={headline:'Official investment announcement',summary:'',sourceId:source.id,url:new URL('/en/news/investment',source.website).href};
 const db=testDatabase();await queueTranslations(db,[base],at);
 assert.equal(await db.prepare('SELECT count(*) FROM news_translations').first('count(*)'),0);
 await queueTranslations(db,[{...base,originalLanguage:'fr'},{...base,headline:'External article',url:'https://unrelated.example/en/news'}],at);
 assert.equal(await db.prepare('SELECT count(*) FROM news_translations').first('count(*)'),2);
});

test('equivalent Chinese and English number magnitudes preserve numeric evidence',()=>{
 for(const [original,english] of [['用户2100万','21 million users'],['小米开源40亿参数模型Xiaomi-Lens-0','Xiaomi releases a 4 billion parameter model Xiaomi-Lens-0'],['投资2.5亿美元','Investment of 250 million dollars']]) {
  assert.equal(validateTranslation({headline:original,summary:''},{language:'zh',headline:english,summary:''}).state,'ready');
 }
 assert.throws(()=>validateTranslation({headline:'用户2100万',summary:''},{language:'zh',headline:'210 million users',summary:''}),/numeric/);
 assert.throws(()=>validateTranslation({headline:'投资2.5亿美元',summary:''},{language:'zh',headline:'Investment of 25 million dollars',summary:''}),/numeric/);
});

test('numeric HTML character references are text formatting, not financial figures',()=>{
 assert.equal(validateTranslation({headline:'Depuis l&#8217;arrivée: 22 %',summary:''},{language:'fr',headline:'Since arrival: 22%',summary:''}).state,'ready');
 assert.throws(()=>validateTranslation({headline:'&#8377; 50',summary:''},{language:'hi',headline:'INR 500',summary:''}),/numeric/);
});
