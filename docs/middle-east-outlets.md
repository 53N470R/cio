# Middle East outlet request — 26 October 2026

All **500 attachment rows** are recorded in the Sources page's expandable Middle East directory and in the machine-readable [verification evidence](source-evidence/2026-10-26-middle-east.json).

- **97 new publisher feeds** passed setup-host verification and use the production RSS/Atom parser. Each had at least two dated items from the last 120 days and predominantly publisher-owned article URLs.
- **28 requested rows** already match the active catalogue. These do not create additional publishers.
- **114 rows** returned an automated-access refusal during discovery.
- **256 rows** remain unresolved: no usable feed was discovered, a response failed parsing/ownership/freshness checks, or the publisher was unreachable.
- **5 rows** remain reference-only: The National, BBC Persian, BBC Arabic, beIN Sports and Zawya. Prior reuse restrictions or missing usable business/news feeds still apply.

That batch initially brought the active catalogue to **2,295 publisher identifiers / 2,581 endpoints**; the subsequent [5,000-publisher expansion](five-thousand-publishers.md) supersedes those totals and retires two production-blocked feeds from this batch. These are configured totals, not a claim that every provider is currently reachable from Cloudflare. The Sources page derives connected/failed/pending status from actual production fetches. Unconnected directory entries do not inflate availability counts or generate events.

Examples of new feeds include Sky News Arabia, Campaign Middle East, Al Jazeera Arabic, Ajel, Oman Observer, The Daily Tribune Bahrain and Egyptian Streets. Every exact endpoint, discovery URL, date, response size and example headline is retained in the evidence file.

New sources retain only headlines, original links and publication metadata; no full articles or feed excerpts are archived. No subscription, new paid service, authentication bypass, guessed endpoint, translation service or official endorsement was added. A publicly supplied RSS endpoint is not a guarantee of unrestricted reuse rights; publisher permissions must be respected if terms change or a takedown is received.

News now follows **six-hour cycles at 00:00, 06:00, 12:00 and 18:00 IST** and bounded continuation batches. Existing provider backoff, per-source intervals and conservative event deduplication remain in place. Newly configured sources can be initialized during the current cycle. An already attempted feed waits for the next eligible six-hour cycle. No historical events or section totals were manufactured.

Coverage limitation: the existing deterministic investment classifier primarily recognizes English terms. Arabic, Persian, Hebrew and Turkish feeds can supply headlines, but connecting them does not promise comprehensive native-language investment extraction or official corroboration. State-owned media reporting remains editorial; it does not automatically become an official institutional announcement.
