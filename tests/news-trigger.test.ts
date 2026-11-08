import test from 'node:test';
import assert from 'node:assert/strict';
import {isNewsTriggerTime, triggerDailyNews} from '../worker/news-trigger';
const at = Date.parse('2026-11-08T03:30:00Z');
test('dispatch windows are 9 am IST with two bounded retries', () => {
  assert.equal(isNewsTriggerTime(at), true);
  assert.equal(isNewsTriggerTime(at + 600000), true);
  assert.equal(isNewsTriggerTime(at + 1200000), true);
  assert.equal(isNewsTriggerTime(at + 60000), false);
  assert.equal(isNewsTriggerTime(at + 3600000), false);
});
test('no credential or outside window makes no requests', async () => {
  const request = async () => {throw Error('Unexpected request');};
  await triggerDailyNews({}, at, request as typeof fetch);
  await triggerDailyNews({GITHUB_NEWS_TRIGGER_TOKEN:'test'}, at + 60000, request as typeof fetch);
});
test('active runs and successful runs today prevent duplicate dispatch', async () => {
  for (const run of [{created_at:'2026-11-07T03:30:00Z', status:'in_progress', conclusion:null}, {created_at:'2026-11-08T03:31:00Z', status:'completed', conclusion:'success'}]) {
    let calls = 0;
    await triggerDailyNews({GITHUB_NEWS_TRIGGER_TOKEN:'test'}, at, (async () => {
      calls++; return Response.json({workflow_runs:[run]});
    }) as typeof fetch);
    assert.equal(calls, 1);
  }
});
test('yesterday success dispatches only fixed main workflow; failed lookup fails closed', async () => {
  const calls: {url:string; init?:RequestInit}[] = [];
  await triggerDailyNews({GITHUB_NEWS_TRIGGER_TOKEN:'test'}, at, (async (url, init) => {
    calls.push({url:String(url),init});
    return calls.length === 1 ? Response.json({workflow_runs:[{created_at:'2026-11-07T03:30:00Z',status:'completed',conclusion:'success'}]}) : new Response(null,{status:204});
  }) as typeof fetch);
  assert.equal(calls.length,2); assert.equal(calls[1].init?.body, '{"ref":"main"}');
  let failures = 0;
  await triggerDailyNews({GITHUB_NEWS_TRIGGER_TOKEN:'test'}, at, (async () => {failures++;return new Response(null,{status:403});}) as typeof fetch);
  assert.equal(failures,1);
});
