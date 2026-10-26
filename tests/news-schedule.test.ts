import test from 'node:test';
import assert from 'node:assert/strict';
import { newsRefreshDue, dailyNewsBoundary } from '../worker/news-schedule';

test('six-hour news cycle rolls over at 06:00 IST, including UTC date boundaries', () => {
  assert.equal(dailyNewsBoundary('2026-10-26T00:29:59.000Z'), '2026-10-25T18:30:00.000Z');
  assert.equal(dailyNewsBoundary('2026-10-26T00:30:00.000Z'), '2026-10-26T00:30:00.000Z');
  assert.equal(dailyNewsBoundary('2026-10-26T23:59:00.000Z'), '2026-10-26T18:30:00.000Z');
});

test('news sources run once per six-hour cycle while respecting backoff and unattempted sources', () => {
  const now = '2026-10-26T12:30:00.000Z';
  assert.equal(newsRefreshDue({lastAttempt:'2026-10-26T12:31:00.000Z', nextFetch:'2026-10-26T12:31:00.000Z'}, now), false);
  assert.equal(newsRefreshDue({lastAttempt:'2026-10-26T12:30:00.000Z', nextFetch:'2026-10-26T12:30:00.000Z'}, now), false);
  assert.equal(newsRefreshDue({lastAttempt:'2026-10-25T01:00:00.000Z', nextFetch:'2026-10-25T13:00:00.000Z'}, now), true);
  assert.equal(newsRefreshDue({lastAttempt:'2026-10-25T01:00:00.000Z', nextFetch:'2026-10-27T01:00:00.000Z'}, now), false);
  assert.equal(newsRefreshDue(undefined, now), true);
});
