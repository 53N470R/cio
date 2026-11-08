import { feedCheckState } from "../shared/source-availability";
import { SOURCE_STATE_SQL } from "./source-state";
import catalogueManifest from "./catalogue-manifest.json";
import { CatalogueRegistrar } from "./catalogue-registration";
import type { Database } from "../shared/database";
import type {
  Article,
  DailyBrief,
  EventDetail,
  EventList,
  EventRecord,
  Filters,
  InvestmentEvent,
  SourceHealth,
  Statistics,
  Watch,
} from "../shared/types";
import { SOURCES, SOURCE_BY_ID, PUBLISHER_FEED_COUNTS } from "./providers";
import { persistRecords } from "./persistence";
const sourceDefinitions = SOURCE_BY_ID;
const catalogueRegistrar = new CatalogueRegistrar(SOURCES, catalogueManifest);
const registration = async () => ({ revision: catalogueManifest.revision });
const now = () => new Date().toISOString();
function articleRecord(row: any) {
  const record = JSON.parse(row.record);
  return {
    ...record,
    sourceName:
      sourceDefinitions.get(record.sourceId)?.name ?? record.sourceName,
  };
}
const records = (rows: any[]) =>
  rows.map((row) => {
    const record = articleRecord(row);
    return {
      ...record,
      verification: row.verification ?? record.verification,
      bookmarked: !!row.bookmarked,
      watched: !!row.watched,
      unread: !!row.unread,
    };
  }) as EventRecord[];
function filterSql(f: Filters, user = ""): { sql: string; args: any[] } {
  const parts: string[] = ["1=1"];
  const args: any[] = [];
  if (f.domain && f.domain !== "global") {
    if (f.domain === "private-markets") {
      // Reuse indexed classifications immediately; no historical-table rewrite.
      parts.push("e.id IN (SELECT event_id FROM event_domains WHERE domain IN (?,?,?) UNION SELECT d.event_id FROM event_domains d JOIN events p ON p.id=d.event_id WHERE d.domain=? AND (p.capital_kind!='none' OR instr(lower(p.headline),'venture capital')>0 OR instr(lower(p.headline),'venture fund')>0 OR instr(lower(p.headline),'funding')>0 OR instr(lower(p.headline),'fundrais')>0 OR instr(lower(p.headline),'investment')>0 OR instr(lower(p.headline),'valuation')>0))");
      args.push("private-markets", "private-equity", "private-credit", "venture-capital");
    } else {
      parts.push("EXISTS (SELECT 1 FROM event_domains d WHERE d.event_id=e.id AND d.domain=?)");
      args.push(f.domain);
    }
  }
  if (f.q?.trim()) {
    // Literal, ANDed words span headline and structured classification fields.
    // Values stay bound parameters: SQL wildcards and punctuation are literal.
    const searchable =
      "e.headline||' '||e.summary||' '||COALESCE(e.investor,'')||' '||COALESCE(json_extract(e.record,'$.recipient'),'')||' '||COALESCE(json_extract(e.record,'$.geographies'),'')||' '||replace(COALESCE(json_extract(e.record,'$.domains'),''),'-',' ')||' '||COALESCE(json_extract(e.record,'$.investorType'),'')||' '||COALESCE(json_extract(e.record,'$.eventType'),'')";
    for (const word of f.q.trim().split(/\s+/).slice(0, 20)) {
      parts.push(`instr(lower(${searchable}),lower(?))>0`);
      args.push(word);
    }
  }
  if (f.datedOnly) parts.push("e.published_at IS NOT NULL");
  if (f.from) {
    parts.push("COALESCE(e.published_at,e.detected_at)>=?");
    args.push(f.from);
  }
  if (f.to) {
    parts.push("COALESCE(e.published_at,e.detected_at)<=?");
    args.push(f.to);
  }
  if (f.status) {
    parts.push("e.status=?");
    args.push(f.status);
  }
  if (f.verification) {
    parts.push("e.verification=?");
    args.push(f.verification);
  }
  if (f.bookmarked) {
    parts.push(
      "EXISTS (SELECT 1 FROM bookmarks b WHERE b.event_id=e.id AND b.user_id=?)",
    );
    args.push(user);
  }
  if (f.watched) {
    parts.push(
      "EXISTS (SELECT 1 FROM watchlists w WHERE w.user_id=? AND instr(lower(e.headline||' '||e.summary),lower(w.term))>0)",
    );
    args.push(user);
  }
  if (f.unread) {
    parts.push(
      "EXISTS (SELECT 1 FROM notifications n WHERE n.event_id=e.id AND n.user_id=? AND n.read_at IS NULL)",
    );
    args.push(user);
  }
  return { sql: parts.join(" AND "), args };
}
export class Store {
  constructor(public db: Database, readonly boundedRegistration = false) {}
  async rows<T = any>(sql: string, ...args: any[]): Promise<T[]> {
    return (
      await this.db
        .prepare(sql)
        .bind(...args)
        .all<T>()
    ).results;
  }
  async initializeSources() {
    do {
      const result = await catalogueRegistrar.ensure(this.db, 4);
      if (result.status === "ready") return true;
      if (result.status === "superseded") return false;
      if (this.boundedRegistration) return false;
    } while (true);
  }
  async ensureUser(user: string) {
    const r = await this.db
      .prepare("INSERT OR IGNORE INTO users(id,created_at) VALUES(?,?)")
      .bind(user, now())
      .run();
    if (r.meta.changes)
      await this.db
        .prepare(
          "INSERT OR IGNORE INTO notifications(id,user_id,event_id,domain,created_at) SELECT ?||':'||e.id||':'||d.domain,?,e.id,d.domain,e.detected_at FROM events e JOIN event_domains d ON d.event_id=e.id WHERE COALESCE(e.published_at,e.detected_at)>=?",
        )
        .bind(user, user, new Date(Date.now() - 30 * 864e5).toISOString())
        .run();
  }
  async saveArticle(article: Article, event: InvestmentEvent | null) {
    const result = await persistRecords(
      this.db,
      [article],
      event ? [event] : [],
    );
    return { article: !!result.articles, event: !!result.events };
  }
  async events(user: string, f: Filters): Promise<EventList> {
    const { sql, args } = filterSql(f, user);
    const page = f.page ?? 1,
      limit = f.limit ?? 30;
    const [items, total] = await Promise.all([
      this.rows(
        `SELECT e.record,e.verification,EXISTS(SELECT 1 FROM bookmarks b WHERE b.event_id=e.id AND b.user_id=?) bookmarked,EXISTS(SELECT 1 FROM notifications n WHERE n.event_id=e.id AND n.user_id=? AND n.read_at IS NULL) unread,EXISTS(SELECT 1 FROM watchlists w WHERE w.user_id=? AND instr(lower(e.headline||' '||e.summary),lower(w.term))>0) watched FROM events e WHERE ${sql} ORDER BY COALESCE(e.published_at,e.detected_at) DESC,e.id LIMIT ? OFFSET ?`,
        user,
        user,
        user,
        ...args,
        limit,
        (page - 1) * limit,
      ),
      Promise.resolve().then(() => this.db
        .prepare(`SELECT COUNT(*) total FROM events e WHERE ${sql}`)
        .bind(...args)
        .first<number>("total")),
    ]);
    return { items: records(items), total: total ?? 0, page, limit };
  }
  async unreadCounts(user: string): Promise<Record<string, number>> {
    return Object.fromEntries(
      (
        await this.rows(
          "SELECT domain,COUNT(DISTINCT event_id) count FROM notifications WHERE user_id=? AND read_at IS NULL GROUP BY domain",
          user,
        )
      ).map((x) => [x.domain, x.count]),
    );
  }
  async detail(user: string, id: string): Promise<EventDetail | null> {
    const row = await this.db
      .prepare(
        "SELECT record,verification,EXISTS(SELECT 1 FROM bookmarks WHERE user_id=? AND event_id=events.id) bookmarked FROM events WHERE id=?",
      )
      .bind(user, id)
      .first<any>();
    if (!row) return null;
    const [sources, timeline, related] = await Promise.all([
      this.rows(
        "SELECT a.record FROM articles a JOIN event_sources s ON s.article_id=a.id WHERE s.event_id=? ORDER BY a.fetched_at",
        id,
      ),
      this.rows(
        "SELECT id,label,at,kind,source_url sourceUrl FROM event_timelines WHERE event_id=? ORDER BY at",
        id,
      ),
      this.events(user, {
        domain: JSON.parse(row.record).domains.find(
          (d: string) => d !== "global",
        ),
        limit: 6,
      }),
    ]);
    return {
      event: records([row])[0],
      sources: sources.map(articleRecord),
      timeline,
      related: related.items.filter((x) => x.id !== id).slice(0, 4),
    };
  }
  async markRead(user: string, event?: string) {
    await this.db
      .prepare(
        `UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL${event ? " AND event_id=?" : ""}`,
      )
      .bind(now(), user, ...(event ? [event] : []))
      .run();
  }
  async statistics(f: Filters, user = ""): Promise<Statistics> {
    const { sql, args } = filterSql(f, user);
    const [base, capital, sectors, geographies, investors, activity] =
      await Promise.all([
        this.db
          .prepare(
            `SELECT COUNT(*) eventCount,COALESCE(SUM(e.verification='verified'),0) verifiedCount,COALESCE(SUM(e.verification='source_supported'),0) supportedCount,COALESCE(SUM(e.verification='review_required'),0) reviewCount,COALESCE(SUM(e.status='announced'),0) announcedCount,COALESCE(SUM(e.status='completed'),0) completedCount,COALESCE(SUM(e.capital_kind!='none' AND e.amount IS NULL),0) undisclosedCount FROM events e WHERE ${sql}`,
          )
          .bind(...args)
          .first<any>(),
        this.rows(
          `SELECT currency,capital_kind kind,status,SUM(amount) value,COUNT(*) count FROM events e WHERE ${sql} AND amount IS NOT NULL AND currency IS NOT NULL AND verification!='review_required' AND capital_kind!='none' GROUP BY currency,capital_kind,status ORDER BY value DESC`,
          ...args,
        ),
        this.rows(
          `SELECT d.domain name,COUNT(DISTINCT e.id) count FROM events e JOIN event_domains d ON d.event_id=e.id WHERE ${sql} AND d.domain NOT IN ('global','capital-flows','deals','gcc') GROUP BY d.domain ORDER BY count DESC`,
          ...args,
        ),
        this.rows(
          `SELECT g.value name,COUNT(DISTINCT e.id) count FROM events e,json_each(e.record,'$.geographies') g WHERE ${sql} GROUP BY g.value ORDER BY count DESC`,
          ...args,
        ),
        this.rows(
          `SELECT investor name,COUNT(*) count FROM events e WHERE ${sql} AND investor IS NOT NULL GROUP BY investor ORDER BY count DESC LIMIT 8`,
          ...args,
        ),
        this.rows(
          `SELECT substr(COALESCE(published_at,detected_at),1,10) date,COUNT(*) count FROM events e WHERE ${sql} GROUP BY date ORDER BY date`,
          ...args,
        ),
      ]);
    return { ...base, capital, sectors, geographies, investors, activity };
  }
  async bookmark(user: string, event: string, enabled: boolean) {
    await (
      enabled
        ? this.db
            .prepare(
              "INSERT OR IGNORE INTO bookmarks(user_id,event_id,created_at) VALUES(?,?,?)",
            )
            .bind(user, event, now())
        : this.db
            .prepare("DELETE FROM bookmarks WHERE user_id=? AND event_id=?")
            .bind(user, event)
    ).run();
  }
  async addWatch(user: string, term: string, kind: string) {
    await this.db
      .prepare(
        "INSERT OR IGNORE INTO watchlists(id,user_id,term,kind,created_at) VALUES(?,?,?,?,?)",
      )
      .bind(crypto.randomUUID(), user, term, kind, now())
      .run();
  }
  async removeWatch(user: string, id: string) {
    await this.db
      .prepare("DELETE FROM watchlists WHERE id=? AND user_id=?")
      .bind(id, user)
      .run();
  }
  async watches(user: string): Promise<Watch[]> {
    return this.rows(
      "SELECT w.id,w.term,w.kind,w.created_at createdAt,(SELECT COUNT(*) FROM events e WHERE instr(lower(e.headline||' '||e.summary),lower(w.term))>0) relatedCount,(SELECT COUNT(DISTINCT n.event_id) FROM notifications n JOIN events e ON e.id=n.event_id WHERE n.user_id=w.user_id AND n.read_at IS NULL AND instr(lower(e.headline||' '||e.summary),lower(w.term))>0) unreadCount FROM watchlists w WHERE w.user_id=? ORDER BY w.created_at DESC",
      user,
    );
  }
  async savePreferences(user: string, value: Record<string, unknown>) {
    await this.db
      .prepare(
        "INSERT INTO preferences(user_id,record,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET record=excluded.record,updated_at=excluded.updated_at",
      )
      .bind(user, JSON.stringify(value), now())
      .run();
  }
  async preferences(user: string): Promise<Record<string, unknown>> {
    const row = await this.db
      .prepare("SELECT record FROM preferences WHERE user_id=?")
      .bind(user)
      .first<string>("record");
    return row ? JSON.parse(row) : {};
  }
  async acquireLease(owner: string, at: string) {
    const r = await this.db
      .prepare(
        "INSERT INTO leases(id,owner,expires_at) VALUES('ingestion',?,?) ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,expires_at=excluded.expires_at WHERE leases.expires_at<=?",
      )
      .bind(owner, new Date(Date.parse(at) + 120000).toISOString(), at)
      .run();
    return !!r.meta.changes;
  }
  async releaseLease(owner: string) {
    await this.db
      .prepare("DELETE FROM leases WHERE id='ingestion' AND owner=?")
      .bind(owner)
      .run();
  }
  async renewLease(owner: string, at: string) {
    const r = await this.db
      .prepare(
        "UPDATE leases SET expires_at=? WHERE id='ingestion' AND owner=? AND expires_at>?",
      )
      .bind(new Date(Date.parse(at) + 120000).toISOString(), owner, at)
      .run();
    return !!r.meta.changes;
  }
  async claimFeedChecks(at: string, limit = 4) {
    const { revision } = await registration();
    const claimed = await this.rows<{ id: string }>(
      "UPDATE sources SET definition=json_set(definition,'$._probeAfter',?) WHERE id IN (SELECT id FROM sources WHERE json_extract(definition,'$._catalogueRevision')=? AND last_attempt IS NULL AND COALESCE(json_extract(definition,'$._probeAfter'),'')<=? AND json_extract(definition,'$._probeAt') IS NULL LIMIT ?) RETURNING id",
      new Date(Date.parse(at) + 120000).toISOString(), revision, at, limit,
    );
    return this.sourceHealth(claimed.map(row => row.id));
  }
  async dueSourceHealth(at: string, limit: number): Promise<SourceHealth[]> {
    const { revision } = await registration();
    const ids = await this.rows<{ id: string }>(
      "SELECT id FROM sources WHERE json_extract(definition,'$._catalogueRevision')=? AND COALESCE(next_fetch,'')<=? ORDER BY COALESCE(next_fetch,''),id LIMIT ?",
      revision, at, limit,
    );
    return this.sourceHealth(ids.map(row => row.id));
  }
  async sourceSummary() {
    // Aggregate in the database: transferring every mutable state would still
    // make a large catalogue expensive to parse in a Free-plan Worker.
    const aggregate=(await this.rows<{
      feeds:number;publishers:number;available_feeds:number;failed_feeds:number;
      available_publishers:number;failed_publishers:number;
    }>(`WITH health AS (SELECT json_extract(definition,'$.publisherId') publisher,${SOURCE_STATE_SQL} state FROM sources WHERE json_extract(definition,'$._catalogueRevision')=?),
      publishers AS (SELECT publisher,count(*) feeds,sum(state='available') available,sum(state='pending') pending,sum(state='failed') failed FROM health GROUP BY publisher)
      SELECT COALESCE(sum(feeds),0) feeds,count(*) publishers,COALESCE(sum(available),0) available_feeds,COALESCE(sum(failed),0) failed_feeds,
      COALESCE(sum(available>0),0) available_publishers,COALESCE(sum(available=0 AND pending=0),0) failed_publishers FROM publishers`,catalogueManifest.revision))[0];
    if(aggregate.feeds===SOURCES.length)return {
      totalPublishers:aggregate.publishers,availablePublishers:aggregate.available_publishers,
      pendingPublishers:aggregate.publishers-aggregate.available_publishers-aggregate.failed_publishers,
      unavailablePublishers:aggregate.failed_publishers,totalFeeds:aggregate.feeds,
      availableFeeds:aggregate.available_feeds,pendingFeeds:aggregate.feeds-aggregate.available_feeds-aggregate.failed_feeds,
      failedFeeds:aggregate.failed_feeds,
    };
    // During staged activation, count existing valid health against the new
    // static IDs. Missing definitions remain pending; retired rows stay excluded.
    const rows = await this.rows<{
      id: string; last_attempt: string | null; last_success: string | null;
      failures: number; probe_at: string | null; probe_ok: number | null;
    }>("SELECT id,last_attempt,last_success,failures,json_extract(definition,'$._probeAt') probe_at,json_extract(definition,'$._probeOk') probe_ok FROM sources");
    const publishers=new Map<string,{available:boolean;failed:number}>();let availableFeeds=0,failedFeeds=0;
    for(const row of rows){
      const source=SOURCE_BY_ID.get(row.id);if(!source)continue;
      const state=feedCheckState({publisherId:source.publisherId,lastAttempt:row.last_attempt,lastSuccess:row.last_success,failures:row.failures,probeAt:row.probe_at,probeOk:!!row.probe_ok});
      const publisher=publishers.get(source.publisherId)??{available:false,failed:0};
      if(state.status==='available'){availableFeeds++;publisher.available=true;}
      if(state.status==='failed'){failedFeeds++;publisher.failed++;}
      publishers.set(source.publisherId,publisher);
    }
    let availablePublishers=0,unavailablePublishers=0;
    for(const [id,state] of publishers){if(state.available)availablePublishers++;else if(state.failed===PUBLISHER_FEED_COUNTS.get(id))unavailablePublishers++;}
    return {totalPublishers:PUBLISHER_FEED_COUNTS.size,availablePublishers,pendingPublishers:PUBLISHER_FEED_COUNTS.size-availablePublishers-unavailablePublishers,unavailablePublishers,
      totalFeeds:SOURCES.length,availableFeeds,pendingFeeds:SOURCES.length-availableFeeds-failedFeeds,failedFeeds};
  }
  async sourcePage(options: { limit: number; after?: string; status?: string }) {
    const revision = catalogueManifest.revision;
    const status = options.status ?? "all";
    const predicate = status === "all" ? "" : ` AND ${SOURCE_STATE_SQL}=?`;
    const values: unknown[] = status === "all" ? [revision] : [revision, status];
    const ids = await this.rows<{ id: string }>(
      `SELECT id FROM sources WHERE json_extract(definition,'$._catalogueRevision')=?${predicate} AND id>? ORDER BY id LIMIT ?`,
      ...values, options.after ?? "", options.limit + 1,
    );
    const hasMore = ids.length > options.limit;
    const page = ids.slice(0, options.limit);
    const total = options.after ? undefined : status === "all" ? SOURCES.length : await this.db.prepare(
      `SELECT count(*) total FROM sources WHERE json_extract(definition,'$._catalogueRevision')=?${predicate}`,
    ).bind(...values).first<number>("total");
    return { items: await this.sourceHealth(page.map(row => row.id)),
      after: hasMore ? page.at(-1)!.id : null, revision, total };
  }
  async sourceHealth(ids?: string[]): Promise<SourceHealth[]> {
    if (ids && !ids.length) return [];
    if (ids && ids.length > 100) throw Error("Source health lookup exceeds the 100-ID limit");
    const restriction = ids ? `WHERE s.id IN (${ids.map(() => "?").join(",")})` : "";
    return (
      await this
        .rows(`SELECT s.id,json_extract(s.definition,'$._probeAt') AS probe_at,json_extract(s.definition,'$._probeOk') AS probe_ok,json_extract(s.definition,'$._probeError') AS probe_error,s.etag,s.last_modified,s.last_attempt,s.last_success,s.last_published,s.next_fetch,s.failures,s.last_error,s.item_count,
      COALESCE((SELECT MAX(CAST(substr(r.id,length('history:'||s.id||':')+1) AS INTEGER)) FROM ingestion_runs r WHERE r.id >= 'history:'||s.id||':' AND r.id < 'history:'||s.id||';' AND r.id GLOB 'history:'||s.id||':[0-9]*' AND r.completed_at IS NOT NULL),0) AS history_page,
      (SELECT MAX(r.completed_at) FROM ingestion_runs r WHERE r.id >= 'history:'||s.id||':' AND r.id < 'history:'||s.id||';' AND r.id GLOB 'history:'||s.id||':[0-9]*') AS history_last_success,
      EXISTS(SELECT 1 FROM ingestion_runs r WHERE r.id='history:'||s.id||':complete' AND r.completed_at IS NOT NULL) AS history_complete
      FROM sources s ${restriction} ORDER BY s.id`, ...(ids ?? []))
    )
      .filter((s) => sourceDefinitions.has(s.id))
      .map((s) => ({
        ...sourceDefinitions.get(s.id)!,
        historyPage: s.history_page,
        historyLastSuccess: s.history_last_success,
        historyComplete: !!s.history_complete,
        probeAt: s.probe_at,
        probeOk: !!s.probe_ok,
        probeError: s.probe_error,
        lastAttempt: s.last_attempt,
        lastSuccess: s.last_success,
        lastPublished: s.last_published,
        nextFetch: s.last_attempt
          ? new Date(
              Math.max(
                Date.parse(s.next_fetch ?? s.last_attempt),
                Date.parse(s.last_attempt) +
                  sourceDefinitions.get(s.id)!.intervalSeconds * 1000,
              ),
            ).toISOString()
          : s.next_fetch,
        failures: s.failures,
        lastError: s.last_error,
        itemCount: s.item_count,
        etag: s.etag,
        lastModified: s.last_modified,
      }));
  }
  async review(id: string) {
    const row = await this.db
      .prepare("SELECT record FROM events WHERE id=?")
      .bind(id)
      .first<string>("record");
    if (!row) return false;
    const e = JSON.parse(row);
    e.verification = "verified";
    await this.db
      .prepare("UPDATE events SET verification='verified',record=? WHERE id=?")
      .bind(JSON.stringify(e), id)
      .run();
    return true;
  }
  async brief(date: string): Promise<DailyBrief> {
    const titles: [string, string[]][] = [
      ["Global developments", ["global"]],
      ["GCC capital movements", ["gcc"]],
      [
        "Private equity & private markets",
        ["private-equity", "private-credit", "venture-capital"],
      ],
      ["Family offices & institutions", ["family-offices", "sovereign-wealth"]],
      ["Oil & gas", ["oil-gas"]],
      [
        "Real estate & infrastructure",
        ["real-estate", "infrastructure", "energy-transition"],
      ],
      ["AI & technology", ["ai-technology"]],
      ["Macro risks", ["macro"]],
      ["Notable transactions", ["deals"]],
    ];
    const list = await this.events("", {
      from: `${date}T00:00:00.000Z`,
      to: `${date}T23:59:59.999Z`,
      limit: 100,
    });
    const brief: DailyBrief = {
      date,
      generatedAt: now(),
      eventCount: list.total,
      sections: titles.map(([title, domains]) => ({
        title,
        events: list.items
          .filter((e) => domains.some((d) => e.domains.includes(d)))
          .slice(0, 5)
          .map(({ id, headline, sourceName, url, directHeadlineLink }) => ({
            id,
            headline,
            sourceName,
            url,
            directHeadlineLink,
          })),
      })),
      questions: [
        "Which announcements have independent confirmation or regulatory filings?",
        "Which amounts are commitments, targets or completed transactions?",
        "What sources are missing from the observed GCC, US and India sample?",
      ],
    };
    await this.db
      .prepare(
        "INSERT INTO daily_briefs(id,date,generated_at,record) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET generated_at=excluded.generated_at,record=excluded.record",
      )
      .bind(date, date, brief.generatedAt, JSON.stringify(brief))
      .run();
    return brief;
  }
}
