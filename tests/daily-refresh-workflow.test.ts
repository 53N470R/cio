import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('production ingestion has one daily trigger at 09:00 IST and retains its workload guard',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/news-refresh.yml',import.meta.url),'utf8');
 const schedules=[...workflow.matchAll(/cron:\s*'([^']+)'/g)].map(m=>m[1]);
 assert.deepEqual(schedules,['30 3 * * *']);
 const local=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date('2026-11-01T03:30:00Z'));
 assert.equal(local,'09:00');
 assert.match(workflow,/timeout-minutes: 43/);
 assert.ok(43*31<=1500,'scheduled runner ceiling must stay below the agreed free-minute budget');
 assert.match(workflow,/CIO_INGESTION_ENABLED == 'true'/);
});
