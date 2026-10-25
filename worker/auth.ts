import type { Env } from "../shared/types";
import { createRemoteJWKSet, jwtVerify, customFetch } from "jose";
import { stableId } from "./intelligence";
const keysets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
export async function authenticate(
  request: Request,
  env: Env,
  fetchJwks?: typeof fetch,
): Promise<string | null> {
  const host = new URL(request.url).hostname;
  if (
    env.ENVIRONMENT === "development" &&
    env.AUTH_MODE === "local" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(host)
  )
    return "local-researcher";
  if (env.AUTH_MODE === "basic") {
    if (
      new URL(request.url).protocol !== "https:" ||
      !env.BASIC_AUTH_USERNAME ||
      env.BASIC_AUTH_USERNAME.includes(":") ||
      !env.BASIC_AUTH_PASSWORD ||
      env.BASIC_AUTH_PASSWORD.length < 20
    )
      return null;
    const header = request.headers.get("Authorization") ?? "";
    if (header.length > 2048 || !/^Basic [A-Za-z0-9+/]+={0,2}$/i.test(header))
      return null;
    try {
      const supplied = Uint8Array.from(atob(header.slice(6)), (c) =>
        c.charCodeAt(0),
      );
      const expected = new TextEncoder().encode(
        `${env.BASIC_AUTH_USERNAME}:${env.BASIC_AUTH_PASSWORD}`,
      );
      // Compare fixed-length SHA-256 digests without credential-length early exits.
      const [a, b] = await Promise.all(
        [supplied, expected].map((v) => crypto.subtle.digest("SHA-256", v)),
      );
      const left = new Uint8Array(a),
        right = new Uint8Array(b);
      let difference = 0;
      for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
      return difference === 0
        ? await stableId(`basic:${env.BASIC_AUTH_USERNAME}`)
        : null;
    } catch {
      return null;
    }
  }
  if (
    !env.ACCESS_AUD ||
    !env.ACCESS_TEAM_DOMAIN ||
    !/^[-a-z0-9]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN)
  )
    return null;
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) return null;
  try {
    const issuer = `https://${env.ACCESS_TEAM_DOMAIN}`;
    let keys = fetchJwks ? undefined : keysets.get(issuer);
    if (!keys) {
      keys = createRemoteJWKSet(
        new URL(`${issuer}/cdn-cgi/access/certs`),
        fetchJwks ? { [customFetch]: fetchJwks } : undefined,
      );
      if (!fetchJwks) keysets.set(issuer, keys);
    }
    const { payload } = await jwtVerify(token, keys, {
      issuer,
      audience: env.ACCESS_AUD,
      algorithms: ["RS256"],
      requiredClaims: ["sub", "exp", "iat"],
    });
    return payload.sub ? await stableId(`${issuer}:${payload.sub}`) : null;
  } catch {
    return null;
  }
}
