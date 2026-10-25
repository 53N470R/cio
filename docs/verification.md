# Phase 1 verification — 16 October 2026

## Executed checks

| Check | Result |
| --- | --- |
| `npm test` | 29 passed, 0 failed |
| `npm run typecheck` (within build) | Passed |
| `npm run build` | Passed; chart code split into a lazy chunk |
| `npm run deploy:check` | Passed; Worker + static assets bundle prepared, no upload/deployment |
| `npm run test:browser` | 4 passed, 0 failed in Chromium |
| `npm audit --omit=dev` | 0 known vulnerabilities |
| `git diff --check` | Passed |
| Actual local scheduled handler | `/cdn-cgi/local/scheduled` returned HTTP 200 |
| Shell/API response headers | CSP present, `Cache-Control: no-store` verified on actual HTTP responses |
| Desktop, detail and mobile visual inspection | Rendered using real ingested records; no horizontal mobile overflow |

Browser checks cover event detail/navigation/bookmarks, filters, theme/mode persistence, watchlists, keyboard search, actual historical FX rendering, mobile navigation, and offline cache restrictions. Browser state is local developer data. All synthetic records are confined to unit/integration fixtures and in-memory databases.

## Live vertical flow

The actual PR Newswire M&A feed supplied an announcement involving WaveDivision Capital, Stephens Capital Partners, The Pritzker Organization and EarthLink. It produced a persisted acquisition candidate, global/deal/capital-flow notifications, updated SQL statistics, source and detection timeline entries, and an event report with genuine ECB historical observations. It remained **announced**, with unknown amount/roles requiring review. No transaction return or causal impact was invented.

See [machine-readable verification](live-flow-verification.json) for the source link, exact timestamps, domain association and observation window. At that check, all four enabled feeds had successful fetches and no current error. These are point-in-time observations, not a guarantee of future provider availability.

## Review and repairs

One independent read-only code review identified incorrect potential amount-purpose/completion matches and provider cooldown handling. Regression tests reproduce and cover revenue/cost-savings figures, prospective/procedural/negated completion, predecessor-fund closings, and explicit `Retry-After`. Those cases now require review or remain non-capital/uncompleted as appropriate. Currency casing, preference write ordering, canonical-URL headline changes, the free-tier query budget and static-response security headers also have regression coverage.

Early local extraction candidates created during development were corrected against their retained real source text after the rules changed. Unsupported investment interpretations were retained as unclassified, review-required records and removed from capital domains/totals. User read/bookmark state and original source records were preserved.

## Decisions and limits

- Headline-based supported patterns deliberately favor precision over recall. Complex or non-English transaction details may be missed. Cost if unsuitable: expand adapters/review tooling with source-grounded tests.
- Up to two oldest-due providers are processed each minute; each provider is throttled to five minutes. Initial coverage takes two cycles. Cost: delayed coverage during startup and provider outages.
- Canonical/identical-headline deduplication is implemented; semantic deal resolution and revision/milestone merging are deferred. Cost: some differently titled coverage can remain separate.
- Review confirmation is available to any user admitted by the workspace Access policy; no advanced role/audit workflow. Configure Access membership accordingly.
- Live quote providers, dedicated GCC/India institutional sources, premium feeds and AI synthesis are not connected. Historical context is ECB daily FX only, approximately 90 days.
- Statistics are computed from stored records; there is no materialized aggregate cache yet. Monitor scans, CPU, writes and growth after deployment.
- Production D1/Access account configuration, actual signed login, HTTPS installation, continuous remote Cron and production free-tier CPU viability were not verified. The bundle refuses application/API access until Access issuer and audience are configured.
- Work is preserved in the local existing-repository checkout on `feat/phase-one`. No push, remote account change, DNS change, purchase or deployment was performed.
