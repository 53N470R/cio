# Official corroboration, search and daily currency rates

## Currency

Cloudflare schedules an independent FX job at **00:30 UTC / 06:00 IST every day**. It refreshes EUR/USD and EUR/INR using European Central Bank published reference observations. Browser and on-demand currency retrieval use a 24-hour cache; news uses six-hour cycles at 00:00, 06:00, 12:00 and 18:00 IST, attempting each eligible source once per cycle while preserving provider backoff, and WTI retains its existing schedule. Weekends and holidays retain the last genuine business-day observation. Retrieval time and observation date are different. Provider failures retain prior history and expose the stale/error state. This is a daily reference rate, not a live trading quote.

## Official announcement matching

Each ingestion batch attaches citations from connected sources explicitly marked official or issuer-release to the canonical event. Exact URL/headline identity or the existing conservative investment matcher determines the event relationship. Transaction matching requires a narrow dated publication window, explicit named counterparties and compatible transaction status, amount and currency; ambiguous matches remain separate. All event sections use this pipeline. A later official announcement updates an earlier editorial event, and a later editorial story links to an earlier official event.

Event cards link to the announcement cross-check panel. Citations include institution, source URL, source publication date, source type and matching method. No match displays **Awaiting official corroboration**. This is an evidence association, not independent confirmation of every statement and not a declaration that unmatched reporting is false. Human verification remains separate and automatic matching never sets the human `verified` flag. No officials are contacted. The system checks announcements delivered through connected public feeds; it does not exhaustively search all government websites or bypass access restrictions.

Existing historical events acquire matching evidence when newly ingested coverage is linked to them. There is no costly broad historical rescan in this increment.

## Search

Global search is available from the header/home screen, with an all-sections or individual-section selector and a complete-results link. Section pages keep their section filter while searching. Every query word matches literally, case-insensitively, across headline, summary, investor, recipient, geography, classified domain/sector, investor type and event type. Keyword searches default to all stored history unless an explicit reporting period was selected. No external paid search service or AI call is used.

## Requested publishers

- Bloomberg and CNBC: existing independent feeds, with actual runtime health displayed in Data Sources.
- Financial Times: a public RSS endpoint was reachable, but [FT's copyright policy](https://help.ft.com/legal-privacy/copyright-policy/) explicitly prohibits archiving feed content. CIO retains article/event history. FT is therefore listed individually as a reference resource, excluded from ingestion and connected-source counts until an appropriate permission or a separate non-archiving integration is established.
- The National (UAE): [RSS guidance](https://www.thenationalnews.com/uae/rss-feeds-1.536712) and [current terms](https://www.thenationalnews.com/terms-and-conditions/) restrict public reuse. Listed individually as a reference, not falsely marked connected.
- Zawya: its current official homepage did not advertise a usable public feed in the direct check. Listed individually as a reference pending a verified publisher-supplied feed or licensed connection. No guessed endpoints, scraping proxy or restricted article extraction is used.

No database migration is needed. Existing JSON event records hold the additional official citation metadata. Minutely ticks continue six-hour news cycles; already attempted sources wait for their next eligible cycle. Slow sources and backoff can delay completion.
