# Specialist coverage and live database limit

## Implemented

116 feeds from 114 distinct publishers/institutions (16 new publishers). Five family-office/family-services sources, four primary VC firms, two private-market managers, and five specialist business/technology/energy publishers. Seven publisher-advertised WordPress metadata collections support dated historical pagination. No full article bodies, login-gated endpoints or paid data are requested.

Sources: Abernathy Group II Family Office, Crestbridge Fiduciary Limited, Pittco Management, Raffles Family Office, Tolleson Wealth Management, HTGF, Version One Ventures, Peak Capital, Panache Ventures, Keensight Capital, New Mountain Capital, Solar Power World, VC Cafe, The Recursive, The Stack and BusinessCloud. Attribution links, verified institution aliases and provenance are in the catalogue/evidence JSON files.

Headline-only retention is used except a brief Crestbridge excerpt under its copying-with-attribution notice. A publicly advertised interface is not treated as an affirmative general content license. Explicitly restricted candidates were excluded. Sources can change access or terms.

## Historical target check

A local SQLite import of the downloaded, dated metadata through the production parser, classifier, persistence and deduplication code produced:

| Section | Observed | Source-supported | Awaiting review |
| --- | ---: | ---: | ---: |
| Family offices | 158 | 144 | 14 |
| Venture capital | 303 | 267 | 36 |
| Private equity | 202 | 141 | 61 |
| Private credit | 2 | 0 | 2 |

This is local verification, not production totals. It includes relevant market research and institutional developments, not only capital transactions. The local sample used 320 of HTGF's 2,531 available bilingual metadata records, filtered to English paths; the scheduled importer continues through the published archive. All history excludes undated records. Other sections remain below the per-section 100/70 target in this historical sample; no records were invented or uncertainty downgraded to reach a target.

Private-credit candidates including Apollo, Golub, Churchill, Deerpath, Main Street and Hercules have explicit reuse restrictions. Alternative Credit Investor restricts copying/commercial reuse and deep linking. Connect Money feeds returned 403 locally, while Connect CRE's RSS invitation conflicts with its automation terms. These were not enabled. Public specialist coverage and permissions remain the main private-credit blocker.

## Production incident observed 2026-10-25

Cloudflare Worker observability reported: account exceeded D1's free-tier daily row-read limit. Public news APIs returned 500 while static assets remained available. This is not evidence that all publishers stopped working or records were deleted. Cloudflare resets the daily allowance at 00:00 UTC (05:30 IST). No billing change was made.

Fixes: skip duplicate scans/writes for already stored URLs, use indexed archive checkpoint lookups, share public research responses in Cloudflare's built-in edge cache for 60 seconds, and return a clear 503/retry time for D1 daily quota exhaustion. Private authenticated data never enters the shared cache. UI source status prioritizes request errors over old source counts. These reduce work but are not a guarantee that arbitrary traffic or unlimited history fits the free daily allowance.

No new D1 migration, external resource or paid service was introduced. The current account-wide quota cannot be restored by deploying code. After reset, scheduled ingestion should register new catalogue entries and resume automatically. Re-check source health and actual dated section totals after archive completion.
