# CIO Turso deployment

Production uses the free libSQL database `cio-atlas` in Mumbai; Cloudflare continues hosting the Worker and cio.strr.tech. `DATABASE_PROVIDER=turso` selects it explicitly. `TURSO_DATABASE_URL` is public configuration; `TURSO_AUTH_TOKEN` is an encrypted Worker secret and must never be committed or logged.

The user authorized launching with fresh ingestion immediately. Existing D1 `atlas` has NOT been deleted or migrated; its older history and any personal state remain there for a later checked transfer. New ingestion and public research use Turso. Switching back to D1 would show the older D1 dataset, not the newly collected Turso records; do not switch casually or run both schedulers as independent writers.

Setup: run `node --env-file=.dev.vars.turso --import tsx scripts/turso-setup.ts` with an ignored local credential file. This initializes the existing two schema migrations idempotently on Turso only and registers the source catalogue. Local `--env local` development continues using D1. No production D1 migration is required.

The adapter uses parameterized SQL, atomic ordered write batches and per-invocation clients. It does not automatically retry writes or silently fall back to another database. Database tokens stay server-side. No private data is put into the public edge cache.

Validation: 78 tests, production build and Wrangler dry-run passed, including real libSQL rollback, JSON-based intelligence persistence, deduplication, leases and idempotent setup. Free-tier allowances remain finite; cache and query improvements are retained. No paid plan enabled.

Refresh policy: publisher feeds and browser polling run every 12 hours. Pages read persisted data without waiting for provider requests. A minute-based eligibility tick dispatches due six-source batches back to back through an authenticated self service binding, avoiding minute-long gaps and protecting each Turso invocation's subrequest budget. Unavailable/restricted providers are reported honestly; initial provider network requests cannot be instantaneous. Older archive pages advance on the same 12-hour cadence.
