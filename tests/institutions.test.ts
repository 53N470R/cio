import test from 'node:test';
import assert from 'node:assert/strict';
import directory from '../shared/institution-publishers.json';
import { ARCHIVE_SOURCES as SOURCES } from './helpers/archive-catalogue';
import { parseFeed, extractEvent } from '../worker/intelligence';

test('all seventeen institutions have distinct references and only verified official feeds count', () => {
  assert.equal(directory.length,17);assert.equal(new Set(directory.map(s=>s.domain)).size,17);
  for(const institution of directory){
    assert.ok(institution.query);assert.equal(new URL(institution.website).protocol,'https:');
    for(const id of institution.sourceIds)assert.equal(SOURCES.find(s=>s.id===id)?.reliability,'official');
    if(!institution.sourceIds.length)assert.ok(institution.reason);
  }
});

test('authority names classify sovereign capital without treating Kia Motors as a sovereign investor', async () => {
  for(const [headline,sovereign] of [
    ['Kuwait Investment Authority commits USD 1 billion to Atlas',true],
    ['Oman Investment Authority commits USD 1 billion to Atlas',true],
    ['Emirates Investment Authority commits USD 1 billion to Atlas',true],
    ['Kia Motors invests USD 1 billion in a factory',false],
  ] as const){
    const [a]=await parseFeed(`<rss><channel><item><title>${headline}</title><link>https://example.org/deal</link><pubDate>Mon, 26 Oct 2026 01:00:00 GMT</pubDate></item></channel></rss>`,{id:'test',name:'Reporting'},'2026-10-26T02:00:00Z');
    const e=extractEvent(a)!;assert.equal(e.domains.includes('sovereign-wealth'),sovereign,headline);
  }
});
