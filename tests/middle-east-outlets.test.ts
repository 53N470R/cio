import test from 'node:test';
import assert from 'node:assert/strict';
import directory from '../shared/middle-east-publishers-archive.json';
import csvEvidence from '../docs/source-evidence/2026-10-26-csv-outlets.json';
import latest from '../docs/source-evidence/2026-10-26-five-thousand.json';
import evidence from '../docs/source-evidence/2026-10-26-middle-east.json';
import { ARCHIVE_SOURCES as SOURCES } from './helpers/archive-catalogue';

test('all requested rows have explicit connection outcomes without reference inflation', () => {
  assert.equal(directory.length, csvEvidence.requestedDirectoryEntries);
  assert.equal(new Set(directory.map(p => p.number)).size, csvEvidence.requestedDirectoryEntries);
  const active = new Map(SOURCES.map(s => [s.id, s]));
  for (const publisher of directory) {
    assert.equal(new URL(publisher.website).protocol, 'https:');
    assert.ok(publisher.status.length);
    for (const id of publisher.sourceIds) assert.ok(active.has(id), id);
    if (!publisher.sourceIds.length) assert.ok(publisher.reason.length);
  }
});

test('new Middle East feeds have real current parser evidence, editorial reliability and headline-only storage', () => {
  assert.ok(evidence.verifiedSources.length > 0);
  for (const proof of evidence.verifiedSources) {
    const source = SOURCES.find(s => s.id === proof.id)!;
    if (!source && latest.retiredSources.some(s=>s.id===proof.id)) continue;
    assert.ok(source, proof.id);
    assert.equal(source.url, proof.url);
    assert.equal(source.publisherId, proof.publisherId);
    assert.equal(proof.status, 200);
    assert.ok(proof.datedItems >= 2);
    assert.ok(proof.bytes > 0 && proof.bytes <= 1_500_000);
    assert.equal(source.excerptMaxCharacters, 0);
    assert.equal(source.directHeadlineLink, true);
    assert.equal(source.reliability, 'editorial');
  }
});
