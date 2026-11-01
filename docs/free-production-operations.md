# Free production operations — 27 October 2026

Cloudflare serves the website and private notebooks. The daily GitHub Actions workflow performs bounded Node ingestion once enabled. No AI service or paid upgrade is required.

## Handover

1. Store the approved database token in the private repository Actions secret `CIO_INGESTION_TOKEN`. It covers the whole database, including notes; restrict repository maintainers and workflow edits. Never expose it to pull-request workflows or browser code. Turso dashboard tokens cannot be individually revoked.
2. Set repository Actions variable `CIO_INGESTION_ENABLED=true` and manually run `Daily news refresh · 09:00 IST` on main. Verify actual checked-source counts and a successful run.
3. Only after that verification, set production Worker `INGESTION_RUNNER=github` in wrangler.jsonc and publish. This disables Worker ingestion and feed-check routes and its scheduled work; Node retains the global ingestion lease.
4. For rollback, disable the repository variable first, wait for the active job to finish, then restore Cloudflare mode. Avoid two independent schedulers.

The workflow starts daily at 09:00 IST (03:30 UTC), subject to GitHub scheduling delays. It stops after nine minutes of refresh work, 30,000 changed rows or 3,000 logical database calls, at a wave boundary. The entire job has a twelve-minute timeout. These are workload guards, not a measurement of Turso billed rows scanned. Unprocessed feeds remain due. A full 49,232-feed rotation every six hours is not guaranteed.

At one twelve-minute run daily, a 31-day month has at most 372 scheduled runner minutes, excluding manual runs and other repositories. The account Actions paid-overage budget was verified at $0 with usage blocked. Included free minutes are shared and may still be exhausted. GitHub schedules do not provide an uptime SLA.

## Database and availability

Migration 0008 adds indexes for global fetch-log expiry, recent ingestion runs and event time ordering. The Node runner applies these additive indexes idempotently on startup. Expiry cleanup deletes at most 500 indexed rows per batch, replacing an unindexed retained-log scan.

Turso delete protection is enabled. Its dashboard already reports 100% of the free read allowance used; this work cannot reset or bypass that quota. Website availability and private-note writes still depend on database service availability.

Public research responses have a five-minute edge cache and a separate last-success copy for up to 24 hours. On database failure, an available saved copy is returned with `X-CIO-Data-Stale: 1` and a visible saved-research notice. Cache entries may be evicted and differ between edge locations. Private notes and authentication responses are never shared in this cache.

For backup, an authorized owner can use Turso's Download SQLite File control and keep the file encrypted outside GitHub: it contains private notes and authentication records. Test recovery into an isolated database before any production replacement. No restored backup is claimed by this release.

## Three-user security

Existing fixed accounts, salted password hashes, owner checks, secure HttpOnly cookies, CSRF protections and rate limits remain. Profile logout-all revokes only the current user's sessions on every device. There is no signup. The supplied passwords remain unchanged; weak passwords and long-lived sessions remain risks, so this release is not an unconditional security certification.

Provider requests reject IP/local/internal URLs and embedded credentials, retain redirect restrictions, limit body size and cancel stalled streams. This is not a comprehensive DNS-rebinding defense or a guarantee that every external publisher stays safe/available.

## Source catalogue

This reliability release preserves the live catalogue of 48,946 publisher identities / 49,232 endpoints. Candidate source expansion is held separately for further publisher-policy review; no new source availability is claimed by this release.

## Source-status failures

On 1 November, the public summary and paginated sources endpoints both returned HTTP 200. No 17:00 cutoff exists in the application. The latest private Turso quota could not be inspected without renewed account sign-in, so storage exhaustion is unconfirmed. Previous account evidence showed a critical read allowance, rather than confirmed storage exhaustion. The sources page now preserves its last successful list and visibly marks saved status when a later refresh fails. Without any saved data, the error and retry control remain visible.

## Read-budget handover — 1 November 2026

The first GitHub run succeeded: 1,152 feeds checked, 327 new articles, 302 events, 27 source failures; 290 logical database calls and 4,525 changed rows. These are not billed read counts. Production configuration now selects INGESTION_RUNNER=github, disabling all Worker cron database activity and its signed ingestion routes after deployment. The schedule was subsequently changed to one bounded daily run at 09:00 IST.

Migration 0009 indexes only unattempted, unprobed sources so even an empty first-pass queue avoids scanning the full catalogue. The runner applies it idempotently. Storage and existing notes/news are preserved. Daily billed-read usage still needs checking against the monthly allowance; there is no claim of a guaranteed full six-hour catalogue rotation or a hard monthly read cap.

## Daily schedule — 1 November 2026

The GitHub workflow now starts daily at 09:00 IST. The website badge uses the same daily schedule. Feed minimum intervals remain six hours as eligibility/backoff settings, but do not trigger fetching independently; production Worker scheduling is disabled in GitHub mode. The job preserves its nine-minute refresh / twelve-minute total limit, so updating every catalogue source each day is not guaranteed. Existing history is retained. A live events API check on 1 November returned an event fetched on 1 November, so an individual source showing 27 October does not establish a site-wide ingestion stop.

## Targeted source retry

For an overdue individual feed, manually dispatch the daily workflow with the configured source ID in `source_ids` (maximum 20). This checks only selected feeds, respects eligibility/backoff and the shared ingestion lease, and exits after their batch instead of rotating through the catalogue. Input is passed as an environment value, never interpolated into shell code. No new database credential is required.

## Freshness priority

Normal daily runs attempt the original 116 investment feeds, verified availability replacement feeds and explicitly requested source IDs before advancing the global oldest-due queue. This prevents the large never-imported directory from starving core coverage. Priority batches share the existing nine-minute / query / write budget and obey provider backoff; the full directory is still a rotation, not a daily completeness guarantee.
