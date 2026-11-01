import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchBounded, readBounded } from '../worker/providers';
test('provider transport rejects local, credentialed and non-web destinations before fetch', async()=>{
 let calls=0;const fake=async()=>{calls++;return new Response('ok')};
 for(const url of ['file:///etc/passwd','http://127.0.0.1/','https://169.254.169.254/','https://[::1]/','https://2130706433/','https://10.0.0.1/','https://localhost/','https://secret:password@example.com/','https://foo.internal/','https://example.com:8888/']) await assert.rejects(fetchBounded(url,{},fake,1));
 assert.equal(calls,0);
 assert.equal((await fetchBounded('https://publisher.example/feed',{},fake,1)).status,200);
});
test('bounded body reader cancels a stalled stream and oversized chunks',async()=>{
 let canceled=false;
 const response=new Response(new ReadableStream({pull(){return new Promise(()=>{})},cancel(){canceled=true}}));
 await assert.rejects(readBounded(response,100,20),/time/i);
 assert.equal(canceled,true);
 await assert.rejects(readBounded(new Response('a'.repeat(101)),100),/size/);
});
