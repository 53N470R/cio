# 5,000 publishers: six-hour news operation

The active catalogue has **5,000 distinct publisher/institution identifiers across 5,286 endpoints**. Compared with the previous 2,295-publisher version, this adds 2,706 editorial publishers and one official institution (Kuwait Investment Authority), and retires two publishers whose feeds returned HTTP 403 from Cloudflare. The net increase is 2,705 publishers. Retired records and their historical articles remain in the database; they do not inflate active availability.

## Verification and limits

All 2,581 previous endpoints were checked again: 2,559 passed the setup-host parser check; 22 returned errors, access refusals or timeouts. Production separately showed 2,579 working feeds and two blocked feeds at the pre-expansion check. Host-specific results differ and are preserved as observations rather than overwritten with invented success. The two production-blocked Middle East feeds (Karar and News Yemen) now remain reference entries.

The expansion checked 4,919 candidate publisher domains. Successful additions have at least two dated articles from the last 120 days, production RSS/Atom parser acceptance, predominantly publisher-owned article links, unique publisher names/endpoints and distinct feed fingerprints. Previously retired endpoint hosts and access-refused feeds were excluded. Exact source proofs and baseline errors are in [the evidence file](source-evidence/2026-10-26-five-thousand.json). KIA's official, lower-volume feed contains current and historical dated announcements and has separate institutional evidence.

These checks establish a feed worked from the setup host at a dated moment. New feeds must still succeed from Cloudflare; Sources reports actual connected, failed and pending states. A publisher can block requests, discontinue a feed or publish no new items. Public RSS endpoints do not guarantee unrestricted republication rights. New sources retain headlines, dates and original links only; no article bodies or excerpts are retained. A source connection does not manufacture an investment event. Existing English-focused extraction does not provide comprehensive native-language interpretation.

## Automatic operation without AI

Cloudflare's minutely Cron advances a bounded queue of due feeds using signed Worker self-calls. Eligible sources follow six-hour news cycles: **00:00, 06:00, 12:00 and 18:00 IST**. Each feed's next-fetch time enforces at least six hours between normal requests; slow responses can shift actual retrieval later. Sources process in bounded batches and do not all refresh at the same instant. Provider Retry-After and failure backoff can extend the interval.

The browser also refreshes stored research data every six hours while the page is active. New page loads request stored data immediately. Classification, conservative event matching, official-announcement citation matching, storage and retrieval are deterministic TypeScript/SQL. No LLM, AI key, agent session or Codex automation is required after deployment. RSS supplies a bounded recent window (up to 40 items per source per request); this is not a guarantee of every article a publisher produces. Existing explicitly supported history adapters remain bounded.

Currency reference refresh remains daily at **06:00 IST**, using genuine ECB business-day observations. WTI retains its existing independent cache.

## Database and hosting

Catalogue registration atomically provisions the additive `sources_due_revision` index and marks active definitions with their catalogue revision. The scheduler selects only a bounded due batch through that index and retrieves health only for those IDs, rather than reading the whole catalogue for each eight-feed batch. Retired definitions remain untouched and cannot block the active queue. Successful schedules adopt the six-hour interval; failure backoff is preserved. Migration `0003_source_due_index.sql` records the same index for new/local setups; registration also handles an existing production Turso database automatically.

5,286 feeds imply up to **21,144 normal provider checks/day** before retries or history work. Workers Free still has finite request, CPU and subrequest limits, and Turso Free has finite storage and monthly row allowances. Indexed scheduling reduces avoidable catalogue reads; it does not remove account quotas or guarantee end-to-end six-hour completion under every load. No paid plan or overage billing was enabled. Monitor Sources and account metrics before increasing cadence again.

Run `npm run sources:verify > source-checks.json` for repeatable read-only checks, with eight concurrent requests, no redirect following and no automatic retry. Production ingestion independently validates responses every cycle.

## Named institutions and Notes

Sources lists all 17 requested institutions with official reference links, independent connection status and searches across collected reporting. ADIQ is treated as ADQ; “tamesak” as Temasek; FAB, NBD and SNB as First Abu Dhabi Bank, Emirates NBD and Saudi National Bank. Invest AD is identified using its current official website, which describes it as a Mubadala subsidiary. These references do not count as direct feeds unless an actual endpoint is configured. KIA's verified RSS is connected as an official source. Other institutions have no usable public official feed verified or refuse automated access; no guessed endpoints or protection bypasses were introduced.

A single Notes panel appears in the shared application shell on every route. Plain text saves automatically to this browser's local storage, persists across sections/reloads, and synchronizes between tabs on the same origin. Notes are not sent to the public database, an AI service or another user. They do not sync across devices or unrelated website origins. Storage failures are shown without discarding the current text. Notes support up to 50,000 characters.

Bootstrap throughput was subsequently increased from four to eight parallel fetches and from six to eight feeds per child invocation. Event persistence remains serialized in 80-record chunks under the global lease. A full eight-feed fixture (320 distinct articles) checks combined provider/database call headroom, including one bounded transport retry per provider. This raises the per-tick ceiling to 240 source checks; network and persistence latency prevent an instantaneous catalogue sweep. No source is marked available until a genuine successful production fetch.

## Fast first-pass checks and failed feeds

A separate signed, private first-pass job checks previously unattempted feeds without waiting for investment deduplication or article persistence. Each child claims four feeds atomically with a two-minute recovery deadline, performs real bounded fetches and RSS/Atom (or supported public-history) parser checks, then stores dated connection evidence. It does not invent articles/events, set news-import timestamps or alter conditional request validators. Already attempted feeds are not needlessly rechecked. The coordinator allows two child jobs concurrently, at most twenty check jobs per tick, alongside the existing bounded news sweep. This is bounded concurrency, not 5,000 simultaneous requests.

Availability uses the latest actual connection check or news attempt, whichever is newer. A successfully checked feed awaiting ingestion is labelled **Feed reachable · news pending**, with a separate **News last imported** date. A newer import failure supersedes an older successful probe. Probe errors remain visible and provider backoff is respected; an HTTP 429 check cannot cause immediate news ingestion to ignore Retry-After. No access protection is bypassed.

The Sources page opens with **Failed only**, showing exact current errors; its selector also offers all, available and unchecked feeds. Source counters refresh stored status every minute while unchecked publishers remain, then return to six-hour client polling. Edge caching may add up to a minute of display delay. This does not increase normal six-hour news polling or daily currency polling. Additive migration `0004_feed_probe_index.sql` records the same due-check index provisioned during atomic catalogue registration. Concurrent redundant registration preserves completed probe metadata.
