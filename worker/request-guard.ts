import type { Env } from "../shared/types";
// Native edge counters avoid SQL/KV writes for rejected bursts. Approximate per
// Cloudflare location, with a durable fixed-window login guard as a second layer.
export async function allowRequest(
  limiter: Env["API_RATE_LIMITER"],
  key: string,
) {
  return !limiter || (await limiter.limit({ key: `cio:${key}` })).success;
}
const filters = [
  "datedOnly",
  "domain",
  "q",
  "from",
  "to",
  "status",
  "verification",
  "page",
  "limit",
  "bookmarked",
  "watched",
  "unread",
];
export function validResearchQuery(url: URL): boolean {
  const path = url.pathname;
  let allowed: string[] | undefined;
  if (path === "/api/dashboard") allowed = [...filters, "compactSources"];
  else if (path === "/api/events" || path === "/api/statistics")
    allowed = filters;
  else if (
    /^\/api\/events\/[^/]+(?:\/related)?$/.test(path) ||
    path === "/api/source-summary"
  )
    allowed = [];
  else if (path === "/api/translations") allowed = ["ids"];
  else if (path === "/api/sources")
    allowed = ["requested", "ids", "limit", "status", "cursor"];
  else if (path === "/api/market") allowed = ["currency", "from", "to"];
  else if (path === "/api/brief") allowed = ["date"];
  if (!allowed) return true;
  const seen = new Set<string>();
  for (const [key, value] of url.searchParams) {
    if (!allowed.includes(key) || seen.has(key) || value.length > 11000)
      return false;
    seen.add(key);
    if (
      ["compactSources", "requested"].includes(key) &&
      !["0", "1"].includes(value)
    )
      return false;
    if (
      ["datedOnly", "bookmarked", "watched", "unread"].includes(key) &&
      !["true", "false"].includes(value)
    )
      return false;
    if (
      (key === "q" && value.length > 200) ||
      (key === "domain" && value.length > 60) ||
      (key === "cursor" && value.length > 2000)
    )
      return false;
    if (
      ["page", "limit"].includes(key) &&
      (!/^\d+$/.test(value) ||
        Number(value) < 1 ||
        Number(value) > (key === "page" ? 10000 : 100))
    )
      return false;
    if (
      key === "status" &&
      !(
        path === "/api/sources"
          ? ["all", "available", "failed", "pending"]
          : ["announced", "completed", "unknown"]
      ).includes(value)
    )
      return false;
    if (
      key === "verification" &&
      !["verified", "source_supported", "review_required"].includes(value)
    )
      return false;
    if (key === "currency" && !["USD", "INR", "WTI"].includes(value))
      return false;
    if (
      key === "ids" &&
      (value.split(",").length > 100 ||
        value.split(",").some((id) => !/^[a-z0-9-]{1,100}$/.test(id)))
    )
      return false;
  }
  return url.search.length <= 12000;
}
