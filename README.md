# CIO Atlas

A private institutional investment research workspace. React + TypeScript + Vite, one Cloudflare Worker, Turso in production with D1 retained for local development/rollback, and deterministic extraction. No Python, Docker, paid LLM or invented live records.

## Current public access

Production now uses `AUTH_MODE=public`: research and charts are available without login. Public access is read-only; personal notifications/watchlists/preferences are empty/default, operational health is private, and all API mutations are refused. Existing private account data is retained. Scheduled ingestion continues independently. The password/Access instructions below describe optional private modes, not the current public setting.

## Previous private login

The `cio` Worker now uses an HTTPS username/password prompt without Zero Trust enrollment. Set `BASIC_AUTH_USERNAME` and `BASIC_AUTH_PASSWORD` as encrypted Worker secrets; use a unique password of at least 20 characters. See [password setup and limitations](docs/password-access.md). Access JWT support remains available, but the earlier dated deployment/audit sections describe the previous Access-only configuration.

## Run locally

Use Node 22.15+ (Node 24 tested) and npm:

```sh
npm ci
npm run db:local
npm run dev
```

Open **http://127.0.0.1:5173** for Vite development or **http://127.0.0.1:8787** for the built app/PWA. `predev` builds the frontend. The local backend persists the same D1 schema as production under `.wrangler/state/`. `dev:poll` centrally invokes ingestion every 60 seconds while the development process runs; no browser is required for ingestion. Local ingestion checks up to 16 feeds per invocation. Production uses small back-to-back batches; publisher eligibility and backoff still apply.

The local launcher supplies Node's public CA trust roots to workerd when no custom trust bundle is configured. This fixes missing-root failures on some macOS setups without disabling TLS verification. The developer-only authentication bypass accepts loopback hosts only, with `ENVIRONMENT=development` and `AUTH_MODE=local`. Do not expose the dev server to a network.

## What works

- Executive/Terminal density, dark/light appearance, collapsible sidebar, mobile navigation, Ctrl/Cmd+K search and timezone display. Preferences persist in D1 and local browser storage.
- Shared domain dashboards, publication-period/search/status/evidence filters, actual SQL statistics, separate disclosed values by purpose/currency/status, activity history, geography and investor observations.
- Stable event IDs, source evidence, confidence/review status, announcement/completion separation, source publication/detection timelines, detail pages and manual extraction-review confirmation.
- Persistent per-user domain unread counts, notification center, mark-read/all, bookmarks and literal watch terms with matched-event counts.
- Deterministic daily brief with original-source links and a bounded selection methodology.
- Authentic ECB EUR/USD and EUR/INR plus EIA WTI spot historical charts: tooltips, range selection, navigator zoom/pan, percentage change, fullscreen, event publication annotations and missing-data states. Recharts is lazy-loaded.
- PWA manifest/icons, versioned service worker, update detection and a generic offline page. Private pages and API results are never stored by the service worker.

## Actual sources

| Adapter | Endpoint / coverage | Minimum interval |
| --- | --- | --- |
| Federal Reserve | [Official all-press RSS](https://www.federalreserve.gov/feeds/press_all.xml) | 6 hours |
| ECB | [Official press RSS](https://www.ecb.europa.eu/rss/press.html) | 6 hours |
| PR Newswire financial services | [Issuer release RSS](https://www.prnewswire.com/rss/financial-services-latest-news/financial-services-latest-news-list.rss) | 6 hours |
| PR Newswire M&A | [Transaction release RSS](https://www.prnewswire.com/rss/financial-services-latest-news/acquisitions-mergers-and-takeovers-list.rss) | 6 hours |
| Abu Dhabi Media Office Economy | [Official RSS](https://www.mediaoffice.abudhabi/en/economy/rss/) | 6 hours |
| Abu Dhabi Media Office Energy | [Official RSS](https://www.mediaoffice.abudhabi/en/energy/rss/) | 6 hours |
| Reserve Bank of India | [Official press RSS](https://rbi.org.in/pressreleases_rss.xml) | 6 hours |
| NSE India corporate announcements | [Exchange RSS](https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml) | Retired: unavailable in production |
| Business Standard ANI releases | [Issuer release RSS](https://www.business-standard.com/rss/content/press-releases-ani-22304.rss) | 6 hours |
| EIA WTI Cushing spot | [Official daily history](https://www.eia.gov/dnav/pet/hist/RWTCd.htm) | 6-hour cache |
| ECB historical reference rates | [Rolling daily FX observations](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml) | 24 hours; daily scheduled refresh |

The initial expansion contained **100 feeds from 98 distinct publishers or institutions**; the current global catalogue has **48,946 publisher identities across 49,232 feeds**. The table above lists the original integrations and market-history services. Added coverage includes central banks (Bank of England, Bank of Japan, Bank of Canada, Bundesbank and others), the BIS, WTO, EIB, ADB, economic statistics, regulators, official UK and Canadian investment/industry/infrastructure announcements, TechCrunch and ESG News. Institutions sharing a syndication platform count separately only when they are distinct organizations; two ADMO feeds and two PR Newswire feeds each count as one publisher.

The complete allowlist is indexed by [worker/source-catalogue-index.json](worker/source-catalogue-index.json): the preserved base catalogue plus bounded global JSON shards, imported through the generated `worker/source-catalogue.ts` module. Each entry has a stable publisher ID, discovery URL, verification time, source type and content policy. The [expansion audit](docs/source-evidence/2026-10-25-expansion.json) records HTTP results, production-parser item/date counts and exclusions. See [source verification and gaps](docs/source-evidence/README.md) for rights and coverage limits. Publisher availability and permissions can change. RSS metadata availability is not a blanket licence for full republication. Canadian government and several other sources have noncommercial-use conditions; review permission before monetizing or reselling this site. ESG News excerpts are capped at 140 characters. The application fetches RSS/Atom and explicitly advertised Google News sitemaps and never retrieves full articles or images.

ADMO supplies indirect sovereign-related coverage. Direct ADIA, Mubadala, ADQ, PIF and QIA feeds remain unavailable; no undocumented endpoint or access bypass was enabled. Existing Indian sources remain RBI, NSE and Business Standard ANI. Additional Indian/Gulf candidates were excluded for restrictive reuse terms, denied access, missing dates or stale feeds. PR Newswire and ANI are issuer statements, not independent confirmation; editorial reporting is labeled separately. NSE unzoned times remain IST.

Source URLs cannot be supplied through public APIs. Add adapters to the allowlist only after checking their actual RSS/Atom output and reuse terms. Redirects are refused: configure verified canonical endpoints explicitly.

## Ingestion and freshness

Production Cron is `* * * * *`. Each news batch takes a database lease, selects up to ten oldest-due providers in production (16 locally), applies provider throttles/ETag/Last-Modified, and performs at most six concurrent requests. Each fetch wave settles before records are persisted in serialized chunks of up to 80 articles, preserving cross-source deduplication. Source health writes are batched; diagnostic logs retain initial attempts, failures and recoveries. Lease renewal is throttled to once per 30 seconds. Transient failures have at most two attempts, with a 12-second timeout and 1.5 MB response limit. Explicit `Retry-After` is honored in scheduling up to seven days, preventing malformed extreme values from breaking run completion. Failure backoff retains valid records. Atomic, set-based writes keep full feeds inside the tested 50-query invocation budget.

The production catalogue contains **48,946 publisher/institution identifiers across 49,232 active feed endpoints**. Distinct publishers are counted separately on the Sources page. Production news uses six-hour cycles at 00:00, 06:00, 12:00 and 18:00 IST. Each eligible feed is attempted once per cycle, with failure backoff still respected. Production processes up to 30 successive ten-feed batches per cron tick (300 feeds), giving a theoretical minimum of 165 ticks for the current catalogue’s initial sweep. Actual provider responses, retries, ingestion writes and invocation limits can make the first sweep substantially longer. Stored news and source definitions load independently of ingestion. Provider outages, retries and backoff can extend detection.

Feeds retain a maximum of 40 records per response. Providers with a higher publication rate may publish and evict records between checks; this is not comprehensive coverage. Startup, downtime, publishing lag, provider outages and throttling can all delay detection beyond 60 seconds. Active client queries refresh every 60 seconds without page reloads. Manual refresh uses the same central pipeline and cannot bypass provider throttles.

Sources show last attempt/success, latest source publication, next eligible fetch and errors. Records show original publication and first retrieval independently. Source-fetch logs retain 30 days. Ingestion-run, event and article history currently require operator retention/backup policy as the dataset grows.

## Accuracy boundaries

- Supported extraction is deterministic and English-oriented. Confidence is a heuristic, not a calibrated probability. Non-English text and complicated roles/values may be missed or require review.
- Capital categories come from the headline. Amounts require an explicit relationship to the action for source-supported aggregation. Ambiguous currencies, multiple figures, snippet-only amounts and uncertain roles are excluded pending review. `$` alone is not silently treated as USD.
- Targets, commitments, financing, fund closings and acquisitions are separate totals. No FX conversion is applied. Multi-domain events count once in capital totals; domain distributions can overlap.
- Source-supported means supported by the feed excerpt, not independently verified. Manual confirmation records a workspace review of the extraction; advanced reviewer roles/audit workflows are not implemented.
- Canonical URLs and normalized identical headlines are deduplicated. Supported cross-source transaction headlines also match named investor/acquirer and recipient/target, capital category, status, exact disclosed amount/currency and publication within 72 hours. Organization aliases cover the five prioritized sovereign funds. Undisclosed acquisitions require matching named parties; ambiguous matches remain separate. All article evidence is retained, including match provenance, while canonical event IDs, bookmarks and read state remain stable. Matching examines up to 500 recent capital candidates plus every exact incoming ID. Older pre-existing duplicates are not destructively rewritten; later milestones and revisions remain separate.
- Unknown announcement, occurrence and completion dates stay unknown. A source's publication date is the chart's fallback anchor and is explicitly labeled.
- FX provides roughly 90 calendar days of EUR-base daily reference context. WTI provides the latest two years of EIA daily Cushing spot observations in USD/barrel. Both preserve actual missing sessions. FX uses a 24-hour cache and independent daily scheduled refresh; WTI retains its six-hour cache. Both retain stale data on provider outages. The EIA adapter validates the published table structure and preserves zero/negative prices; percentage mode is disabled for windows containing nonpositive prices. These are historical context, not private investment returns, futures, live quotes or causal event studies. Brent, gold, equities, Treasuries and OHLC remain unavailable.

See the [production readiness verification](docs/production-readiness-2026-10-16.md) for this increment’s results and remaining account-side steps.

## Verify

```sh
npm test
npm run build
npm run deploy:check
```

With `dev:api` running and real feeds ingested:

```sh
npx playwright install chromium
npm run test:browser
```

Synthetic fixtures appear only in automated tests and in-memory databases. Browser tests use the local real ingested dataset; they do not publish synthetic intelligence. They change local preferences/bookmarks/watch terms as part of verification. Test coverage includes extraction, wrong capital metrics/statuses, deduplication, source failures/retries, query budget, real SQLite persistence, per-user state, auth rejection, FX validity/outages, preferences and browser/PWA behavior. Production deployment, real Access login and continuous remote Cron operation remain unverified.

See the [final classified audit and rollback runbook](docs/final-predeployment-audit.md) before production deployment.

## Deploy to your Cloudflare account

No deployment, account setup, DNS change or service purchase has been performed.

1. Authenticate Wrangler in your account: `npx wrangler login`.
2. Create a D1 database: `npx wrangler d1 create atlas`. Replace the **top-level** `database_id` placeholder in `wrangler.jsonc` with its ID. Keep the local environment separate.
3. Create a Cloudflare Access self-hosted application for the intended hostname/path, restrict it to your approved identities, and copy its application audience. Set top-level `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` and a monitored `FEED_CONTACT` in `wrangler.jsonc`. Do not put secrets in frontend `VITE_` variables. See `.env.example` for the server configuration contract.
4. Run `npm run production:check`; it intentionally fails until the real D1 ID and Access team/audience are configured. Then apply both versioned production migrations with `npm run db:production`. Migration 0002 adds indexes without rebuilding tables; back up the existing database before account-side migration.
5. Run `npm test`, `npm run build`, and `npm run deploy:check`, then deploy with `npm run deploy`. Configure the custom hostname and Access policy in your account. The Worker rejects every application/API request without a correctly signed issuer/audience JWT; a workers.dev bypass cannot grant access.
6. Verify sign-in, one Cron execution and source health. Ingestions populate data only from real sources. Install through Chrome/Brave's install-app menu after HTTPS and authentication work.

Cloudflare Access manages the secure session cookie. The Worker verifies JWT signature, issuer, audience and expiration; untrusted identity headers are insufficient. APIs use parameterized SQL, Zod validation, bounded request bodies, write rate limits, same-origin mutation checks, CSP and no-store headers. No AI prompt consumes source text. Review confirmation is available to any user admitted by the workspace's Access policy.

### Free-tier considerations

Cron checks eligibility each minute; it does not fetch every provider each minute. At 10,096 feeds, there are at most 40,384 normal scheduled feed checks/day across four six-hour cycles, excluding retries and any separately enabled historical adapters. Turso is the production database; the D1 binding remains for rollback and local development. Eight-feed child invocations and a 30-call coordinator cap keep a catalogue sweep within Cloudflare invocation limits.

Actual CPU, D1 rows read/written (including index writes), storage, Access eligibility and account-wide usage must be checked after deployment. Unchanged feeds still incur provider-health/run writes, and broad statistics/search scan the observed dataset. Aggregates are computed from persisted records. Public research responses share a 60-second internal edge cache; private authenticated responses bypass it. Already stored article URLs skip repeated duplicate-candidate scans and insert transactions. **The account exhausted its free D1 daily row-read allowance on 2026-10-25.** The API now reports the quota/reset time explicitly. The allowance resets at 00:00 UTC (05:30 IST); code cannot reset it. No paid plan was enabled. Free-tier CPU viability remains unverified. Monitor before expanding source count/history or adding users. See [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [Cron documentation](https://developers.cloudflare.com/workers/configuration/cron-triggers/).

## Repository map

- `shared/`: normalized records, domain definitions and API contracts.
- `worker/`: ingestion, provider transport, extraction, atomic persistence, protected APIs, statistics and historical markets.
- `migrations/`: versioned D1 schema.
- `src/`: shared research UI and lazy charts.
- `public/`: install assets and privacy-preserving offline fallback.
- `tests/`: synthetic unit/integration fixtures and real-data browser checks.

Further work can extend direct authorized institutional coverage, extraction review/editing and revision-aware entity/deal resolution. Phase 2 AI has not started. Advanced AI, knowledge graphs, premium data and causal/event-study models are intentionally deferred.

Specialist sources and dated history: see [coverage and production status](docs/source-evidence/2026-10-25-coverage-status.md). Domain pages default to dated All history; command retains 30 days. Private family office and Unicode-hyphen variants normalize to Family Offices. Review uncertainty remains excluded from capital totals. The 100-observed / 70-source-supported target is per section and remains unmet in some sections; never pad counts or infer comprehensive coverage.

Daily currency refresh, section-aware keyword search and automatic official-announcement matching are documented in [the operation guide](docs/official-corroboration-and-currency.md). FX refreshes daily at 00:30 UTC / 06:00 IST; news follows six-hour cycles at 00:00, 06:00, 12:00 and 18:00 IST, with batches continuing afterward.

The 26 October Middle East attachment is accounted for in [the 500-outlet review](docs/middle-east-outlets.md). Verified additions enter the same daily news cycle; reference-only and unresolved rows are excluded from active totals.

The latest catalogue expansion, complete existing-source recheck and indexed six-hour scheduler are documented in [the 5,000-publisher operation guide](docs/five-thousand-publishers.md). Run `npm run sources:verify` for bounded, read-only endpoint checks without any AI service.

The Sources page now opens in **Failed only** view, including first-pass connection errors. A private, bounded parallel checker verifies pending feeds independently of investment processing; genuinely reachable feeds awaiting import are labelled separately. Source counters refresh each minute while checks are pending. Normal news polling remains six-hourly.

The two additional Middle East CSVs have been reconciled into the Sources directory, with 244 verified publishers added. The requested 50,000-publisher target remains unachieved; [measured coverage and scale requirements](docs/fifty-thousand-source-readiness.md) explain the missing supply and release gates.

A further 7,663 candidate publisher domains were checked, adding 4,566 distinct verified publishers. Compact source summaries and opt-in compact dashboard responses avoid downloading full feed definitions on normal dashboard visits. Source details now use revision-bound pagination; full legacy responses are bounded to catalogues of at most 12,000 feeds. Registration stages small chunks and atomically activates a monotonic catalogue generation. Evidence and the remaining 50,000-source gap are recorded in [the scale guide](docs/fifty-thousand-source-readiness.md).

The [global catalogue engine guide](docs/global-catalogue-engine.md) describes staged registration, paginated status delivery, six-hour scheduling, news-sitemap support, international investment filters and remaining free-plan capacity limits.

The [global expansion evidence](docs/source-evidence/2026-10-26-global-catalogue.json) records 39,136 verified additions. Feed-directory metadata is available under ODbL-1.0 through `/source-directory/index.json` with complete shards, license and attribution. This does not license individual publisher content. New broad feeds persist investment observations only; production reachability and six-hour throughput remain independently measured.
