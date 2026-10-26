# Private notebooks and free-tier readiness — 26 October 2026

## Delivered behavior

Only the three configured accounts (jayesh, jatin, strr) can sign in. No signup endpoint, account creation UI or password reset is exposed. News remains public; account cookies grant notebook access only, not ingestion, reviews, operational health or existing administrative writes.

Each account owns up to 100 independent titled pages, each with 50,000 text characters and a 140-character title. Pages have tabs, title search, an expanded editor, autosave, explicit Save and Delete. Page content loads on demand; lists contain metadata only. A page ID, query parameter or request body cannot select another account's data. Owner guards and optimistic versions reject stale-account and conflicting-device writes.

New notes live in the existing Turso database, scoped by the authenticated account. Anonymous legacy browser notes have no reliable owner and remain untouched/unassigned. New private content and session tokens are never written to localStorage, sessionStorage, React Query or service-worker caches. Unsaved drafts can survive an account change in that tab's memory; only the same authenticated owner can recover them. Closing/reloading a tab with a pending draft triggers a warning; a crash can still lose unsaved text.

## Authentication and privacy

- Salted PBKDF2-SHA256 password hashes are server-only. No plaintext credentials or hashes enter client assets. The 100,000 iteration setting follows the current Workers Web Crypto runtime cap; no third-party authentication service is used.
- Random 256-bit session tokens have only their SHA-256 digest stored in SQL. Cookies use `__Host-`, Secure, HttpOnly, SameSite=Strict and Path=/ on HTTPS, with no Domain attribute. A separate non-Secure loopback-only development cookie is permitted in development.
- Cookie lifetime requests 400 days and renews on use after a day. Sessions have no fixed server expiry. Browsers can cap, clear or evict cookies earlier: literal permanent login is impossible. Logout deletes the server token and clears the cookie. Credential-hash rotation invalidates that account's old sessions.
- JSON writes require the same Origin and reject cross-site requests. HTTPS, bounded bodies, UUID validation, bound SQL parameters and owner checks are enforced server-side.
- Private APIs return no-store and bypass public edge caches. Existing CSP, HSTS, frame, MIME and permissions headers remain; opener/resource isolation headers are added. The service worker never caches API responses.
- Logout flushes the current draft and freezes editing during sign-out. Account changes broadcast only a generic invalidation, never private text. Authentication mutations reject stale session-refresh results.

This is account isolation, not end-to-end encryption. The infrastructure/database administrator retains access. The requested short passwords remain easier to guess; rate limits do not make them strong. Anyone using an already signed-in shared browser can access that account until logout. A stolen session is valid until revocation or credential rotation.

## Abuse and quota protection

Native Worker counters gate API traffic at 120 requests/minute/IP, login at 10/minute/IP, and notebook writes at 60/minute/account before costly note work. The durable login guard additionally permits 20 attempts/10 minutes/IP and 5/10 minutes/IP-account, including a bounded unknown-account bucket. Blocked durable counters stop updating SQL rows. Native counters are approximate and per Cloudflare location, not a global anti-DDoS or daily quota guarantee.

Unsupported/duplicate research parameters, invalid flags, excessive page sizes, source ID batches and long searches are rejected before SQL, reducing cache-busting queries. Legitimate distinct searches still require database work. Storage errors in private APIs expose no SQL, credentials or note content.

## Validation

- Full automated suite: 150 passing tests. Subsequent focused checks: 22 passing private-notebook, request-guard, public-access and production-authentication tests, including three-owner isolation with identical IDs, atomic page cap, conflict rejection, CSRF, logout revocation, cookie renewal, password rotation, write budgets, existing-Turso bootstrap and generic storage errors.
- Typecheck, production build, production configuration preflight and Wrangler dry-run passed. No new dependency or paid service was added. Wrangler updated to 4.153.0 / undici 7.30.1; the complete npm dependency audit reports zero known vulnerabilities.
- Independent security review found no unresolved critical authentication, ownership, CSRF or private-cache issue after fixes. Browser checks exercised titled pages/autosave and logout input locking, account-switch isolation and draft recovery. Browser retention remains browser-controlled.
- New D1 installation: apply additive migration `0007_private_notes.sql`. Existing Turso: the first private request that needs the schema initializes the same private tables transactionally and idempotently. Existing research tables/records are preserved.

## Verified production capacity blocker

The existing deployed Worker (68c1770a, before this release) already reports `Worker exceeded CPU time limit` for internal ingestion, feed checks and some Cron invocations. Examples observed in Cloudflare's sampled logs: 22:39:18 IST ingestion, 22:17:48 IST Cron and 21:55:44 IST feed checks on 26 October 2026. The metrics view showed eight errors in its selected last-30-minute window. These are evidence of a current capacity limit, not a hypothetical warning.

Workers Free currently permits 100,000 requests/day, 10 ms CPU/invocation and 128 MB memory. Turso Free currently includes 5 GB storage, 500 million monthly rows read and 10 million written. The existing 49,232-feed catalogue requires at least 196,928 normal checks/day (about 5.9 million monthly health writes) before article/event persistence and other operations. Four complete six-hour news rotations have not been established within those free allowances. This release preserves news cadence and catalogue coverage; it does not silently reduce sources, enable a paid plan or claim to resolve the ingestion CPU bottleneck.

The login/notebook feature is deployable on the existing stack. A blanket claim that the whole catalogue is outage-proof or fully scalable on free hosting is not supported. Resolving sustained ingestion CPU/row budgets requires a separately measured ingestion change; free services have no infinite allowance or uptime guarantee. Database backups and restore procedures need operator ownership beyond Turso Free's currently listed one-day point-in-time restore window.

References: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Turso pricing](https://turso.tech/pricing), [native rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/), [browser cookie limits](https://developer.chrome.com/blog/cookie-max-age-expires), [undici advisory](https://github.com/advisories/GHSA-4qv8-2p9j-2685).

## Deployment verification

Published to main and deployed on cio.strr.tech. Live HTTPS tests authenticated all three supplied accounts, saved/loaded identical page IDs independently, rejected cross-owner/anonymous access and signup, kept operational writes private, and confirmed logout revocation. All synthetic deployment-check notes were deleted and their sessions revoked. Brave confirmed the live profile/session survives a page reload. A final browser hit-test exposed the expanded notebook covering logout; profile-open stacking was corrected so logout remains clickable. Browser cookie eviction/expiry and the measured ingestion CPU blocker remain as described above.
