# Source verification — 16 October 2026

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
