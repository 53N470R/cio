# 50,000-publisher request: measured status and remaining work

As of 26 October 2026, **5,244 publishers/institutions and 5,530 endpoints** are configured. The requested 50,000 target is **not achieved**. The counters report real configured identities and production fetch results, never directory rows or placeholders.

## Supplied CSVs

`middle_east_additional_outlets.csv` contains 373 rows and `middle_east_master_871_distinct_domains.csv` contains 871 rows. Their union has 871 unique normalized hostnames, representing 865 registered publisher domains before checking organizational ownership; the smaller file is included in the larger inventory. Subdomains are not counted as independent added publishers. These are unverified directories, not working feeds. Input filenames, row counts, SHA-256 hashes, per-outlet discovery outcomes and exact successful feed evidence are retained in [the CSV evidence](source-evidence/2026-10-26-csv-outlets.json).

127 supplied entries matched existing configured publishers after registered-domain matching. Discovery and direct feed validation produced 246 passing candidates; two duplicated previously retired publisher/content identities and were excluded. **244 publishers were added.** Previously dated access refusals and unresolved-feed evidence were retained for already reviewed sites rather than repeatedly requesting them. Missing feeds, HTTP errors and reference-only entries remain excluded from connected totals. All supplied domains appear in the Sources directory, alongside one additional earlier requested domain, for 872 directory entries.

New feeds require actual HTTP 200 responses, production RSS/Atom parser acceptance, at least two dated items in the preceding 120 days, predominantly publisher-owned article links and responses no larger than 1.5 MB. Canonical same-owner redirects are reviewed during setup and the resulting endpoint configured directly. Publisher names, endpoints and article-link fingerprints are deduplicated against retained evidence. Headline, original link and publication metadata are retained; full articles and excerpts are excluded. Publisher restrictions and changing permissions still apply. Setup-host success is not a guarantee that Cloudflare can connect. The independent production checker and Sources error cards show that distinction.

## Automatic operation

The existing Worker cron continues automatically without an AI service or this chat. News follows six-hour eligibility windows at 00:00, 06:00, 12:00 and 18:00 IST. Stored records load independently of fetching. Bounded source batches continue after each window; successful fetches have a minimum six-hour interval. Provider failures respect backoff and Retry-After, so no claim is made that every provider supplies new articles every six hours. Initial feed reachability checks do not pretend news has been imported. Daily currency refresh remains at 06:00 IST under the earlier currency-specific requirement.

## Why 50,000 is not configured yet

There are **44,756 additional verified publisher identities missing**. The existing raw feed directory contains 56,872 endpoint rows but only 29,389 hostnames before publisher ownership deduplication, freshness checks or removing non-news sites. Multiple endpoints, subdomains and duplicate feeds cannot be counted as independent verified publishers. The smaller candidate pool likewise does not establish another 45,000 working publishers. More legitimate primary feed inventories or licensed publisher access are needed; arbitrary endpoint guesses and restricted scraping are not substitutes.

The pre-import 5,286-feed catalogue measured 3,531,314 bytes as compact UTF-8 JSON. At the same metadata density, a tenfold catalogue would be roughly 35.3 MB before runtime objects and API serialization; this is an estimate, not a measured 50,000-source implementation. The current registry is bundled into the Worker and registered atomically in the database. A larger implementation needs bounded registration, paginated health APIs and a measured runtime-memory/startup test before release. This document does not claim those changes have been implemented.

50,000 publishers require at least **200,000 source checks/day**, before extra topic endpoints, failures and retries. At the existing endpoint-to-publisher ratio that is roughly 211,440 checks/day. External fetches are not the same as incoming Worker request allowance. The existing coordinator permits at most 30 eight-feed ingestion batches per tick; its theoretical request count is not a latency or persistence-throughput guarantee. There has been no production 50,000-source load test, so six-hour completion at that scale is unproven.

[Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/) include 128 MB memory, six simultaneously open outgoing connections per invocation, 50 external subrequests and 10 ms CPU on Free. The current documented Worker bundle limit is 64 MiB uncompressed; an obsolete 3 MiB limit is not the blocker. Child invocations and source fetches must be budgeted separately, and shared service-binding connection constraints apply. [Turso Free](https://turso.tech/pricing) has finite 5 GB storage, 500 million monthly row reads and 10 million row writes. Even one status-row write per 200,000 daily checks would be roughly six million monthly writes before article/event persistence, registration, retries or other writes. Actual usage must be measured; no free plan offers inexhaustible capacity.

## Next release gate

1. Obtain and verify enough distinct publisher feeds; retain permission, ownership, language, freshness and failure evidence.
2. Incrementally register source definitions and paginate health delivery before bundling a materially larger registry.
3. Measure fetch CPU, memory, startup, ingestion latency and database usage with a representative disjoint source shard, then establish that a full real cycle completes within six hours on the authorized plan.
4. Only increase the displayed active count after real additions, and retain visible failed/reference states. No paid resources, account changes or fabricated sources are authorized by this implementation.
