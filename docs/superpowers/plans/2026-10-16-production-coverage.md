# Production readiness and coverage extension

Preserve the existing React/Worker/D1 architecture. No deployment, external account changes, AI features or UI redesign.

- [x] Audit once: fail-closed production configuration/preflight, migration upgrade tests, signed Access token tests, bounded scheduled ingestion and source registration costs.
- [x] Verify source endpoints from official discovery pages. Enable only successful RSS/Atom adapters; document blocked/undiscovered direct sovereign feeds. Keep excerpts bounded.
- [x] Add conservative cross-source investment identity matching with provenance, no repeated unread alerts and no unsafe amount/status/entity merges. Test real SQL persistence and the 50-query invocation budget.
- [x] Integrate a public official WTI historical dataset if accessible and correctly parsed; preserve FX and missing-data behavior. Otherwise document the observed blocker.
- [x] Run targeted regressions/full tests, local migrations, one production build and a deployment dry-run. Save a concise verification/source matrix.
