# Production readiness extension — 16 October 2026

Architecture and Phase 1 workflows are preserved. Phase 2 AI has not started. No push, deployment, account change or remote migration was performed.

## Completed

- Production preflight gates deploy and remote migration commands on real D1/Access configuration, protected assets and minute Cron. Preview URLs disabled. Signed Access identity acceptance and rejection tests cover audience, expiry and missing expiration.
- Additive migration 0002 adds capital-window, ingestion-run and rate-limit indexes. All migrations run in fresh SQLite tests; upgrade test preserves existing preferences, watch terms and ingestion history. Applied 0002 to the existing local D1 successfully.
- Source definitions are registered in one conditional set-based upsert rather than one write per feed per request. Extreme Retry-After values are bounded to seven days. The scheduled handler is tested through its waitUntil completion.
- Five newly verified RSS adapters: ADMO Economy/Energy, RBI, NSE corporate announcements and Business Standard ANI releases. All nine news feeds returned HTTP 200 with usable parsed records. [Evidence and direct sovereign coverage gaps](source-evidence/README.md).
- Conservative cross-source deal matching keeps evidence and stable canonical IDs, suppresses repeated notifications and capital totals, and serializes matching/writes across concurrent feed arrivals. Named parties, matching value/currency/status/category and a 72-hour publication window are required for supported formats. Candidate search is bounded; ambiguous coverage and pre-existing historical duplicates can remain separate.
- EIA WTI daily spot history is available in the existing chart, including event annotations and the latest two years via custom date range. Six-hour cache, stale fallback, missing sessions and negative prices are handled without invented values.

## Verification

- 42 automated unit/integration tests passed, including real SQLite persistence, new-source timezone handling, cross-source and simultaneous-arrival deduplication, Access, migration upgrades, scheduled execution, 50-query ingestion budget and EIA cache/outage behavior.
- Browser checks: three existing workflows passed on the initial run; the fourth exposed a stale exact-name selector once GCC unread badges appeared. After correcting that test selector, the focused FX/WTI, mobile navigation and overflow check passed (including real EIA response provenance). No UI behavior change was needed.
- One production build passed, including TypeScript checking. Wrangler deployment dry-run passed without upload.
- `production:check` intentionally fails on the three remaining placeholders: D1 ID, Access team domain and Access audience. This is a configuration blocker, not a deployed security verification.
- Live local Worker WTI endpoint returned ten October observations with EIA provenance and no stale/error flag.

## Account-side steps, requiring authorization

1. Create/select the production D1 database and set its ID. Configure a hostname and a Cloudflare Access self-hosted application/policy restricted to approved identities; set the team domain, audience and monitored feed contact.
2. Run `npm run production:check`. Back up an existing production database, then run `npm run db:production` to apply both versioned migrations.
3. Deploy with `npm run deploy`, then verify Access login and rejection, hostname routing, one actual remote Cron run and source health. Provider intervals are five or ten minutes; minute Cron does not mean each source publishes/updates every minute.
4. Measure real Worker CPU and D1 reads/writes/storage before promising free-tier operation. Establish history retention/backups. Real remote Access policies, remote migrations and sustained Cron/CPU operation remain unverified.
