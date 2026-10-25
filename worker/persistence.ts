import type { Database } from "../shared/database";
import type { Article, InvestmentEvent } from "../shared/types";
import { stableId } from "./intelligence";
import { SOURCES } from "./providers";
import { sameInvestment } from "./event-identity";
// Set-based inserts keep a full feed within D1's per-invocation query budget.
// All inserts for a feed, including unread state, are one atomic transaction.
export async function persistRecords(
  db: Database,
  articles: Article[],
  events: InvestmentEvent[],
) {
  const existing = await db
    .prepare(
      "SELECT a.id,a.cluster_id,e.id event_id,(SELECT json_group_array(domain) FROM event_domains WHERE event_id=a.cluster_id) domains FROM articles a LEFT JOIN events e ON e.id=a.cluster_id WHERE a.id IN (SELECT json_extract(value,'$.id') FROM json_each(?))",
    )
    .bind(JSON.stringify(articles.map((a) => ({ id: a.id }))))
    .all<{
      id: string;
      cluster_id: string;
      event_id: string | null;
      domains: string;
    }>();
  const canonicalClusters = new Map(
    existing.results.map((a) => [a.id, a.cluster_id]),
  );
  // Multiple feeds in one transaction can report the same URL with different
  // titles. Give every occurrence the first cluster, as serial inserts do.
  for (const article of articles)
    if (!canonicalClusters.has(article.id))
      canonicalClusters.set(article.id, article.clusterId);
  const remap = new Map(
    articles
      .filter((a) => canonicalClusters.get(a.id) !== a.clusterId)
      .map((a) => [a.clusterId, canonicalClusters.get(a.id)!]),
  );
  articles = articles.map((a) => ({
    ...a,
    clusterId: remap.get(a.clusterId) ?? a.clusterId,
  }));
  events = events.map((e) => ({
    ...e,
    id: remap.get(e.id) ?? e.id,
    clusterId: remap.get(e.clusterId) ?? e.clusterId,
  }));
  // Repeated non-conditional feeds usually contain the same URLs. They need
  // neither candidate-window scans nor another multi-table insert transaction.
  const existingArticles = new Map(existing.results.map((a) => [a.id, a]));
  articles = articles.filter((a) => {
    const known = existingArticles.get(a.id);
    if (!known) return true;
    const domains = new Set(JSON.parse(known.domains ?? "[]") as string[]);
    return events.some(
      (event) =>
        event.id === a.clusterId &&
        (!known.event_id || event.domains.some((d) => !domains.has(d))),
    );
  });
  if (!articles.length) return { articles: 0, events: 0 };
  const incomingClusters = new Set(articles.map((a) => a.clusterId));
  events = events.filter((e) => incomingClusters.has(e.id));
  // Exact URL/title identities take precedence. Additional matches require explicit
  // named counterparties, compatible amounts/status and a narrow publication window.
  const dates = events
    .filter((e) => e.capitalKind !== "none" && e.publishedAt)
    .map((e) => Date.parse(e.publishedAt!))
    .filter(Number.isFinite);
  const windowStart = dates.length
    ? new Date(Math.min(...dates) - 3 * 864e5).toISOString()
    : "";
  const windowEnd = dates.length
    ? new Date(Math.max(...dates) + 3 * 864e5).toISOString()
    : "";
  const candidates = await db
    .prepare(
      "SELECT id,record FROM events WHERE id IN (SELECT json_extract(value,'$.id') FROM json_each(?)) UNION SELECT id,record FROM (SELECT id,record FROM events WHERE capital_kind!='none' AND COALESCE(published_at,detected_at)>=? AND COALESCE(published_at,detected_at)<=? ORDER BY COALESCE(published_at,detected_at) DESC LIMIT 500)",
    )
    .bind(
      JSON.stringify(events.map((e) => ({ id: e.id }))),
      windowStart,
      windowEnd,
    )
    .all<{ id: string; record: string }>();
  const known = candidates.results.map(
    (r) => JSON.parse(r.record) as InvestmentEvent,
  );
  const existingIds = new Set(candidates.results.map((r) => r.id));
  const matched = new Map<string, string>();
  for (const event of events) {
    const exact = known.find((k) => k.id === event.id);
    if (exact) continue;
    const matches = known.filter((k) => sameInvestment(event, k));
    if (matches.length === 1) matched.set(event.id, matches[0].id);
    else if (!matches.length) known.push(event);
  }
  articles = articles.map((article) => {
    const id = matched.get(article.clusterId);
    return id
      ? {
          ...article,
          clusterId: id,
          clusterMatch: {
            method: "transaction_identity",
            originalClusterId: article.clusterId,
            canonicalEventId: id,
          },
        }
      : article;
  });
  events = events.map((event) => ({
    ...event,
    id: matched.get(event.id) ?? event.id,
    clusterId: matched.get(event.clusterId) ?? event.clusterId,
  }));
  const newNotifications = JSON.stringify(
    events.filter(
      (e) =>
        !existingIds.has(e.id) &&
        (!e.publishedAt ||
          Date.parse(e.publishedAt) >= Date.parse(e.fetchedAt) - 30 * 864e5),
    ),
  );
  const a = JSON.stringify(articles),
    e = JSON.stringify(events),
    at = new Date().toISOString();
  const entities = await Promise.all(
    events
      .filter((e) => e.investor || e.recipient)
      .map(async (e) => {
        const name = e.investor ?? e.recipient!;
        return {
          id: await stableId(name.toLowerCase()),
          name,
          type: e.investorType,
          eventId: e.id,
          role: e.investor ? "investor" : "recipient",
        };
      }),
  );
  const en = JSON.stringify(entities);
  const officialSources = JSON.stringify(
    SOURCES.filter(
      (s) => s.reliability === "official" || s.reliability === "issuer_release",
    ).map((s) => ({ id: s.id, name: s.name, kind: s.reliability })),
  );
  const result = await db.batch([
    db
      .prepare(
        "INSERT OR IGNORE INTO news_clusters(id,created_at) SELECT json_extract(value,'$.clusterId'),? FROM json_each(?)",
      )
      .bind(at, a),
    db
      .prepare(
        "INSERT OR IGNORE INTO articles(id,cluster_id,source_id,canonical_url,headline,summary,published_at,fetched_at,record) SELECT json_extract(value,'$.id'),json_extract(value,'$.clusterId'),json_extract(value,'$.sourceId'),json_extract(value,'$.url'),json_extract(value,'$.headline'),json_extract(value,'$.summary'),json_extract(value,'$.publishedAt'),json_extract(value,'$.fetchedAt'),value FROM json_each(?)",
      )
      .bind(a),
    db
      .prepare(
        "INSERT OR IGNORE INTO events(id,headline,summary,published_at,detected_at,occurrence_at,announcement_at,completion_at,status,verification,capital_kind,amount,currency,investor,importance,record) SELECT json_extract(value,'$.id'),json_extract(value,'$.headline'),json_extract(value,'$.summary'),json_extract(value,'$.publishedAt'),json_extract(value,'$.fetchedAt'),json_extract(value,'$.occurredAt'),json_extract(value,'$.announcedAt'),json_extract(value,'$.completedAt'),json_extract(value,'$.status'),json_extract(value,'$.verification'),json_extract(value,'$.capitalKind'),json_extract(value,'$.amount'),json_extract(value,'$.currency'),json_extract(value,'$.investor'),json_extract(value,'$.importance'),value FROM json_each(?)",
      )
      .bind(e),
    db
      .prepare(
        "INSERT OR IGNORE INTO event_sources(event_id,article_id) SELECT json_extract(value,'$.clusterId'),json_extract(value,'$.id') FROM json_each(?) WHERE EXISTS(SELECT 1 FROM events WHERE id=json_extract(value,'$.clusterId'))",
      )
      .bind(a),
    db
      .prepare(
        "INSERT OR IGNORE INTO event_domains(event_id,domain) SELECT json_extract(e.value,'$.id'),d.value FROM json_each(?) e,json_each(e.value,'$.domains') d",
      )
      .bind(e),
    db
      .prepare(
        "UPDATE events SET record=json_set(record,'$.domains',json((SELECT json_group_array(domain) FROM event_domains WHERE event_id=events.id))) WHERE id IN (SELECT json_extract(value,'$.id') FROM json_each(?))",
      )
      .bind(e),
    db
      .prepare(
        `UPDATE events SET record=json_set(record,'$.officialEvidence',json((
          SELECT json_group_array(json_object(
            'sourceId',a.source_id,'sourceName',json_extract(o.value,'$.name'),
            'url',a.canonical_url,'publishedAt',a.published_at,
            'kind',json_extract(o.value,'$.kind'),
            'method',CASE WHEN json_extract(a.record,'$.clusterMatch.method')='transaction_identity' THEN 'transaction_identity' ELSE 'exact_identity' END
          )) FROM event_sources es JOIN articles a ON a.id=es.article_id
          JOIN json_each(?) o ON json_extract(o.value,'$.id')=a.source_id
          WHERE es.event_id=events.id
        ))) WHERE id IN (SELECT json_extract(value,'$.id') FROM json_each(?))`,
      )
      .bind(officialSources, e),
    db
      .prepare(
        "INSERT OR IGNORE INTO notifications(id,user_id,event_id,domain,created_at) SELECT u.id||':'||json_extract(e.value,'$.id')||':'||d.value,u.id,json_extract(e.value,'$.id'),d.value,json_extract(e.value,'$.fetchedAt') FROM users u,json_each(?) e,json_each(e.value,'$.domains') d",
      )
      .bind(newNotifications),
    db
      .prepare(
        "INSERT OR IGNORE INTO event_timelines(id,event_id,label,at,kind,source_url) SELECT json_extract(value,'$.id')||':publication',json_extract(value,'$.clusterId'),'Source published',json_extract(value,'$.publishedAt'),'publication',json_extract(value,'$.url') FROM json_each(?) WHERE json_extract(value,'$.publishedAt') IS NOT NULL AND EXISTS(SELECT 1 FROM events WHERE id=json_extract(value,'$.clusterId'))",
      )
      .bind(a),
    db
      .prepare(
        "INSERT OR IGNORE INTO event_timelines(id,event_id,label,at,kind,source_url) SELECT json_extract(value,'$.id')||':detection',json_extract(value,'$.id'),'First detected by CIO Atlas',json_extract(value,'$.fetchedAt'),'detection',json_extract(value,'$.url') FROM json_each(?)",
      )
      .bind(e),
    db
      .prepare(
        "INSERT OR IGNORE INTO entities(id,name,type) SELECT json_extract(value,'$.id'),json_extract(value,'$.name'),json_extract(value,'$.type') FROM json_each(?)",
      )
      .bind(en),
    db
      .prepare(
        "INSERT OR IGNORE INTO investor_aliases(alias,entity_id) SELECT lower(json_extract(value,'$.name')),json_extract(value,'$.id') FROM json_each(?)",
      )
      .bind(en),
    db
      .prepare(
        "INSERT OR IGNORE INTO event_entities(event_id,entity_id,role) SELECT json_extract(value,'$.eventId'),json_extract(value,'$.id'),json_extract(value,'$.role') FROM json_each(?)",
      )
      .bind(en),
  ]);
  return {
    articles: result[1].meta.changes ?? 0,
    events: result[2].meta.changes ?? 0,
  };
}
