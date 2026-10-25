# CIO Turso free-tier migration

Authorized scope: move CIO database workload to Turso Free while keeping Cloudflare hosting, domain, public-read-only access, source ingestion, deterministic extraction and existing records. No paid plan. Do not discard the D1 database or switch production to an empty target.

1. Define the small database interface CIO actually uses and implement a libSQL web adapter with parameter binding, first/all/run results and atomic ordered batches. Keep D1/local SQLite compatible. Test parameter safety, JSON1, batch rollback, leases, classification/dedup and retry ambiguity.
2. Select provider explicitly through DATABASE_PROVIDER. Fail closed on missing Turso credentials, never silently fork writes between providers. Adapt preflight for encrypted Turso secret declarations while retaining legacy D1 validation and local D1 development.
3. Add a resumable, idempotent migration/check script for the existing SQL migrations and an exported local D1 SQLite file. Import in dependency order with bounded batches; verify exact table counts and primary identities, foreign keys and schema before enabling production. Preserve D1 as rollback snapshot; no destructive cleanup. Cutover requires ingestion quiescence/export consistency and real account access.
4. Use the official no-card free account. User completes account agreements/login and handles secret entry through provider tooling; credentials must not be printed or committed. Prepare all code before requesting the final required setup/handoff.
5. Run adapter and pipeline tests plus one production build, focused review, publish to authorized main and switch provider only after live data verification. Document any quota/account blocker accurately.

Current blocker: D1 has exhausted the account daily row-read allowance, preventing a reliable complete export until reset or provider-supported export is confirmed. No fabricated rows or empty-database replacement is acceptable.

User subsequently authorized a fresh Turso launch today, preserving D1 and transferring its older history later. Scope now uses idempotent fresh-schema setup; a full snapshot transfer is deferred, with no claim that production history has already been copied.
