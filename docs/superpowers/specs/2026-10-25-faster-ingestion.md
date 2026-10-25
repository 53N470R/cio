# Faster ingestion

User request: make source availability and automatic ingestion much faster. Keep the current public Worker/D1 architecture and free account; no paid service, new credentials, AI or UI redesign.

Choose bounded batches within the existing scheduled Worker. Raise maximum throughput from 2 to 16 oldest-due sources per minute, in four waves of four concurrent fetches. A 100-feed initial sweep then needs at least seven scheduled invocations. Existing 5/10-minute publisher eligibility and Retry-After/backoff remain authoritative, so this is not a promise of seven-minute polling for every provider.

Fetch each wave independently, wait for all its requests to settle, then serialize persistence in chunks of at most 80 articles using the existing deduplication and transaction path. Batch the wave's source-health/log statements in one D1 call. Reuse source state already read for scheduling, including conditional request metadata, to avoid per-source database reads. Keep the global ingestion lease, original source IDs, article limits and public mutation protection.

Cloudflare's current D1 documentation states that a db.batch call counts as one per-invocation query, regardless of statements. Correct the SQLite budget model to reflect that documented API limit while preserving transaction rollback. Test full 16-source/640-article invocations below 50 calls, out-of-order duplicate coverage, failed/slow providers, conditional requests, backoff and seven-cycle source rotation. Four-wave worst-case fetch time is approximately 97 seconds with current two 12-second attempts; renew the 120-second lease before persistence chunks and health batches, and verify no early release.

Alternatives considered: raising the existing per-feed SQL path alone leaves unnecessary database calls and round trips; paid queues or additional services add account setup and operational scope. Bounded fetching plus existing atomic persistence is the smallest practical architecture-preserving change. Actual CPU, provider availability and daily free quotas remain production constraints; verify successful scheduled batches after deployment and tune down if resource errors occur.
