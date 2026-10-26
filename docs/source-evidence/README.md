Current specialist expansion: **116 feeds / 114 distinct publishers or institutions**. See [specialist endpoint evidence](2026-10-25-specialists.json) and [coverage targets, rights exclusions and production quota incident](2026-10-25-coverage-status.md). Seven public metadata collections add resumable dated history. The initial 116-source sweep requires about eight scheduled invocations when the database allowance is available; historical pagination continues in bounded background checks.

# Source verification — 25 October 2026

The [expansion audit](2026-10-25-expansion.json) records the expanded **100-feed / 98-institution-or-publisher** catalogue. All 91 new feeds returned HTTP 200 and usable dated articles through the production parser during this session. The nine original feeds retain their IDs and history; their latest recheck is recorded separately in the audit. Discovery links point to publisher-owned RSS directories or advertised HTML alternate-feed links. Canonical HTTPS URLs are configured directly; no redirect bypass or restricted-page scraper was added.

The expansion is weighted toward official economic, regulatory, industry and infrastructure announcements, including distinct UK and Canadian institutions hosted on shared national syndication platforms. It is not 98 newspaper brands and does not guarantee comprehensive GCC/India investment coverage. The API/UI display observed health, publication dates and failures. The faster scheduler checks up to **16 providers per minute**, allowing an initial sweep in approximately **seven minutes**, while each successful source retains its five- or ten-minute minimum interval. Only the first 40 feed entries per response are read. High-volume items can be missed between checks.

GOV.UK material includes public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Third-party content and official logos are excluded. [Canada.ca terms](https://www.canada.ca/en/transparency/terms.html) permit attributed noncommercial reproduction; commercial redistribution needs permission. [TechCrunch RSS terms](https://techcrunch.com/rss-terms-of-use/) permit feed content with attribution and original links, without inserted advertising. [ESG News copyright policy](https://esgnews.com/copyright/) permits free browser-based RSS display under stated conditions; its teasers are capped at 140 characters. Other sources retain bounded attributed feed excerpts and original links; availability does not grant unrestricted article republication. Recheck source-specific terms before monetization.

SEBI was technically reachable but excluded because its [website policy](https://www.sebi.gov.in/website-policy.html) requires advance reproduction permission. ET, Mint, Indian Express, Entrackr, Inc42, BusinessLine, IBEF and several Gulf publications were excluded for reuse restrictions. Other exclusions include stale/undated/empty feeds, oversized XML and normal HTTP access failures. No paid API or AI service was introduced.

## Original verification — 16 October 2026

The [machine-readable feed check](2026-10-16-feeds.json) records exact allowlisted endpoints, HTTP results, usable parsed item counts and retrieval times. Re-run read-only with `node --import tsx scripts/verify-sources.ts`. RSS is treated as publisher-offered syndication: retain attributed headlines and bounded feed excerpts, link to originals, never request restricted articles or filing PDFs. Availability does not grant unrestricted republication rights.

New adapters were discovered on the publishers' own pages: [ADMO RSS directory](https://www.mediaoffice.abudhabi/en/rss-news-feeds-abu-dhabi-media-office/), [RBI RSS directory](https://www.rbi.org.in/Scripts/rss.aspx), [NSE RSS directory](https://www.nseindia.com/static/rss-feed), and [Business Standard RSS directory](https://www.business-standard.com/rss-feeds/listing). ADMO explicitly offers automated public RSS. Its economy feed includes institutional investment statements, but is indirect coverage of sovereign institutions. RBI is macro context, NSE announcements are issuer filings (some contain no usable metadata/link), and ANI releases are issuer statements rather than editorial verification.

| Priority institution | Reviewed official surface | Finding / enabled alternative |
| --- | --- | --- |
| ADIA | [Publications](https://www.adia.ae/en/publications) | Public HTML available; no advertised RSS/Atom found on inspected surface. No direct adapter. |
| Mubadala | [Media](https://www.mubadala.com/en/media) | Public HTML available; no advertised RSS/Atom found. Indirect ADMO/issuer coverage only. |
| ADQ | [Official homepage](https://www.adq.ae/) | Public HTML available; no advertised RSS/Atom found on inspected surface. Indirect ADMO coverage only. |
| PIF | [Official homepage](https://www.pif.gov.sa/en/) | HTTP 403 challenge. Stopped without bypass; no direct adapter. |
| QIA | [Official homepage](https://www.qia.qa/en/Pages/default.aspx) | Public HTML available; no advertised RSS/Atom found on inspected surface. No direct adapter. |
| PIB | [Official RSS directory](https://www.pib.gov.in/ViewRss.aspx?lang=1&reg=1) | Advertised English RSS redirected into a different language/region. Not enabled. |

These are findings about inspected surfaces, not proof that an institution has no syndication service. Direct coverage requires a publisher-confirmed feed, licensed API or explicitly permitted structured distribution. No guessed endpoints, challenge bypass, private API or restricted-page scraper was added.

[EIA daily Cushing WTI history](https://www.eia.gov/dnav/pet/hist/RWTCd.htm) returned HTTP 200 and the actual published daily table. A local parser verification produced 497 observations for the two-year window beginning 2024-10-16, through 2026-10-14. The adapter checks dataset headings, weekly calendar rows and numeric observations; source-format changes fail closed to a stale cached series. Missing days are absent. It uses a public government dataset without API credentials. Brent was not added because one reliable oil series satisfies this increment.

Cross-source matching is deliberately conservative and deterministic. It does not merge generic infrastructure plans, mismatched currency/value, distinct explicit funding rounds, or announcement/completion milestones. Existing historical duplicate rows are not automatically rewritten; ambiguous or out-of-window coverage can still remain separate. Matching provenance is stored on each remapped article.

### 636-feed expansion — 25 October 2026

The catalogue now has exactly **636 unique HTTPS feed endpoints from 263 distinct publishers/institutions**. It retains the existing 116 entries and adds 520 verified endpoints. Multiple topic feeds from one organization count as one publisher. UK public bodies are identified individually as institutions.

See [dated endpoint evidence](2026-10-25-636-feeds.json) for discovery URLs, successful HTTP status, bounded response size, parsed dated-item counts and article-URL-set fingerprints. Exact duplicate article sets among the additions were excluded. Partial overlap is expected; canonical article URLs and transaction clustering prevent double counting. Verification does not guarantee future availability, and configured feeds are not displayed as healthy until production checks them.

Coverage adds institutional announcements, central-bank publications and economic indicators, sector announcements, and attributed issuer-release headlines from PR.com, PR Newswire and Pressat. Government and issuer announcements are not independent confirmation of an investment. No account-only feeds, full article scraping, bypasses, AI classification or synthetic events were added. Retired Newswire endpoints, blocked GlobeNewswire responses, account-gated EIN feeds, and RSS uses incompatible with publisher restrictions were excluded.

PR.com additions retain headline text, publisher attribution and functional headline links directly to the original release, as its [RSS terms](https://www.pr.com/terms-of-use) require. No excerpts or images are retained for these additions. Government metadata links retain attribution; the [Open Government Licence](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) applies where indicated by the issuing body.

News remains served from stored records. Every source has a minimum 12-hour refresh interval. The internal minutely eligibility check dispatches at most 30 successive six-feed batches, so an initial 636-feed sweep needs at least four ticks plus network time; failures and backoff can extend it.

### 1,099-publisher expansion — 26 October 2026

The current catalogue contains **1,099 distinct publishers/institutions and 1,472 feed endpoints**. It adds one primary, verified feed for each of 836 new publishers and retains the previous 636 endpoints. Publisher count and working-feed count are different measurements.

[Dated publisher evidence](2026-10-26-publishers.json) records the exact endpoints, publisher domains and names, discovery collections, successful HTTP responses, bounded response sizes, current dated-item counts, business-headline examples and duplicate-content fingerprints. Each addition has at least two dated items in the preceding 120 days and a business/sector headline. Article links predominantly belong to the publisher itself. Publisher domains are grouped with the Public Suffix List; topic feeds, case variations and alternate subdomains do not create extra publishers. Independent publications in different countries can have the same name.

Candidate discovery used the public [global feed collection](https://github.com/Rybatter50-cloud/Feeds) and [country publisher collection](https://github.com/yavuz/news-feed-list-of-countries). Collection entries were not treated as verified: their primary publisher RSS documents were requested and parsed directly. Scraper/proxy endpoints, blocked responses, stale feeds, known incompatible-use publishers and duplicate content sets were excluded. Added sources include specialist business outlets and general newsrooms supplying business, economic or sector reporting; this is not a count of specialist financial publications. The existing rule-based classification remains in use and is strongest for English-language reporting.

Additions retain headlines, dates and direct attributed links only. No article bodies, images, paywall requests, authenticated feeds or Phase 2 AI features were added. Production now identifies feed requests with the CIO website as its contact URL. Verification is a dated observation; production health and failures remain separate and visible.

To support the larger catalogue, source registration uses an atomic, versioned upsert once per changed catalogue. Warm batches only read the revision. Source health reads mutable database fields and combines them with bundled definitions instead of repeatedly transferring every definition. Existing success/failure state is preserved. No schema migration or paid service change is required.

The refresh interval remains at least 12 hours. The existing 30-call coordinator cap and six-feed batches remain in place. An initial full sweep requires at least nine eligibility ticks plus provider time, retries and backoff; stored news remains available during ingestion.

### Production availability repair — 26 October 2026

After the initial sweep, production had 1,074 available publishers and 25 without a working endpoint. The [availability repair evidence](2026-10-26-availability.json) records each production error, retired endpoint, replacement, primary feed check and attribution correction. The active catalogue keeps **1,099 publishers across 1,385 endpoints**.

A separately advertised IPS alternative was tested, but production returned the same origin TLS failure. Twenty-six replacement publishers cover original publishers with unusable feeds and a classifieds feed that a discovery collection had mislabeled as a news publisher. Two initially selected replacements also failed from Cloudflare and were replaced after observing those responses. The replacements prioritize finance, investment and startup publications. Failed topic feeds are removed from active polling where other working feeds retain the same publisher. Source rows, articles and fetch history remain stored; retired sources cannot inflate the active availability count. NSE's unavailable endpoint and timezone metadata are archived, and its timestamp parser remains tested.

Primary metadata also corrected nine collection-supplied attribution labels. Active article and citation displays use the verified catalogue name. Publisher availability now means at least one successfully checked active endpoint per publisher; failed and unchecked feeds do not count as available. Local feed checks never set production health. The Worker still performs the real initial fetch, with ordinary provider failures shown honestly.

## Doubled publisher coverage — 26 October 2026

`2026-10-26-doubled-publishers.json` records 1,099 additional independently checked publisher feeds, taking the active catalogue to **2,198 publishers / 2,484 feeds**. Candidate directories were discovery inputs only; each selected endpoint was fetched and parsed directly, with dated items, publisher ownership and business-headline evidence checked. Duplicate publisher names, repeated article fingerprints, generic unidentifiable feeds and clone city-news networks were excluded. All new entries retain headlines and original links only. A local network check does not assert availability from Cloudflare; live source-health results remain authoritative.

Additional Middle East coverage includes Arab News, Entrepreneur Middle East, Abu Dhabi Magazine, Association of Banks in Jordan, Kuwait Banking Association and Kuwait Direct Investment Promotion Authority. Bloomberg and CNBC remain independent existing publishers. Financial Times, The National (UAE) and Zawya are listed individually as reference resources with their actual feed/retention blockers; they are excluded from connected-source totals.

Cloudflare follow-up: advertised Arab News RSS returned HTTP 403 from the deployed Worker, and several other direct-check successes were blocked or returned invalid/empty data in production. Failed entries are retired with the observed errors and replacement references in the same evidence file. The active publisher total remains 2,198; retired definitions and historical event records are preserved. HTTP 200 with zero usable news items is now rejected instead of inflating availability.

The first complete Cloudflare pass finished with 2,165 available publishers and 33 further failed feeds. A second replacement batch preserves the 2,198-publisher / 2,484-feed total. The evidence file retains 59 retired attempts in total, including replacement chains; retirement does not delete historical event records. Replacement candidates sharing the repeatedly failing syndication delivery pattern were excluded.

- `2026-10-26-csv-outlets.json`: reconciliation of both supplied Middle East CSVs (871 unique domains), dated discovery outcomes and 244 new verified publisher feeds. Includes explicit unachieved 50,000 target and real active totals. Prior reviewed errors retain their original check dates.

- `2026-10-26-toward-fifty-thousand.json`: all 7,663 remaining prepared candidate domains checked; 4,766 parser successes, 200 final exclusions, and 4,566 verified publisher additions. Records the actual 9,810-publisher total and unachieved 50,000 target.

- `2026-10-26-global-catalogue.json` and `global-catalogue/`: latest release, 39,136 additional direct verified feeds, 48,946 configured publisher identities / 49,232 feeds. Exact dated proofs and failed/rejected candidates are sharded. Technical accessibility is not a license for publisher content. The combined feed-directory metadata derivative includes InfoBubble ODbL-1.0 data; a complete free machine-readable export, license and required attribution are published under `/source-directory/`. Counts represent configured identities and unique new registered domains, not proof of distinct ultimate ownership or live availability. Earlier counts above are historical snapshots.
