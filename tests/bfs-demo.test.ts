import test from 'node:test';
import assert from 'node:assert/strict';
import {demoArticles, discoverRelatedNews} from '../src/pages/related-news-bfs';

test('Nvidia demo uses sourced collected articles and no Chiron fixtures',()=>{
 assert.match(demoArticles[0].title,/Nvidia and other AI stocks/);
 assert.ok(demoArticles.every(a=>a.url.startsWith('https://')&&a.sourceName));
 assert.ok(!JSON.stringify(demoArticles).includes('Chiron'));
});
test('queue snapshots follow FIFO, avoid repeat visits, and preserve shortest hop costs',()=>{
 const trace=discoverRelatedNews(demoArticles[0].id);
 assert.equal(trace[0].node,'article:'+demoArticles[0].id);
 assert.deepEqual(trace[0].queue,['entity:NVIDIA']);
 assert.equal(new Set(trace.map(n=>n.node)).size,trace.length);
 for(let i=1;i<trace.length;i++)assert.equal(trace[i].node,trace[i-1].queue?.[0]);
 assert.ok(trace.filter(n=>n.node.startsWith('article:')&&n.distance>0).every(n=>n.distance===2));
 assert.deepEqual(trace.at(-1)?.queue,[]);
 assert.ok(discoverRelatedNews(demoArticles[0].id,1).every(n=>n.distance<=1));
});
