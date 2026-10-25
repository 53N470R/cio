import type { SourceDefinition } from "../shared/types";
export const SOURCES: SourceDefinition[] = [
  {
    id: "admo-economy",
    name: "Abu Dhabi Media Office · Economy",
    url: "https://www.mediaoffice.abudhabi/en/economy/rss/",
    website:
      "https://www.mediaoffice.abudhabi/en/rss-news-feeds-abu-dhabi-media-office/",
    reliability: "official",
    intervalSeconds: 600,
    contentPolicy:
      "Official Abu Dhabi economy announcements, including institutional activity when published. Headline and short feed excerpt with attribution; not a direct sovereign-fund feed.",
  },
  {
    id: "admo-energy",
    name: "Abu Dhabi Media Office · Energy",
    url: "https://www.mediaoffice.abudhabi/en/energy/rss/",
    website:
      "https://www.mediaoffice.abudhabi/en/rss-news-feeds-abu-dhabi-media-office/",
    reliability: "official",
    intervalSeconds: 600,
    contentPolicy:
      "Official energy-sector announcements. Retain attributed headline and short feed excerpt only.",
  },
  {
    id: "rbi-press",
    name: "Reserve Bank of India · Press Releases",
    url: "https://rbi.org.in/pressreleases_rss.xml",
    website: "https://www.rbi.org.in/Scripts/rss.aspx",
    reliability: "official",
    intervalSeconds: 600,
    contentPolicy:
      "Official Indian central-bank releases; policy and financial-system context, not a comprehensive investment-deal feed.",
  },
  {
    id: "nse-announcements",
    name: "NSE India · Corporate Announcements",
    url: "https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml",
    website: "https://www.nseindia.com/static/rss-feed",
    reliability: "official",
    intervalSeconds: 300,
    timezoneOffset: "+05:30",
    contentPolicy:
      "Public issuer filings distributed by the exchange. Store feed metadata/excerpts and link to original filing; issuer assertions are not independently verified. Unzoned broadcast times are IST.",
  },
  {
    id: "business-standard-releases",
    name: "Business Standard · ANI Press Releases",
    url: "https://www.business-standard.com/rss/content/press-releases-ani-22304.rss",
    website: "https://www.business-standard.com/rss-feeds/listing",
    reliability: "issuer_release",
    intervalSeconds: 600,
    contentPolicy:
      "Publicly syndicated ANI issuer releases, not independent publisher verification. Headlines and bounded RSS excerpts only; no full articles or paywall requests.",
  },
  {
    id: "prnewswire",
    name: "PR Newswire · Financial Services",
    url: "https://www.prnewswire.com/rss/financial-services-latest-news/financial-services-latest-news-list.rss",
    website: "https://www.prnewswire.com/rss/",
    reliability: "issuer_release",
    intervalSeconds: 300,
    contentPolicy:
      "Headline and feed-supplied excerpt only; issuer statements are not independently verified.",
  },
  {
    id: "prnewswire-deals",
    name: "PR Newswire · Mergers & Acquisitions",
    url: "https://www.prnewswire.com/rss/financial-services-latest-news/acquisitions-mergers-and-takeovers-list.rss",
    website: "https://www.prnewswire.com/rss/",
    reliability: "issuer_release",
    intervalSeconds: 300,
    contentPolicy:
      "Public issuer release headlines and brief feed excerpts; transaction status remains source-asserted.",
  },
  {
    id: "federal-reserve",
    name: "Federal Reserve",
    url: "https://www.federalreserve.gov/feeds/press_all.xml",
    website: "https://www.federalreserve.gov/feeds/feeds.htm",
    reliability: "official",
    intervalSeconds: 300,
    contentPolicy:
      "Public official press releases; retain headline and short excerpt with attribution.",
  },
  {
    id: "ecb",
    name: "European Central Bank",
    url: "https://www.ecb.europa.eu/rss/press.html",
    website: "https://www.ecb.europa.eu/home/html/rss.en.html",
    reliability: "official",
    intervalSeconds: 300,
    contentPolicy:
      "Official RSS headline and short excerpt; original release remains canonical.",
  },
];
export type FetcherFn = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;
export async function fetchBounded(
  url: string,
  init: RequestInit = {},
  fetcher: FetcherFn = fetch,
  attempts = 2,
): Promise<Response> {
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetcher(url, {
        ...init,
        redirect: "manual",
        signal: AbortSignal.timeout(12000),
      });
      if (r.status >= 300 && r.status < 400 && r.status !== 304) {
        await r.body?.cancel();
        throw new Error(
          "Provider redirect refused; review the configured feed URL",
        );
      }
      if ([429, 503].includes(r.status) && r.headers.has("retry-after"))
        return r;
      if ([429, 500, 502, 503, 504].includes(r.status) && i < attempts - 1) {
        await r.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, 250 * (i + 1)));
        continue;
      }
      return r;
    } catch (e) {
      if (i === attempts - 1) throw e;
    }
  }
  throw new Error("Provider unavailable");
}
export async function readBounded(
  response: Response,
  maxBytes = 1_500_000,
): Promise<string> {
  if (Number(response.headers.get("content-length") ?? 0) > maxBytes)
    throw new Error("Provider response exceeds size limit");
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("Provider response exceeds size limit");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}
