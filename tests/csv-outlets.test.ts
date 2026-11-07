import {SOURCE_BY_ID} from "../worker/providers";
import test from "node:test";
import assert from "node:assert/strict";
import evidence from "../docs/source-evidence/2026-10-26-csv-outlets.json";
import directory from "../shared/middle-east-publishers.json";
import { ARCHIVE_SOURCES as SOURCES } from './helpers/archive-catalogue';

test("both CSV inventories are accounted for without claiming the unachieved 50000 target", () => {
  assert.deepEqual(evidence.inputFiles.map(input => input.rows), [373, 871]);
  assert.equal(evidence.outlets.length, evidence.inputUniqueDomains);
  assert.equal(new Set(evidence.outlets.map(outlet => outlet.inputHost)).size, evidence.inputUniqueDomains);
  assert.equal(evidence.requestedTargetPublishers, 50000);
  assert.equal(evidence.targetAchieved, false);
  assert.ok(new Set(SOURCES.map(source => source.publisherId)).size >= evidence.activePublishers);
  assert.ok(SOURCES.length >= evidence.activeFeeds);
  assert.equal(evidence.activePublishers, evidence.basePublishers + evidence.addedPublishers);
  for (const outlet of evidence.outlets) {
    const row = directory.find(row => row.website === outlet.website);
    assert.ok(row, outlet.domain);
    for (const id of row.sourceIds) assert.ok(SOURCES.some(source => source.id === id) || SOURCE_BY_ID.has(id));
    if (!row.sourceIds.length) assert.ok(row.reason);
  }
});

test("only dated distinct parser-verified CSV feeds are activated on the six-hour schedule", () => {
  assert.equal(evidence.verifiedSources.length, evidence.addedPublishers);
  assert.equal(new Set(evidence.verifiedSources.map(proof => proof.fingerprint)).size, evidence.addedPublishers);
  for (const proof of evidence.verifiedSources) {
    const source = SOURCES.find(source => source.id === proof.id)!;
    assert.ok(source, proof.id);
    assert.equal(source.url, proof.url);
    assert.equal(source.publisherId, proof.publisherId);
    assert.equal(proof.status, 200);
    assert.ok(proof.datedItems >= 2);
    assert.ok(proof.bytes > 0 && proof.bytes <= 1_500_000);
    assert.equal(source.intervalSeconds, 21600);
    assert.equal(source.directHeadlineLink, true);
    assert.equal(source.excerptMaxCharacters, 0);
  }
});
