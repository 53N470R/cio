# 5,000 publishers and six-hour deterministic ingestion

Requested outcome: expand from 2,295 to 5,000 distinct publisher identifiers (2,705 net additions), reverify the existing catalogue, and poll news automatically every six hours without an AI service or agent. Keep currency refresh independent at 06:00 IST daily.

Discover only feed endpoints already published by their owners or public feed directories. Require the production parser to accept at least two items dated within 120 days for new entries, with predominantly publisher-owned article links. Reject ownership-changing redirects, access refusals, oversized XML, entities, stale/empty feeds, generic/unidentified publishers, duplicate endpoints and mirrored fingerprints. New entries retain headline links only, with editorial reliability. Do not turn state-owned media into official investment corroboration.

Retain full observed outcomes for existing feeds and dated successful proofs for additions. Setup-host verification and production availability are separate evidence. Do not fabricate source health, guarantee that a publisher will never fail, or replace requested unavailable outlets with unrelated names.

Scale scheduler reads by indexing current catalogue revision and next-fetch time. Select only the bounded due batch; preserve retired rows and failure backoff. Register the index and updated catalogue atomically. Healthy schedules adopt six-hour intervals while failed-source backoff remains intact. Continue using Cloudflare Cron and authenticated self-calls, no new AI/API keys, subscriptions or account billing changes.

Validation: six-hour boundary/eligibility tests, indexed bounded selection and retired exclusion, catalogue evidence/identity checks, targeted regression tests, one production build and dry-run, publish intended files to main, then separately check actual public deployment and ingestion progress. Provider/network or account limits remain explicit blockers rather than fabricated success.
