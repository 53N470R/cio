import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {SOURCES,SOURCE_BY_ID} from '../worker/providers';
import {ARCHIVE_SOURCES,ARCHIVE_SOURCE_BY_ID} from './helpers/archive-catalogue';
const read=async(path:string)=>JSON.parse(await readFile(new URL('../'+path,import.meta.url),'utf8'));
test('global inventory has one real dated proof per added domain and retains the existing catalogue',async()=>{
 const evidence=await read('docs/source-evidence/2026-10-26-global-catalogue.json');
 const SOURCES=ARCHIVE_SOURCES,SOURCE_BY_ID=ARCHIVE_SOURCE_BY_ID;
 assert.equal(new Set(SOURCES.map(s=>s.publisherId)).size,evidence.activePublishers);
 assert.equal(SOURCES.length,evidence.activeFeeds);
 const manifest=await read('worker/catalogue-manifest.json');
 const active=await import('../worker/providers');
 assert.equal(createHash('sha256').update(JSON.stringify({registrationVersion:3,sources:active.SOURCES})).digest('hex'),manifest.revision,'Active runtime reconstruction must preserve canonical order and values');
 assert.ok(evidence.activePublishers>48000&&evidence.activePublishers<50000);
 assert.equal(evidence.targetAchieved,false);
 assert.equal(evidence.basePublishers+evidence.addedPublishers,evidence.activePublishers);
 const domains=new Set(),fingerprints=new Set();let count=0;
 for(const path of evidence.proofFiles){
  const proofs=await read('docs/source-evidence/'+path);
  for(const proof of proofs){
   const source=SOURCE_BY_ID.get(proof.id);assert.ok(source,proof.id);
   assert.equal(source.url,proof.url);assert.equal(source.publisherId,proof.publisherId);
   assert.equal(proof.status,200);assert.ok(proof.datedItems>=2&&proof.usableItems>=proof.datedItems);
   assert.ok(proof.bytes>0&&proof.bytes<=1500000);
   assert.ok(proof.headlines.length>=2);assert.ok(Number.isFinite(Date.parse(proof.checkedAt)));
   assert.equal(source.investmentOnly,true);assert.equal(source.excerptMaxCharacters,0);assert.equal(source.directHeadlineLink,true);
   assert.equal(source.intervalSeconds,21600);assert.equal(source.reliability,'editorial');
   assert.ok(!domains.has(proof.publisherDomain));assert.ok(!fingerprints.has(proof.fingerprint));
   domains.add(proof.publisherDomain);fingerprints.add(proof.fingerprint);count++;
  }
 }
 assert.equal(count,evidence.addedPublishers);
 assert.equal(evidence.passingCandidates,evidence.addedPublishers+evidence.rejectedCandidates);
 assert.equal(SOURCE_BY_ID.get('admo-economy')?.publisherId,SOURCE_BY_ID.get('admo-energy')?.publisherId);
});
test('complete directory metadata is downloadable in bounded licensed shards matching the running allowlist',async()=>{
 const index=await read('public/source-directory/index.json');
 assert.equal(index.license,'ODbL-1.0');assert.equal(index.feeds,SOURCES.length);
 assert.equal(index.publishers,new Set(SOURCES.map(s=>s.publisherId)).size);
 assert.ok(index.attribution.includes('InfoBubble')&&index.attribution.includes('GDELT'));
 const ids=new Set();let count=0;
 for(const shard of index.files){
  const raw=await readFile(new URL('../public/source-directory/'+shard.path,import.meta.url),'utf8');
  assert.ok(Buffer.byteLength(raw)<25000000);assert.equal(createHash('sha256').update(raw).digest('hex'),shard.sha256);
  const rows=JSON.parse(raw);assert.equal(rows.length,shard.count);
  for(const source of rows){const expected=SOURCE_BY_ID.get(source.id);assert.ok(expected);assert.deepEqual(source,expected);assert.ok(!ids.has(source.id));ids.add(source.id);count++;}
 }
 assert.equal(count,SOURCES.length);
 const notice=await readFile(new URL('../public/source-directory/ATTRIBUTION.txt',import.meta.url),'utf8');
 assert.match(notice,/ODbL/);assert.match(notice,/Tranco/);assert.match(notice,/Majestic/);assert.match(notice,/publisher content/i);
});
