import type {NewsTranslation} from "./translations";
export type Verification = "source_supported" | "review_required" | "verified";
export type EventStatus = "announced" | "completed" | "unknown";
export type CapitalKind =
  | "commitment"
  | "acquisition"
  | "fund_close"
  | "fundraising_target"
  | "funding_round"
  | "project"
  | "credit"
  | "divestment"
  | "none";
export interface Evidence {
  field: string;
  quote: string;
  reason?: string;
}
export interface Article {
  originalLanguage?: string;
  translation?: NewsTranslation;
  directHeadlineLink?: boolean;
  clusterMatch?: {
    method: "transaction_identity";
    originalClusterId: string;
    canonicalEventId: string;
  };
  rawPublishedAt?: string;
  id: string;
  clusterId: string;
  sourceId: string;
  sourceName: string;
  url: string;
  headline: string;
  summary: string;
  publishedAt: string | null;
  fetchedAt: string;
}
export interface OfficialEvidence {
  sourceId: string;
  sourceName: string;
  url: string;
  publishedAt: string | null;
  kind: "official" | "issuer_release";
  method: "exact_identity" | "transaction_identity";
}
export interface InvestmentEvent extends Article {
  officialEvidence?: OfficialEvidence[];
  eventType: string;
  status: EventStatus;
  capitalKind: CapitalKind;
  amount: number | null;
  currency: string | null;
  amountText: string | null;
  investor: string | null;
  investorType: string | null;
  recipient: string | null;
  domains: string[];
  geographies: string[];
  confidence: number;
  verification: Verification;
  evidence: Evidence[];
  announcedAt: string | null;
  completedAt: string | null;
  occurredAt: string | null;
  importance: "high" | "normal";
}
export interface EventRecord extends InvestmentEvent {
  bookmarked?: boolean;
  watched?: boolean;
  unread?: boolean;
}
export interface SourceDefinition {
  investmentOnly?: boolean;
  history?: { endpoint: string; pathPrefix?: string; linkOrigins?: string[] };
  contextDomains?: string[];
  directHeadlineLink?: boolean;
  publisherId: string;
  discoveryUrl: string;
  verifiedAt: string;
  termsUrl?: string;
  excerptMaxCharacters?: number;
  timezoneOffset?: string;
  id: string;
  name: string;
  url: string;
  website: string;
  reliability: "official" | "issuer_release" | "editorial";
  intervalSeconds: number;
  contentPolicy: string;
}
export interface SourceHealth extends SourceDefinition {
  probeAt?: string | null;
  probeOk?: boolean;
  probeError?: string | null;
  historyLastSuccess?: string | null;
  historyPage?: number;
  historyComplete?: boolean;
  lastModified: string | null;
  lastAttempt: string | null;
  lastSuccess: string | null;
  lastPublished: string | null;
  nextFetch: string | null;
  failures: number;
  lastError: string | null;
  itemCount: number;
  etag: string | null;
}
export interface SourcePage {
  items: SourceHealth[];
  nextCursor: string | null;
  revision: string;
  total?: number;
  initializing?: boolean;
}
export interface Watch {
  id: string;
  term: string;
  kind: string;
  createdAt: string;
  relatedCount: number;
  unreadCount: number;
}
export interface Statistics {
  eventCount: number;
  verifiedCount: number;
  supportedCount: number;
  reviewCount: number;
  announcedCount: number;
  completedCount: number;
  undisclosedCount: number;
  capital: {
    currency: string;
    kind: CapitalKind;
    status: EventStatus;
    value: number;
    count: number;
  }[];
  sectors: { name: string; count: number }[];
  geographies: { name: string; count: number }[];
  investors: { name: string; count: number }[];
  activity: { date: string; count: number }[];
}
export interface Filters {
  datedOnly?: boolean;
  domain?: string;
  q?: string;
  from?: string;
  to?: string;
  status?: string;
  verification?: string;
  bookmarked?: boolean;
  watched?: boolean;
  page?: number;
  limit?: number;
  unread?: boolean;
}
export interface EventList {
  items: EventRecord[];
  total: number;
  page: number;
  limit: number;
}
export interface Dashboard {
  stats: Statistics;
  events: EventRecord[];
  counts: Record<string, number>;
  sources: SourceHealth[];
  configuredSourceCount?: number;
  lastUpdate: string | null;
  coverageStart: string | null;
}
export interface TimelineEntry {
  id: string;
  label: string;
  at: string;
  kind: string;
  sourceUrl: string;
}
export interface EventDetail {
  event: EventRecord;
  sources: Article[];
  timeline: TimelineEntry[];
  related: EventRecord[];
}
export interface FxPoint {
  date: string;
  value: number;
}
export interface MarketSeries {
  id: string;
  label: string;
  unit: string;
  provider: string;
  sourceUrl: string;
  fetchedAt: string | null;
  points: FxPoint[];
  availableFrom: string | null;
  availableTo: string | null;
  stale: boolean;
  error?: string;
}
export interface Notification {
  translation?: NewsTranslation;
  id: string;
  eventId: string;
  domain: string;
  createdAt: string;
  readAt: string | null;
  headline: string;
  sourceName: string;
  importance: string;
  watched: boolean;
}
export interface BriefSection {
  title: string;
  events: {
    id: string;
    headline: string;
    sourceName: string;
    url: string;
    directHeadlineLink?: boolean;
    originalLanguage?: string;
    translation?: NewsTranslation;
  }[];
}
export interface DailyBrief {
  date: string;
  generatedAt: string;
  eventCount: number;
  sections: BriefSection[];
  questions: string[];
}
export interface Env {
  TRANSLATION_ENABLED?: string;
  AI?: { run(model: string, input: Record<string, unknown>): Promise<unknown> };
  INGESTION_RUNNER?: "cloudflare" | "github";
  GITHUB_NEWS_TRIGGER_TOKEN?: string;
  API_RATE_LIMITER?: {
    limit(input: { key: string }): Promise<{ success: boolean }>;
  };
  LOGIN_RATE_LIMITER?: {
    limit(input: { key: string }): Promise<{ success: boolean }>;
  };
  NOTE_WRITE_LIMITER?: {
    limit(input: { key: string }): Promise<{ success: boolean }>;
  };
  DB: D1Database;
  SELF?: Fetcher;
  DATABASE_PROVIDER?: "d1" | "turso" | string;
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
  ASSETS: Fetcher;
  ENVIRONMENT: string;
  AUTH_MODE?: string;
  BASIC_AUTH_USERNAME?: string;
  BASIC_AUTH_PASSWORD?: string;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  FEED_CONTACT?: string;
}
