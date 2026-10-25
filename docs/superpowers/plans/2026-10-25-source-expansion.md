# Broad source coverage implementation plan

> Execute incrementally with the existing architecture; independent research is delegated, implementation remains in this checkout.

**Goal:** More than 90 verified distinct publishers/institutions updating automatically on cio.strr.tech.
**Architecture:** Extend allowlisted RSS/Atom catalogue, keep the Worker/D1 scheduler, extraction and deduplication. Preserve source provenance and existing IDs; distinguish editorial reporting from official/issuer statements.
**Spec:** docs/superpowers/specs/2026-10-25-source-expansion-design.md (approved by user).

- [x] Verify candidate sources and publisher discovery/reuse evidence; exclude blocked/personal-only/inactive feeds. Save machine-readable audit and exact distinct-publisher count.
- [x] Add source catalogue and publisher metadata/reliability; tests first for unique publishers, safe verified endpoints and truthful reliability labels. Keep existing sources/IDs.
- [x] Test scheduler full rotation and query budget with the expanded registry; fix date fixtures for rotations longer than an hour. Document realistic cadence and feed-item retention limits.
- [x] Run targeted/full tests, one successful production build and dry-run; review diff, publish catalogue changes to GitHub main while preserving the live public-mode configuration and domain binding.
- [x] Verify deployed source registration/health and public site. Report verified counts, exclusions and freshness limits without promising unavailable publishers.

Validated locally: 100 feeds / 98 distinct publishers or institutions; 91 new feeds returned HTTP 200 and dated usable production-parser records. Original NSE timed out and Business Standard returned HTTP 403 during the recheck; neither was bypassed. 55 tests passed, followed by the strengthened two-feed / 80-new-event query-budget test. One production build, production configuration check and deployment dry-run passed. One final read-only review found no important issues. No D1 migration or Cloudflare configuration change is required.

Deployment verified: GitHub main `cd405d07e9c7f06cf2f38ac93615f0fe4517443f`; Cloudflare version `f25ada64` reached Ready at 100% traffic. cio.strr.tech serves the matching built asset, returns 100 feeds / 98 distinct publisher IDs without authentication, and the scheduled pipeline successfully ingested Bank of Canada, Bank of England, Bank of Japan and Norges Bank. Remaining sources populate over the first full rotation; no claim that all 100 have completed a production fetch yet. Live screenshot: /tmp/cio-source-expansion-live.png.
