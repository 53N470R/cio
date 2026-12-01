import {ensureTranslationSchema} from "../worker/translations";
import { appendFile } from 'node:fs/promises';
import { ingest } from '../worker/ingestion';
import { databaseFor } from '../worker/database';
import { Store } from '../worker/store';
import { marketSeries } from '../worker/market';
import { MeteredDatabase } from './ingestion-budget';
import { SOURCES, SOURCE_BY_ID } from '../worker/providers';
import activeSelection from '../worker/active-sources.json';
import type { Env } from '../shared/types';

// Core verified investment feeds and explicitly requested outlets get the first
// turn each day; the global directory still advances through its due queue.
export function dailyPrioritySources(): string[] {
  const priority=new Set(activeSelection.prioritySourceIds);
  return SOURCES.filter(source=>priority.has(source.id)).map(source=>source.id);
}

// Node performs feed XML parsing/classification; Cloudflare serves stored data.
// Bound work, leave unfinished sources due, and never clear last good data.
export async function refreshWithinBudget(env: Env, maxMs = 40 * 60_000, sourceIds?: string[]) {
  const end = Date.now() + Math.min(Math.max(0, maxMs), 40 * 60_000);
  let stopped = false;
  const stop = () => { stopped = true; };
  process.once('SIGTERM', stop); process.once('SIGINT', stop);
  const total = { checked: 0, articles: 0, events: 0, failures: 0, batches: 0, budgetReached: false };
  const db = new MeteredDatabase(databaseFor(env));
  const store = new Store(db, true);
  const budgetReached = () => stopped || Date.now() >= end || db.changes >= 60000 || db.calls >= 4000;
  try {
    // Idempotent additive performance migration before scheduled cleanup work.
    await db.batch([
      db.prepare("CREATE INDEX IF NOT EXISTS sources_pending_probe ON sources(json_extract(definition,'$._catalogueRevision'),COALESCE(json_extract(definition,'$._probeAfter'),''),id) WHERE last_attempt IS NULL AND json_extract(definition,'$._probeAt') IS NULL"),
      db.prepare('DROP INDEX IF EXISTS sources_probe_due'),
      db.prepare('CREATE INDEX IF NOT EXISTS fetches_expiry ON source_fetches(fetched_at,id)'),
      db.prepare('CREATE INDEX IF NOT EXISTS ingestion_runs_completed ON ingestion_runs(completed_at DESC)'),
      db.prepare('CREATE INDEX IF NOT EXISTS events_effective_time ON events(COALESCE(published_at,detected_at) DESC)'),
    ]);
    if (env.TRANSLATION_ENABLED === 'true') await ensureTranslationSchema(db);
    // marketSeries retains its 24-hour stored-data freshness guard.
    await Promise.all(['USD', 'INR'].map(currency => marketSeries(store, currency, '1900-01-01', new Date().toISOString().slice(0,10))));
    const priority = sourceIds ? [] : dailyPrioritySources();
    let priorityOffset = 0;
    while (!budgetReached()) {
      const priorityChunk = priority.slice(priorityOffset, priorityOffset + 96);
      const selectedIds = sourceIds ?? (priorityChunk.length ? priorityChunk : undefined);
      const batch = await ingest(env, fetch, new Date().toISOString(), 96, {
        concurrency: 32, shouldStop: budgetReached, database: db, sourceIds: selectedIds,
      });
      total.batches++; total.checked += batch.checked;
      total.articles += batch.newArticles; total.events += batch.newEvents; total.failures += batch.failures;
      console.log(JSON.stringify({ batch: total.batches, checked: batch.checked, events: batch.newEvents, failures: batch.failures }));
      if ('preparing' in batch && batch.preparing) continue;
      if (batch.skipped) {
        await new Promise(resolve => setTimeout(resolve, 5000));
        continue;
      }
      if (sourceIds) break;
      if (selectedIds) { priorityOffset += selectedIds.length; continue; }
      if (batch.checked === 0) break;
    }
    if (!total.checked && budgetReached()) throw Error("No ingestion progress within budget");
    total.budgetReached = budgetReached();
    return { ...total, databaseCalls: db.calls, changedRows: db.changes };
  } finally {
    process.removeListener('SIGTERM', stop); process.removeListener('SIGINT', stop);
  }
}
if (process.argv[1]?.endsWith('scheduled-ingestion.ts')) {
  const env = {
    DATABASE_PROVIDER: 'turso', ENVIRONMENT: 'production', AUTH_MODE: 'public', TRANSLATION_ENABLED: 'false',
    TURSO_DATABASE_URL: process.env.TURSO_DATABASE_URL,
    TURSO_AUTH_TOKEN: process.env.TURSO_AUTH_TOKEN,
    FEED_CONTACT: 'https://cio.strr.tech',
  } as Env;
  try {
    if (!env.TURSO_AUTH_TOKEN) throw Error('Missing ingestion credential');
    const sourceIds = process.env.CIO_SOURCE_IDS?.trim() ? process.env.CIO_SOURCE_IDS.split(',').map(id => id.trim()) : undefined;
    if (sourceIds && sourceIds.length > 20) throw Error('Manual source selection exceeds budget');
    const summary = await refreshWithinBudget(env, undefined, sourceIds);
    console.log(JSON.stringify(summary));
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,
      `## News refresh\n\nChecked: ${summary.checked}; new articles: ${summary.articles}; events: ${summary.events}; source failures: ${summary.failures}.\n\n${summary.budgetReached ? 'Free run budget reached. Unprocessed sources remain due; stored news stays available.' : 'Run completed.'}\n`);
  } catch {
    // SQL/client exceptions can contain requests. Never print credential-bearing errors.
    console.error('News refresh failed. Existing saved news is retained. Check database access and service quotas.');
    process.exitCode = 1;
  }
}
