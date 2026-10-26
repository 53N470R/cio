# Fixed-account login and private notes

The user explicitly requested three fixed username/password accounts (jayesh, jatin, strr), no registration, private saved notes, persistent browser sign-in and profile logout. Passwords supplied in chat must never be committed as plaintext or included in the frontend. News and ingestion remain public/unchanged; login protects personal notes only.

Use the existing Worker and Turso/D1 abstraction. A server-only allowlist contains salted password hashes. Opaque random session tokens live only in Secure HttpOnly SameSite cookies; the database stores token hashes and an account credential version. Sessions are revocable on logout and have no fixed server expiry. Browser cookies use a rolling 400-day lifetime, refreshed while used; browsers can clear or cap cookie storage. No signup, account creation or password reset endpoint exists.

Notes are stored by authenticated username. Every read/write derives ownership from the validated cookie, never a URL/body user selector. A write includes an expected owner solely to reject stale saves after account switching, plus optimistic version checking to prevent silent cross-device overwrites. APIs enforce HTTPS in production, same-origin JSON writes, shared database login throttling, bounded bodies and no-store responses. Anonymous research caches never include notes or authenticated account data.

The existing Notes panel becomes an account-scoped autosaving editor. The header profile offers login or username/logout. Login/logout clears note state across tabs; stale fetches and saves cannot cross accounts. No notes or bearer tokens are persisted in JavaScript storage. Existing unowned browser notes are not assigned or deleted automatically.

Alternatives considered: existing Basic Auth cannot provide individual logout and sessions; third-party Access requires account setup the user previously rejected. A small cookie-session implementation fits the current architecture and exact fixed-account request.

## Added user requirements

Multiple titled pages and tabs, title search, expand/minimize editor, explicit deletion and up to 100 pages per account (50,000 characters per page). Each page has an independent optimistic version. Metadata lists omit content; an opened page loads on demand. Unsaved drafts survive account changes in per-account tab memory and are exposed only after that account is authenticated again. No browser storage holds new private notes. A global close/reload warning protects pending drafts even after cross-tab logout.

After implementation, perform one focused security/free-tier readiness review: guard database work with native Cloudflare API/login/note-write limits, reject unsupported research query parameters, verify public operational routes stay blocked, check dependency vulnerabilities, headers, private caches, SQL parameterization and deployment health. Preserve source ingestion cadence and existing architecture; report finite free-tier quotas without guaranteeing immunity to outages or attacks.
