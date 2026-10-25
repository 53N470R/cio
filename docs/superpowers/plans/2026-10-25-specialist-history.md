# Specialist coverage and dated history

User scope: expand each investment section, normalize private family office to family office without case sensitivity, target at least 100 observed and 70 source-supported canonical events per section over all available dated history. Targets must be measured, not manufactured.

Implementation and validation:
1. Keep verified publisher RSS/Atom endpoints and provenance in the catalogue. Add conservative title/link/date sources; retain short excerpts only where permitted. Exclude explicit automation/republication restrictions, protected services, empty/sample content and unverified endpoints.
2. Add bounded public WordPress metadata adapter using publisher-advertised endpoints. Request no bodies. Reject undated, unapproved-origin, protected and sample records; select English HTGF paths to prevent translated duplicates. Use existing ingestion_runs records for durable successful-page checkpoints, with no DDL or new production migrations.
3. Preserve 16-source/four-request concurrency, deduplication lease and transactional persistence. Checkpoint after records persist; do not regress last-published on older pages. Continue normal latest-page polling after archive completion. Archive progression alternates one bounded archive page with a latest-page refresh each due minute, with retries/backoff. Only dated history counts in the All history view. Imports over 30 days old do not generate alerts.
4. Normalize Unicode dashes/spaces and case for classification. Use full primary-backed family-office entity aliases, never surname/family-ownership shortcuts. Publisher focus adds context only to substantive investment/market stories; preserve uncertain amount/role review rules.
5. Add All history filter with domain-page default, retaining command-center 30-day default. Explain review uncertainty in place.
6. Run targeted regression tests, the suite, one production build/dry-run and focused code review. Publish authorized main update, verify served version/source health and report actual section target gaps.

Known limits: public metadata is not a full-text license; many private-credit specialists explicitly restrict reuse. Publisher history includes commentary and appointments, not just transactions. Historical eligibility must not turn all posts into capital events. Source-supported is extraction support, not manual verification. No promise that every section reaches targets with this source set.
