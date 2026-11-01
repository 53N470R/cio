import test from "node:test";
import assert from "node:assert/strict";
import evidence from "../docs/source-evidence/2026-10-26-toward-fifty-thousand.json";
import { ARCHIVE_SOURCES as SOURCES } from './helpers/archive-catalogue';

test("expanded catalogue counts verified publishers and explicitly records whether the 50000 target was met", () => {
  const publishers = new Set(SOURCES.map(source => source.publisherId));
  assert.ok(publishers.size>=evidence.activePublishers);
  assert.ok(SOURCES.length>=evidence.activeFeeds);
  assert.equal(evidence.basePublishers+evidence.addedPublishers,evidence.activePublishers);
  assert.equal(evidence.baseFeeds+evidence.addedPublishers,evidence.activeFeeds);
  assert.equal(evidence.verifiedSources.length,evidence.addedPublishers);
  assert.equal(evidence.targetAchieved,evidence.activePublishers>=50000);
  assert.equal(evidence.checkedCandidateDomains,evidence.candidateDomains);
  assert.equal(evidence.passingFeedCandidates+evidence.failedCandidates.length,evidence.checkedCandidateDomains);
  assert.equal(evidence.addedPublishers+evidence.rejectedCandidates.length,evidence.passingFeedCandidates);
});

test("every activated expansion feed has distinct registered ownership and bounded dated parser evidence", () => {
  assert.equal(new Set(evidence.verifiedSources.map(proof=>proof.publisherDomain)).size,evidence.addedPublishers);
  assert.equal(new Set(evidence.verifiedSources.map(proof=>proof.fingerprint)).size,evidence.addedPublishers);
  for(const proof of evidence.verifiedSources){
    const source=SOURCES.find(source=>source.id===proof.id);
    assert.ok(source,proof.id);
    assert.equal(source.publisherId,proof.publisherId);
    assert.equal(source.url,proof.url);
    assert.equal(proof.status,200);
    assert.ok(proof.datedItems>=2 && proof.usableItems>=proof.datedItems);
    assert.ok(proof.bytes>0 && proof.bytes<=1500000);
    assert.equal(source.intervalSeconds,21600);
    assert.equal(source.excerptMaxCharacters,0);
    assert.equal(source.directHeadlineLink,true);
    assert.equal(new URL(source.url).protocol,"https:");
  }
});
