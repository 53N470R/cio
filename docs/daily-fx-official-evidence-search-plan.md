# Daily FX, official corroboration and search

Keep the existing React/Worker/Turso architecture. Refresh ECB EUR/USD and EUR/INR daily at 18:00 UTC even without visitors, cache currency retrieval for 24 hours, and retain actual observation dates and outage fallbacks. Oil keeps its existing cadence.

Extend case-insensitive keyword search to structured sectors/domains, geography, recipient and investor fields, matching every query word literally. Existing section filters restrict results; global search offers a section selector and a complete-results link.

On ingestion, link official-government and issuer announcement evidence to the existing canonical event only when the existing conservative transaction identity matcher (or exact identity) agrees. Persist citation URLs, institution, publication and matching method in the event JSON atomically. This is official corroboration, separate from human verification; no contact with officials and no assertion that all extracted facts have been independently verified. Both arrival orders must work, including all classified sections. Historic events gain evidence on subsequent ingestion; no broad expensive historical rescan.

Expand publisher coverage toward 2,198 distinct organizations using public verified dated feeds with business relevance. Check mandatory publishers individually, preserving access restrictions and documenting licensing or feed blockers. Never pad counts or mark local checks as production availability.

Validation: targeted FX, search and ingestion evidence tests; catalogue proof checks; full test suite and one production build before publishing the completed increment.
