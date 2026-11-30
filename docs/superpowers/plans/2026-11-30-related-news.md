# Related news BFS implementation plan

Goal: implement the approved article → organization → article discovery flow in CIO Atlas.
Architecture: on-demand endpoint traverses an organization graph from at most 1,000 recent collected events plus the selected event. Cache the shared public snapshot for ten minutes and endpoint responses for five minutes. No migrations, AI calls, ingestion changes or personal data in the graph.

- [ ] Test shortest paths, case normalization, cycles, disconnected stories and search boundaries.
- [ ] Implement bounded BFS and cached database snapshot. Preserve explicit investor/recipient fields; only a small explicit alias list, no fuzzy matching or headline guesses.
- [ ] Add guarded read-only endpoint with fixed four-link depth and twenty result limit; disclose searched coverage.
- [ ] Add on-demand article panel with sources, dates and paths. Keep the fictional local demo separate.
- [ ] Run focused tests and production build, verify locally, publish only feature files and verify deployment.

Risks: missing extraction means no connection, shared organization names do not prove a transaction relationship, search covers a bounded recent corpus rather than full history. UI must explain these limits and isolate errors from the rest of the report.
