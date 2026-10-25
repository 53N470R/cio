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
