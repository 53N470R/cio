# CIO password access (25 October 2026)

Current production authentication is `AUTH_MODE=basic`: a browser username/password prompt over HTTPS. It does not require Cloudflare Zero Trust enrollment. Cloudflare Access JWT authentication remains available when `AUTH_MODE=access`; local development remains loopback-only.

The production Worker is named `cio` and uses the supplied `atlas` D1 ID. The UI is unchanged. All pages/APIs require authentication; generic install/offline assets remain public. Missing/invalid credentials fail closed. Passwords must contain at least 20 characters. Choose a unique password-manager-generated value. Credentials are compared using fixed-length hashes, and user identity depends on the username, allowing password rotation without losing workspace preferences.

## Set secrets yourself

In Cloudflare → Workers & Pages → **cio** → Settings → Variables and Secrets, add two **Secret** entries:

- `BASIC_AUTH_USERNAME`: your chosen username (no colon).
- `BASIC_AUTH_PASSWORD`: your unique password of at least 20 characters.

Do not enter these as plain text variables, build variables, GitHub files or chat messages. Alternative CLI prompts: `npx wrangler secret put BASIC_AUTH_USERNAME --env=""` then `npx wrangler secret put BASIC_AUTH_PASSWORD --env=""`.

Wrangler declares both secret names as required. Local preflight validates the declaration, not the existence of remote secrets. A deployment with absent/weak secrets stays locked (401). Verify the secrets are present in the target Worker before accepting the launch.

After setting secrets, the existing deployment command works: `npm run production:check && npx wrangler deploy --env=""`, with `npm run build` as the build command. D1 still needs both versioned migrations before authenticated APIs work. `npm run db:production` applies the pending migrations remotely; obtain explicit authorization before doing that or manually deploying.

## Differences from Access

This is one shared workspace login, without email identity, MFA, SSO or a logout/revocation screen. Browsers cache Basic credentials until the browser/session is closed; rotate the secret to revoke them. Do not share the password publicly or reuse another account password. HTTP requests redirect to HTTPS without issuing a password challenge; they never authenticate. Existing same-origin mutation checks, no-store headers and private-cache exclusion remain enabled. The Worker does not provide pre-auth brute-force lockout; a long random password is required. Monitor invocation/error volume and consider edge rate controls where available.

The earlier dated audit describes the previous Access-only configuration; this document supersedes its Access prerequisite. Current validation: 48 tests passed, one production build and deployment dry-run passed. No production secrets are committed.
