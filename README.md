# CIO Atlas

A private institutional investment research workspace. React + TypeScript + Vite, one Cloudflare Worker, D1, and deterministic extraction. No Python, Docker, paid LLM or invented live records.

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

Open **http://127.0.0.1:5173** for Vite development or **http://127.0.0.1:8787** for the built app/PWA. `predev` builds the frontend. The local backend persists the same D1 schema as production under `.wrangler/state/`. `dev:poll` centrally invokes ingestion every 60 seconds while the development process runs; no browser is required for ingestion. Initial coverage can fill over seven scheduled invocations for the 100-feed catalogue, with up to 16 providers checked per invocation in four-request waves. Publisher minimum intervals and failures can extend this.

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
| Federal Reserve | [Official all-press RSS](https://www.federalreserve.gov/feeds/press_all.xml) | 5 minutes |
| ECB | [Official press RSS](https://www.ecb.europa.eu/rss/press.html) | 5 minutes |
| PR Newswire financial services | [Issuer release RSS](https://www.prnewswire.com/rss/financial-services-latest-news/financial-services-latest-news-list.rss) | 5 minutes |
| PR Newswire M&A | [Transaction release RSS](https://www.prnewswire.com/rss/financial-services-latest-news/acquisitions-mergers-and-takeovers-list.rss) | 5 minutes |
| Abu Dhabi Media Office Economy | [Official RSS](https://www.mediaoffice.abudhabi/en/economy/rss/) | 10 minutes |
| Abu Dhabi Media Office Energy | [Official RSS](https://www.mediaoffice.abudhabi/en/energy/rss/) | 10 minutes |
| Reserve Bank of India | [Official press RSS](https://rbi.org.in/pressreleases_rss.xml) | 10 minutes |
| NSE India corporate announcements | [Exchange RSS](https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml) | 5 minutes |
| Business Standard ANI releases | [Issuer release RSS](https://www.business-standard.com/rss/content/press-releases-ani-22304.rss) | 10 minutes |
| EIA WTI Cushing spot | [Official daily history](https://www.eia.gov/dnav/pet/hist/RWTCd.htm) | 6-hour cache |
| ECB historical reference rates | [Rolling daily FX observations](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml) | 6-hour cache |

The news catalogue now contains **100 feeds from 98 distinct publishers or institutions**. The table above lists the original integrations and market-history services. Added coverage includes central banks (Bank of England, Bank of Japan, Bank of Canada, Bundesbank and others), the BIS, WTO, EIB, ADB, economic statistics, regulators, official UK and Canadian investment/industry/infrastructure announcements, TechCrunch and ESG News. Institutions sharing a syndication platform count separately only when they are distinct organizations; two ADMO feeds and two PR Newswire feeds each count as one publisher.

The complete allowlist is [worker/source-catalogue.json](worker/source-catalogue.json), imported by `worker/providers.ts`. Each entry has a stable publisher ID, discovery URL, verification time, source type and content policy. The [expansion audit](docs/source-evidence/2026-10-25-expansion.json) records HTTP results, production-parser item/date counts and exclusions. See [source verification and gaps](docs/source-evidence/README.md) for rights and coverage limits. Publisher availability and permissions can change. RSS metadata availability is not a blanket licence for full republication. Canadian government and several other sources have noncommercial-use conditions; review permission before monetizing or reselling this site. ESG News excerpts are capped at 140 characters. The application fetches RSS/Atom only and never retrieves full articles or images.

ADMO supplies indirect sovereign-related coverage. Direct ADIA, Mubadala, ADQ, PIF and QIA feeds remain unavailable; no undocumented endpoint or access bypass was enabled. Existing Indian sources remain RBI, NSE and Business Standard ANI. Additional Indian/Gulf candidates were excluded for restrictive reuse terms, denied access, missing dates or stale feeds. PR Newswire and ANI are issuer statements, not independent confirmation; editorial reporting is labeled separately. NSE unzoned times remain IST.

Source URLs cannot be supplied through public APIs. Add adapters to the allowlist only after checking their actual RSS/Atom output and reuse terms. Redirects are refused: configure verified canonical endpoints explicitly.

## Ingestion and freshness

Production Cron is `* * * * *`. Each invocation takes a D1 lease, selects up to 16 oldest-due providers, applies provider throttles/ETag/Last-Modified, and performs at most four concurrent requests. Each fetch wave settles before records are persisted in serialized chunks of up to 80 articles, preserving cross-source deduplication. Source health and logs are batched together, and the lease is renewed before persistence. Transient failures have at most two attempts, with a 12-second timeout and 1.5 MB response limit. Explicit `Retry-After` is honored in scheduling up to seven days, preventing malformed extreme values from breaking run completion. Failure backoff retains valid records. Atomic, set-based writes keep full feeds inside the tested 50-query invocation budget.

At 100 feeds and up to 16 checks per minute, an initial source sweep can take **about seven minutes**, down from 50. Successful sources still have their individual five- or ten-minute minimum eligibility intervals, so most regular polling remains around 10 minutes. This is a throughput target, not a delivery guarantee. Provider publication lag, scheduled-task failures, outages and backoff can extend detection further.

Feeds retain a maximum of 40 records per response. Providers with a higher publication rate may publish and evict records between checks; this is not comprehensive coverage. Startup, downtime, publishing lag, provider outages and throttling can all delay detection beyond 60 seconds. Active client queries refresh every 60 seconds without page reloads. Manual refresh uses the same central pipeline and cannot bypass provider throttles.

Sources show last attempt/success, latest source publication, next eligible fetch and errors. Records show original publication and first retrieval independently. Source-fetch logs retain 30 days. Ingestion-run, event and article history currently require operator retention/backup policy as the dataset grows.

## Accuracy boundaries

- Supported extraction is deterministic and English-oriented. Confidence is a heuristic, not a calibrated probability. Non-English text and complicated roles/values may be missed or require review.
- Capital categories come from the headline. Amounts require an explicit relationship to the action for source-supported aggregation. Ambiguous currencies, multiple figures, snippet-only amounts and uncertain roles are excluded pending review. `$` alone is not silently treated as USD.
- Targets, commitments, financing, fund closings and acquisitions are separate totals. No FX conversion is applied. Multi-domain events count once in capital totals; domain distributions can overlap.
- Source-supported means supported by the feed excerpt, not independently verified. Manual confirmation records a workspace review of the extraction; advanced reviewer roles/audit workflows are not implemented.
- Canonical URLs and normalized identical headlines are deduplicated. Supported cross-source transaction headlines also match named investor/acquirer and recipient/target, capital category, status, exact disclosed amount/currency and publication within 72 hours. Organization aliases cover the five prioritized sovereign funds. Undisclosed acquisitions require matching named parties; ambiguous matches remain separate. All article evidence is retained, including match provenance, while canonical event IDs, bookmarks and read state remain stable. Matching examines up to 500 recent capital candidates plus every exact incoming ID. Older pre-existing duplicates are not destructively rewritten; later milestones and revisions remain separate.
- Unknown announcement, occurrence and completion dates stay unknown. A source's publication date is the chart's fallback anchor and is explicitly labeled.
- FX provides roughly 90 calendar days of EUR-base daily reference context. WTI provides the latest two years of EIA daily Cushing spot observations in USD/barrel. Both retain actual missing sessions and use a six-hour cache with stale fallback. The EIA adapter validates the published table structure and preserves zero/negative prices; percentage mode is disabled for windows containing nonpositive prices. These are historical context, not private investment returns, futures, live quotes or causal event studies. Brent, gold, equities, Treasuries and OHLC remain unavailable.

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

At one invocation per minute, Cron runs about 1,440 times/day. The 116 feeds have minimum eligibility intervals of five or ten minutes, with at most 16 fetched per invocation (23,040 theoretical checks/day ceiling, with actual checks reduced by provider eligibility and backoff). These are eligibility intervals, not delivery guarantees. A continuously open desk adds minute-based API refreshes. Atomically batching records reduces round trips; the tests enforce a 50-API-call ceiling for 16 full 40-item feeds (640 new articles/events) in one invocation. [D1 documents a batch call as one invocation query](https://developers.cloudflare.com/d1/platform/limits/#batch-limits); the SQLite budget fixture models that API behavior while executing all statements atomically.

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
