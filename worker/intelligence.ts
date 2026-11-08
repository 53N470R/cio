import { internationalInvestmentDomains } from "../shared/international-investment";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { SOURCE_BY_ID } from "./providers";
import familyOfficeAliases from "./family-office-aliases.json";
import { classificationRules } from "../shared/domains";
import type {
  Article,
  CapitalKind,
  Evidence,
  InvestmentEvent,
} from "../shared/types";

export function plainText(input: unknown, max = 800): string {
  return String(input ?? "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
export async function stableId(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return [...new Uint8Array(digest)]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}
export function normalizeUrl(input: string): string | null {
  try {
    const u = new URL(input);
    const host = u.hostname.toLowerCase();
    if (
      !["https:", "http:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      !host.includes(".") ||
      host.endsWith(".local") ||
      host.endsWith(".localhost") ||
      host === "localhost" ||
      host.includes(":") ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
    )
      return null;
    u.hash = "";
    for (const key of [...u.searchParams.keys()])
      if (/^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$)/i.test(key))
        u.searchParams.delete(key);
    u.searchParams.sort();
    return u.toString();
  } catch {
    return null;
  }
}
export async function parseFeed(
  xml: string,
  source: {
    id: string;
    name: string;
    timezoneOffset?: string;
    excerptMaxCharacters?: number;
    directHeadlineLink?: boolean;
  },
  at: string,
): Promise<Article[]> {
  if (
    xml.length > 1_500_000 ||
    /<!DOCTYPE|<!ENTITY/i.test(xml) ||
    XMLValidator.validate(xml) !== true
  )
    throw new Error("Invalid or oversized XML feed");
  const doc = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    trimValues: true,
    parseTagValue: false,
  }).parse(xml);
  const root = doc.rss?.channel ?? doc.feed ?? doc["rdf:RDF"];
  const sitemap = doc.urlset;
  const newsNamespace = sitemap && Object.keys(sitemap).find(key =>
    key.startsWith("@_xmlns:") && /^https?:\/\/www\.google\.com\/schemas\/sitemap-news\/0\.9\/?$/.test(sitemap[key]),
  );
  const newsPrefix = newsNamespace?.slice("@_xmlns:".length);
  const isNewsSitemap = !!newsPrefix;
  if (!root && !isNewsSitemap)
    throw new Error("Response is not an RSS, Atom or publisher news-sitemap feed");
  const urls = sitemap?.url ?? [];
  const entries = root
    ? root.item ?? root.entry ?? doc["rdf:RDF"]?.item ?? []
    : (Array.isArray(urls) ? urls : [urls]).map((url: any) => {
      const news = url[`${newsPrefix}:news`];
      return { link: url.loc, title: news?.[`${newsPrefix}:title`], pubDate: news?.[`${newsPrefix}:publication_date`], language: news?.[`${newsPrefix}:publication`]?.[`${newsPrefix}:language`] };
    });
  return (
    await Promise.all(
      (Array.isArray(entries) ? entries : [entries])
        .slice(0, 40)
        .map(async (item: any): Promise<Article | null> => {
          const links = Array.isArray(item.link) ? item.link : [item.link];
          const rawLink = links.find(
            (x: any) =>
              typeof x === "string" ||
              x?.["@_rel"] === "alternate" ||
              !x?.["@_rel"],
          );
          const url = normalizeUrl(
            typeof rawLink === "string" ? rawLink : (rawLink?.["@_href"] ?? ""),
          );
          const headline = plainText(
            typeof item.title === "object" ? item.title?.["#text"] : item.title,
            350,
          );
          if (!url || !headline) return null;
          if (
            source.directHeadlineLink &&
            plainText(
              typeof item.title === "object"
                ? item.title?.["#text"]
                : item.title,
              10000,
            ).length > 350
          )
            return null;
          const rawDate =
            item.pubDate ?? item.published ?? item.updated ?? item["dc:date"];
          const explicitZone = /Z$|[+-]\d{2}:?\d{2}$|\b(?:GMT|UTC)\b/i.test(
            String(rawDate ?? "").trim(),
          );
          const date = rawDate
            ? new Date(
                source.timezoneOffset && !explicitZone
                  ? `${rawDate} ${source.timezoneOffset}`
                  : rawDate,
              )
            : null;
          const publishedAt =
            date &&
            Number.isFinite(date.getTime()) &&
            date.getTime() <= Date.parse(at) + 86400000
              ? date.toISOString()
              : null;
          if (isNewsSitemap && !publishedAt) return null;
          const summary = plainText(
            item.description ?? item.summary?.["#text"] ?? item.summary ?? "",
            Math.min(800, Math.max(0, source.excerptMaxCharacters ?? 800)),
          );
          const normalizedTitle = headline
            .toLowerCase()
            .replace(/[^\p{L}\p{N}]+/gu, " ")
            .trim();
          return {
            originalLanguage: String(item.language ?? item["@_xml:lang"] ?? root?.language ?? root?.["@_xml:lang"] ?? "").trim() || undefined,
            directHeadlineLink: source.directHeadlineLink || undefined,
            id: await stableId(url),
            rawPublishedAt: rawDate ? String(rawDate) : undefined,
            clusterId: await stableId(normalizedTitle),
            sourceId: source.id,
            sourceName: source.name,
            url,
            headline,
            summary,
            publishedAt,
            fetchedAt: at,
          };
        }),
    )
  ).filter((x): x is Article => x !== null);
}

const capitalPatterns: [CapitalKind, RegExp][] = [
  [
    "fundraising_target",
    /\bfundraising target\b|\b(?:targets?|seeks?|seeking|aims? to raise)\b(?!\s+comment).{0,100}\b(?:fund|capital|commitments?|financing)\b/i,
  ],
  [
    "divestment",
    /\b(divest(?:s|ment|ing)?|sells? (?:its |a |the )?(?:stake|portfolio|business)|exit(?:s|ed)?)\b/i,
  ],
  [
    "fund_close",
    /\b(final clos(?:e|ing)|fund clos(?:e|ing)|clos(?:es|ed|ing) .{0,60}\bfund\b)\b/i,
  ],
  [
    "funding_round",
    /\b(series [a-f]|seed round|funding round|raises? .{0,40}(?:million|billion|financing|funding))\b/i,
  ],
  [
    "credit",
    /\b(private credit|loan facility|debt financing|direct lending|credit facility)\b/i,
  ],
  [
    "acquisition",
    /\b(acquir(?:e[sd]?|ing)|acquisition|buyout|merger|takeover|purchases?)\b/i,
  ],
  ["commitment", /\b(commit(?:s|ted|ment|ments)?|pledges?)\b/i],
  [
    "project",
    /\binvest(?:s|ed|ing)\b|\b(?:announces?|plans?|launches?)\b.{0,80}\b(?:investment|joint venture|capital expenditure|project financing)\b/i,
  ],
];
const moneyPattern =
  /(USD|US\$|EUR|€|GBP|£|AED|SAR|QAR|KWD|INR|₹|\$)\s*([\d,]+(?:\.\d+)?)\s*(trillion|billion|million|bn|mn|crore|lakh|[bmk])?\b/gi;
const multipliers: Record<string, number> = {
  trillion: 1e12,
  billion: 1e9,
  bn: 1e9,
  b: 1e9,
  million: 1e6,
  mn: 1e6,
  m: 1e6,
  k: 1e3,
  crore: 1e7,
  lakh: 1e5,
};
export interface ExtractionAdapter {
  extract(article: Article): InvestmentEvent | null;
}
export function extractEvent(article: Article): InvestmentEvent | null {
  const text = `${article.headline}. ${article.summary}`;
  const normalized = text
    .normalize("NFKC")
    .replace(/[\p{Pd}_]+/gu, " ")
    .replace(/\s+/g, " ");
  const domains = classificationRules
    .filter(([, r]) => r.test(normalized))
    .map(([id]) => id);
  domains.push(...internationalInvestmentDomains(normalized));
  const folded = ` ${normalized
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;
  if (
    familyOfficeAliases.some(({ aliases }) =>
      aliases.some((alias) =>
        folded.includes(
          ` ${alias
            .toLowerCase()
            .replace(/[^\p{L}\p{N}]+/gu, " ")
            .trim()} `,
        ),
      ),
    )
  )
    domains.push("family-offices");
  // Verified publisher focus supplies context only for investment research and
  // substantive market developments, never generic hiring or awards stories.
  const source = SOURCE_BY_ID.get(article.sourceId);
  if (
    /\b(invest(?:ment|ments|s|ed|ing|or|ors)?|fund(?:s|ing|raising)?|financ(?:e|ing)|capital|portfolio|acquir(?:es?|ed|ing)|acquisition|exit|buyout|market|credit|debt|equity|outlook|economic|interest rates?)\b/i.test(
      normalized,
    )
  ) {
    for (const domain of source?.contextDomains ?? []) domains.push(domain);
  }
  if (article.sourceId.startsWith("admo-")) domains.push("gcc");
  if (article.sourceId === "rbi-press") domains.push("macro");
  if (article.sourceId === "nse-announcements") domains.push("public-markets");
  const nonCapitalAnnouncement =
    /\b(?:raises?|targets?)\b.{0,80}\b(?:revenue guidance|earnings guidance|cost savings|annual savings)\b/i.test(
      article.headline,
    );
  const capitalKind = nonCapitalAnnouncement
    ? "none"
    : (capitalPatterns.find(([, r]) => r.test(article.headline))?.[0] ??
      "none");
  const privateCore = domains.some(domain => ["private-equity", "private-credit"].includes(domain));
  const privateVenture = domains.includes("venture-capital") && (capitalKind !== "none" || /\b(venture capital|venture fund|funding|fundrais(?:e|ing)|investment|investor|valuation|seed round|series [a-f])\b/i.test(normalized) || internationalInvestmentDomains(normalized).includes("venture-capital"));
  if (privateCore || privateVenture) domains.push("private-markets");
  if (!domains.length && capitalKind === "none") return null;
  domains.unshift("global");
  if (capitalKind !== "none") domains.push("capital-flows", "deals");
  const geographies: string[] = [];
  for (const [name, r] of [
    [
      "GCC",
      /\b(saudi|uae|abu dhabi|dubai|qatar|kuwait|bahrain|oman|gcc|mubadala|adia|adq|pif)\b/i,
    ],
    [
      "United States",
      /\b(united states|u\.s\.|us-based|american|federal reserve)\b/i,
    ],
    ["India", /\b(india|indian|mumbai|bengaluru|nifty|sensex)\b/i],
    ["Europe", /\b(europe|european|ecb|germany|france|united kingdom)\b/i],
  ] as [string, RegExp][])
    if (r.test(text)) geographies.push(name);
  const evidence: Evidence[] = [];
  const allMoney = [...text.matchAll(moneyPattern)].map((m) => ({
    text: m[0],
    amount:
      Number(m[2].replaceAll(",", "")) *
      (multipliers[m[3]?.toLowerCase()] ?? 1),
    currency:
      (
        { US$: "USD", "€": "EUR", "£": "GBP", "₹": "INR", $: null } as Record<
          string,
          string | null
        >
      )[m[1]] ?? (m[1] === "$" ? null : m[1]),
  }));
  for (const money of allMoney)
    if (money.currency) {
      const code = money.currency.toUpperCase();
      money.currency = code === "US$" ? "USD" : code;
    }
  const unique = [
    ...new Map(allMoney.map((m) => [`${m.currency}:${m.amount}`, m])).values(),
  ];
  // A monetary mention is only a candidate when a supported capital action is present.
  const candidate = capitalKind !== "none" ? unique[0] : undefined;
  const directAmount = !!candidate && article.headline.includes(candidate.text);
  const uncertainAction =
    /\b(?:expects?|expected|plans?|targets?|intends?|not|never|pending|due diligence)\b|\bacquisition (?:review|approval process)\b/i.test(
      article.headline,
    );
  const completed =
    !uncertainAction &&
    (/\b(?:completes?|completed|successfully closes?|closes?|closed)\s+(?:(?:the|its|a|an)\s+)?(?:acquisition|investment|transaction|purchase|fund|financing|funding|merger|sale)\b/i.test(
      article.headline,
    ) ||
      /\b(?:closes?|closed)\b.{0,80}\bfund\b/i.test(article.headline));
  const status = completed
    ? "completed"
    : capitalKind !== "none"
      ? "announced"
      : "unknown";
  const rawSubject =
    article.headline
      .match(
        /^(.{2,90}?)\s+(?:announces?\s+(?:its\s+)?|successfully\s+)?(?:commits?|invests?|pledges?|acquires?|completes?|targets?|seeks?|raises?|closes?|secures?|launches?)\b/i,
      )?.[1]
      ?.trim() ?? null;
  const subject =
    rawSubject && /\b(?:expects?|plans?|not|has|had|to)\b/i.test(rawSubject)
      ? null
      : rawSubject;
  const recipient =
    capitalKind === "funding_round" || capitalKind === "fund_close"
      ? subject
      : null;
  const investor = recipient ? null : subject;
  const amountIndex = candidate ? article.headline.indexOf(candidate.text) : -1;
  const before = amountIndex >= 0 ? article.headline.slice(0, amountIndex) : "";
  const after =
    amountIndex >= 0
      ? article.headline.slice(
          amountIndex + candidate!.text.length,
          amountIndex + candidate!.text.length + 50,
        )
      : "";
  const relatedAmount =
    !!candidate &&
    (/\b(?:commits?|pledges?|invests?|raises?|targets?|seeks?|secures?)\s+(?:an?\s+|additional\s+|approximately\s+)?$/i.test(
      before,
    ) ||
      /\b(?:for|valued at|worth)\s*$/i.test(before) ||
      (capitalKind === "fund_close" && /\bclos(?:es?|ed|ing)\b/i.test(before)));
  const nonTransactionMetric =
    /\b(?:revenue|annual sales|annual income|cost savings|profit|valuation|dividend|distribution|assets under management)\b/i.test(
      after,
    );
  const uncertain =
    unique.length > 1 ||
    (!!candidate &&
      (!candidate.currency ||
        !directAmount ||
        !relatedAmount ||
        nonTransactionMetric)) ||
    (capitalKind !== "none" &&
      (!subject || (uncertainAction && capitalKind !== "fundraising_target")));
  if (candidate)
    evidence.push({
      field: "amount",
      quote: candidate.text,
      reason:
        unique.length > 1
          ? "Multiple monetary figures; review their purpose before aggregation."
          : !directAmount
            ? "Amount appears in an excerpt; verify its relationship to the event."
            : "Explicit headline monetary mention.",
    });
  if (subject)
    evidence.push({
      field: recipient ? "recipient" : "investor",
      quote: subject,
      reason: "Grammatical subject of supported headline pattern; verify role.",
    });
  evidence.push({
    field: "status",
    quote: article.headline,
    reason: completed
      ? "Source headline explicitly asserts completion; exact completion date remains unknown."
      : "No directly asserted completion date. Publication time is not an event occurrence date.",
  });
  return {
    ...article,
    id: article.clusterId,
    eventType:
      capitalKind === "none"
        ? domains.includes("macro")
          ? "Policy & macro development"
          : "Market development"
        : capitalKind.replaceAll("_", " "),
    capitalKind,
    status,
    amount: candidate?.amount ?? null,
    currency: candidate?.currency ?? null,
    amountText: candidate?.text ?? null,
    investor,
    recipient,
    investorType:
      investor &&
      /\b(adia|mubadala|adq|public investment fund|qatar investment authority|kuwait investment authority|oman investment authority|emirates investment authority|qia|oia|pif|gic|temasek)\b/i.test(
        investor,
      )
        ? "Sovereign investment institution"
        : null,
    domains: [...new Set(domains)],
    geographies,
    confidence: uncertain ? 0.45 : capitalKind === "none" ? 0.7 : 0.8,
    verification: uncertain ? "review_required" : "source_supported",
    evidence,
    announcedAt: null,
    completedAt: null,
    occurredAt: null,
    importance:
      (candidate?.amount ?? 0) >= 1e9 || domains.includes("sovereign-wealth")
        ? "high"
        : "normal",
  };
}
export const deterministicExtractor: ExtractionAdapter = {
  extract: extractEvent,
};
