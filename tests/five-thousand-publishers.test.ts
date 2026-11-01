import test from 'node:test';
import assert from 'node:assert/strict';
import evidence from '../docs/source-evidence/2026-10-26-five-thousand.json';
import { ARCHIVE_SOURCES as SOURCES } from './helpers/archive-catalogue';
import { queryClient } from '../src/api';

test('the original 5000 publishers retain distinct identities and dated feed proofs', () => {
  assert.ok(new Set(SOURCES.map(s=>s.publisherId)).size>=5000);
  assert.equal(new Set(SOURCES.map(s=>s.url)).size,SOURCES.length);
  assert.equal(evidence.basePublishers - evidence.retiredSources.length + evidence.verifiedSources.length + evidence.institutionSources.length,5000);
  assert.equal(evidence.existingChecks.length,2581);
  const domains=new Set<string>();
  for(const proof of evidence.verifiedSources){
    const s=SOURCES.find(s=>s.id===proof.id)!;
    assert.ok(s);assert.equal(s.url,proof.url);assert.equal(s.publisherId,proof.publisherId);
    assert.equal(proof.status,200);assert.ok(proof.datedItems>=2);assert.ok(proof.bytes>0&&proof.bytes<=1500000);
    assert.equal(s.intervalSeconds,21600);assert.equal(s.excerptMaxCharacters,0);assert.equal(s.directHeadlineLink,true);
    assert.equal(s.reliability,'editorial');
    assert.ok(!domains.has(s.publisherId));domains.add(s.publisherId);
  }
});

test('all feed intervals and browser research polling use six hours', () => {
  assert.ok(SOURCES.every(s=>s.intervalSeconds===21600));
  assert.equal(queryClient.getDefaultOptions().queries?.refetchInterval,21600000);
  assert.equal(queryClient.getDefaultOptions().queries?.staleTime,21600000);
});
