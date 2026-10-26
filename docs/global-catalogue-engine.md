# Global catalogue ingestion engine

The catalogue is still 9,810 configured publisher identities / 10,096 feed endpoints in this engine release. Data expansion follows after this version is serving production, so an older Worker cannot overwrite the expanded catalogue during rollout.

## Registration and delivery

`npm run build` prepares a content hash, monotonically increasing catalogue generation, bounded registration chunks and the requested-outlet ID index. Commit the generated manifest with catalogue changes. Rebuilding unchanged data preserves its generation. A deliberate rollback must generate a newer generation; do not deploy an old manifest to reactivate old definitions.

The Worker stages at most four chunks per registration step (250 definitions and a target 180 KB per chunk, hard limit 256 KB). Additive schema is created idempotently on an existing Turso database; migrations 0005 and 0006 provide the same schema for clean/local installations. Readers keep existing news while registration is preparing. Activation checks all chunk hashes/counts and atomically switches the definitions and generation. Existing fetch timestamps, errors, validators, backoff and independent probe results survive. Concurrent retries are idempotent; older engine generations cannot reactivate after a newer one. Old source rows and staging snapshots remain retained, requiring an operator retention policy as releases accumulate.

The dashboard uses compact counts. `/api/sources?limit=60&status=failed` returns one bounded page, with an opaque `nextCursor`; status is filtered before paging. Limits are 1–100, cursors are revision/filter-bound, and a stale cursor returns 409. Requested publishers/institutions use a separate bounded ID query. The Sources page replaces each page of 60 cards rather than accumulating the catalogue. Unparameterized legacy source responses are rejected above 12,000 feeds; compact health/dashboard responses remain available.

## Scheduled work and content

No AI or active chat is required. News remains eligible every six hours at 00:00, 06:00, 12:00 and 18:00 IST. The coordinator invokes at most 30 sequential ten-feed news batches per tick; each child permits six concurrent external connections, then serializes persistence. The batch size reserves headroom within the tested 50-external-request envelope, including database HTTP and provider retry requests. This is a theoretical maximum of 300 feeds per tick, not a guarantee of latency. Independent initial reachability checks use bounded twelve-feed jobs and do not claim that news was imported. Backoff and Retry-After still apply. Currency remains daily at 06:00 IST.

Initial fetches, failures and recoveries produce diagnostic log rows. Routine successes update source health without redundant fetch-log rows; lease renewals are throttled. Broad global feeds marked `investmentOnly` persist only articles matching the existing deterministic investment categories, including literal international capital-flow vocabulary. Other feed items still contribute to real feed-health counts. This does not infer translations, amounts, counterparties or verified transactions. Existing specialist feeds retain their article policies.

RSS and Atom are supported. Explicit Google News sitemap entries are also accepted when they carry the news namespace, a headline, valid publication date and article URL. Ordinary sitemap `lastmod` entries are not treated as news. New broad-feed policies retain headline/date/link metadata only, without full article or image retrieval.

## Validation and limits

The engine release passes 134 Node tests, including real SQLite/libSQL semantics, atomic generation activation, retries, health preservation, stale cursors, status pagination, scheduled request headroom, investment filtering and news sitemap rejection. A headless Brave check verifies compact dashboard delivery, 60-card page replacement, filter reset, visible failures and the retained 872-outlet directory. A production build and Wrangler dry run are required before publication.

These changes remove whole-catalogue registration payloads and browser detail downloads. They do not establish that 50,000 publishers can complete a full news cycle within six hours on current free quotas. Database storage/writes, Worker CPU/startup/memory, provider restrictions and network latency remain finite. Setup verification does not become production availability: new sources remain pending until the deployed Worker performs a successful check. No paid resources, authentication changes or AI features are introduced.

## Expanded catalogue follow-up

Generation 2 adds 39,136 publisher identities for 48,946 identities / 49,232 feeds. Canonical JSON shards retain complete metadata. The build generates compact runtime tuples with shared policy and discovery strings; reconstruction preserves the exact canonical hash and registration order. Complete metadata remains downloadable under ODbL-1.0. Ready summaries aggregate status in SQL and transfer one row, while the staging fallback preserves valid old health and counts missing new definitions as pending. The expanded catalogue passed all 137 tests; after runtime packing, ten relevant registration/count/export/request-budget tests passed again. The production build, Wrangler dry run and Brave pagination check passed. Local workerd served the full activated catalogue and bounded pages; these are local measurements, not sustained remote throughput proof.
