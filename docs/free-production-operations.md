# Free production operations — 1 November 2026

Cloudflare serves the public website and three private notebooks. Turso stores the records. A GitHub Actions job performs topic-filtered ingestion, with no AI service or paid upgrade.

## Current configuration

Production Worker INGESTION_RUNNER=github disables its cron database work and signed ingestion routes. The GitHub workflow runs daily at 09:00 IST (03:30 UTC); GitHub may delay a scheduled start. CIO_INGESTION_ENABLED=true enables the job on main. The approved CIO_INGESTION_TOKEN is an encrypted private-repository Actions secret; it covers the database, including notes, and must never be exposed to PR workflows or browser code.

The active list contains 2,677 publisher identities / 2,677 primary feeds, including 973 identified Middle East publishers. 1,736 regional directory references distinguish verified feeds from reference-only outlets. The original 48,946-publisher archive is inactive discovery metadata. See topic-focused-source-catalogue.md for evidence, coverage and limitations.

A run allows forty refresh minutes, a forty-three-minute job ceiling, 60,000 changed rows and 4,000 logical DB calls. Maximum scheduled minutes are 1,333 per 31-day month, excluding manual runs and other repositories. The account's paid Actions overage budget was verified at $0 with usage blocked. Free minutes are shared. Workload counters do not measure Turso billed reads and do not guarantee every feed fits every run.

## Rollout and rollback

Publish the selected definitions, generated manifest/runtime and active directory together. Existing staged registration activates the new revision without deleting source history, articles, events, notes or accounts. Inactive rows retain their former revision and are excluded from source counts and selection. Public cache keys include the catalogue revision to avoid old counts during a release.

Manually dispatch the daily workflow on main to verify real progress. For a small retry, supply up to twenty configured IDs in source_ids; no extra credential is needed. Inputs are passed as environment values, never interpolated into shell code. Global lease ownership prevents concurrent persistence.

To restore Cloudflare ingestion, disable the repository variable first, wait for the active GitHub job to finish, then restore the Worker setting. Avoid simultaneous schedulers. Reverting the catalogue requires a deliberately newer manifest generation; older deployments cannot silently roll the catalogue backwards.

## Database efficiency and availability

Migrations 0008/0009 index fetch-log expiry, recent ingestion runs, effective event time and unprobed sources. Cleanup deletes at most 500 indexed old log rows per batch. The runner applies these performance indexes idempotently and replaces the obsolete source-probe index.

Turso delete protection is enabled. Its monthly read allowance was exhausted before the 1 November reset. A recorded baseline at 04:57:53 UTC showed 127,314,373 reads, 263,652 writes and 722.28 MB storage. Most measured read consumption came from the earlier cleanup/daily-brief scans; do not extrapolate that pre-optimization rate as the new burn rate. Compare counters after at least one full daily refresh. Free limits can still interrupt service.

Public research has a five-minute edge cache and a last-success copy for up to 24 hours. Saved responses carry X-CIO-Data-Stale:1 and a visible notice. Entries can be evicted and differ by edge location. Private notes/authentication never enter the shared cache. Sources retain their previous list with an explicit saved-status notice after a failed refresh. All feeds is the default view; Failed only remains available.

## Notes and recovery

Exactly three fixed users remain, with salted password hashes, owner checks, secure HttpOnly cookies, CSRF defenses and rate limits. Log out all devices revokes only the current account's sessions. No signup or password change was introduced. User-supplied weak passwords and long-lived sessions remain security limitations.

An authorized owner can export SQLite from Turso and store it encrypted outside GitHub; the file contains private notes and authentication records. Test restoration into an isolated database before any production replacement. No successful restored backup or unconditional uptime/security certification is claimed.
