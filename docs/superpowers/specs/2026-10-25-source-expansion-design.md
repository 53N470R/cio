# Broad public news coverage

User goal: expand cio.strr.tech from nine feeds to more than 90 distinct publishers or institutions, automatically updated. Separate topic feeds from one institution do not count as separate publishers. Retain the existing public read-only website, Worker, D1, extraction and deduplication; no AI features or redesign.

Approach: extend the current allowlisted RSS/Atom adapters. Discover URLs on publishers' own pages, verify real feed responses with the production parser, retain attribution/publication dates and bounded feed metadata, and record a source audit. Exclude blocked/restricted endpoints, fabricated URLs, explicitly personal-only reuse, and inactive or irrelevant feeds. Retain existing working adapters. Paid aggregators are outside scope because this project is using public sources without a new subscription; adding many topic feeds would not meet the distinct-publisher requirement.

Coverage: global business/investment/markets, official economic/regulatory/institutional announcements, energy/infrastructure and technology funding, with GCC and India prioritized. Clearly distinguish official institutions, issuer announcements and editorial news. If verification cannot establish 91 appropriate publishers, report the actual verified count and missing coverage rather than inflate it.

Implementation choice: add a separate source catalogue imported by providers.ts, preserving existing source IDs and personal/event state. Store a publisher identifier and verification/discovery evidence for each new feed. Add an editorial reliability label rather than mislabel reporting as official. Avoid changing the financial extraction rules to manufacture events from unrelated news.

Scheduling: retain two provider fetches per one-minute invocation, conditional requests, failure backoff, lease, bounded transport and set-based writes. Ninety-one feeds require at least 46 minute cycles for full coverage; the UI still refreshes every minute. Document actual cadence and the maximum40 feed items/response limitation. Do not imply minute-by-minute publication detection for every source or increase account costs/limits without approval.

Verification: source-count uniqueness, actual normalized records, current publication evidence and safe URLs; coverage scheduling over a full rotation, failure isolation, existing SQLite persistence/deduplication and 50-query budget. Run the suite and one production build/dry-run, review the catalogue/diff, publish to GitHub main and verify Cloudflare automatic deployment plus publicly displayed source health.
