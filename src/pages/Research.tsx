import {displayHeadline, displaySummary} from "../../shared/translations";
import {TranslationNote} from "../components/TranslationNote";
import institutionPublishers from "../../shared/institution-publishers.json";
import middleEastPublishers from "../../shared/middle-east-publishers.json";
import { REQUIRED_PUBLISHERS } from "../../shared/required-publishers";
import { sourceAvailability, feedCheckState } from "../../shared/source-availability";
import { INGESTION_POLICY } from "../../shared/ingestion-policy";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Check,
  CheckCheck,
  Plus,
  Trash2,
  ShieldCheck,
  Download,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import { api, invalidate, params, write } from "../api";
import type {
  DailyBrief,
  EventList,
  Notification,
  SourceHealth,
  SourcePage,
  Watch,
} from "../../shared/types";
import { DOMAIN_NAMES } from "../../shared/domains";
import {
  Empty,
  ErrorState,
  EventItem,
  Loading,
  Panel,
} from "../components/Common";
import { formatTime, usePreferences } from "../preferences";
const MarketChart = lazy(() => import("../components/MarketChart"));
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function NotificationsPage() {
  const [unread, setUnread] = useState(false),
    [page, setPage] = useState(1);
  const { value } = usePreferences();
  const query = useQuery({
    queryKey: ["notifications", unread, page],
    queryFn: () =>
      api<{ items: Notification[]; total: number }>(
        `/notifications${params({ unread, page, limit: 30 })}`,
      ),
  });
  const mark = useMutation({
    mutationFn: (eventId?: string) =>
      write(
        "/notifications/read",
        "POST",
        eventId ? { eventId } : { all: true },
      ),
    onSuccess: invalidate,
  });
  return (
    <div className="page">
      <PageHeading
        eyebrow="YOUR ATTENTION, PRIORITIZED"
        title="Notification Center"
        description="New intelligence across your domains. Each event alerts once per domain; repeated coverage stays quiet."
        action={
          <button
            onClick={() => mark.mutate(undefined)}
            disabled={mark.isPending}
          >
            <CheckCheck size={14} /> Mark all as read
          </button>
        }
      />
      <div className="filter-bar">
        <div className="period-switch">
          <button
            className={!unread ? "selected" : ""}
            onClick={() => {
              setUnread(false);
              setPage(1);
            }}
          >
            All notifications
          </button>
          <button
            className={unread ? "selected" : ""}
            onClick={() => {
              setUnread(true);
              setPage(1);
            }}
          >
            Unread only
          </button>
        </div>
        <span className="muted">{query.data?.total ?? "—"} events</span>
      </div>
      {mark.isError && (
        <p role="alert" className="inline-alert">
          {mark.error.message}
        </p>
      )}
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} />
      ) : (
        <Panel title="Intelligence alerts">
          {query.data.items.length ? (
            query.data.items.map((n) => (
              <article
                className={`notification-row ${n.readAt ? "is-read" : ""}`}
                key={n.eventId}
              >
                <span className={!n.readAt ? "unread-dot" : "read-dot"} />
                <div>
                  <div className="event-meta">
                    <time>{formatTime(n.createdAt, value.timezone)}</time>
                    <span>
                      {n.importance === "high" ? "HIGH IMPORTANCE" : "NORMAL"}
                    </span>
                    {n.watched && <span className="watch-label">WATCHED</span>}
                  </div>
                  <Link to={`/event/${n.eventId}`} className="event-headline">
                    {displayHeadline(n)}
                  </Link>
                  <TranslationNote item={n} />
                  <div className="notification-domains">
                    {n.domain
                      .split(",")
                      .filter((d) => d !== "global")
                      .map((d) => (
                        <Link key={d} to={`/${d}`}>
                          {DOMAIN_NAMES[d] ?? d}
                        </Link>
                      ))}
                  </div>
                  <small>{n.sourceName}</small>
                </div>
                {!n.readAt ? (
                  <button
                    className="icon-button"
                    aria-label="Mark notification as read"
                    onClick={() => mark.mutate(n.eventId)}
                  >
                    <Check size={16} />
                  </button>
                ) : (
                  <span className="tag">Read</span>
                )}
              </article>
            ))
          ) : (
            <Empty
              title={unread ? "You’re up to date" : "No notifications yet"}
              detail="New classified events will appear here after ingestion."
            />
          )}
          <div className="pagination">
            <button disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <span>Page {page}</span>
            <button
              disabled={page * 30 >= query.data.total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </Panel>
      )}
    </div>
  );
}
export function WatchlistsPage() {
  const [term, setTerm] = useState(""),
    [kind, setKind] = useState("investor");
  const watches = useQuery({
    queryKey: ["watches"],
    queryFn: () => api<Watch[]>("/watchlists"),
  });
  const related = useQuery({
    queryKey: ["watched-events"],
    queryFn: () => api<EventList>("/events?watched=true&limit=30"),
  });
  const add = useMutation({
    mutationFn: () => write("/watchlists", "POST", { term, kind }),
    onSuccess: () => {
      setTerm("");
      void invalidate();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => write(`/watchlists/${id}`, "DELETE"),
    onSuccess: invalidate,
  });
  return (
    <div className="page">
      <PageHeading
        eyebrow="PERSONAL INTELLIGENCE"
        title="Watchlists"
        description="Track named institutions, companies, sectors, countries and themes across your observed intelligence."
      />
      <div className="dashboard-columns">
        <div className="primary-column">
          <Panel title="Watched developments" eyebrow="MATCHED TO YOUR TERMS">
            {related.isPending ? (
              <Loading />
            ) : related.isError ? (
              <ErrorState error={related.error} />
            ) : related.data.items.length ? (
              related.data.items.map((e) => <EventItem event={e} key={e.id} />)
            ) : (
              <Empty
                title="No matching developments"
                detail="Add a watch term. Matches use literal case-insensitive text in stored headlines and excerpts."
              />
            )}
          </Panel>
        </div>
        <aside>
          <Panel title="Add to watchlist">
            <form
              className="watch-form"
              onSubmit={(e) => {
                e.preventDefault();
                add.mutate();
              }}
            >
              <label>
                Institution, entity or theme
                <input
                  value={term}
                  minLength={2}
                  maxLength={80}
                  required
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="e.g. Mubadala, India, private credit"
                />
              </label>
              <label>
                Category
                <select value={kind} onChange={(e) => setKind(e.target.value)}>
                  {[
                    "investor",
                    "sector",
                    "company",
                    "commodity",
                    "country",
                    "theme",
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <button
                className="primary-button"
                disabled={add.isPending || term.trim().length < 2}
              >
                <Plus size={14} /> Add watch
              </button>
              {add.isError && <p role="alert">{add.error.message}</p>}
            </form>
          </Panel>
          <Panel title="Your watchlist">
            {watches.isPending ? (
              <Loading />
            ) : watches.isError ? (
              <ErrorState error={watches.error} />
            ) : watches.data.length ? (
              <div className="watch-items">
                {watches.data.map((w) => (
                  <div key={w.id}>
                    <div>
                      <strong>{w.term}</strong>
                      <small>
                        {w.kind} · {w.relatedCount} related events{" "}
                        {w.unreadCount ? `· ${w.unreadCount} unread` : ""}
                      </small>
                    </div>
                    <button
                      className="icon-button"
                      aria-label={`Remove watch ${w.term}`}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(w.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty title="No watch terms yet" />
            )}
            {remove.isError && (
              <p className="inline-alert" role="alert">
                {remove.error.message}
              </p>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
export function BriefPage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const { value } = usePreferences();
  const query = useQuery({
    queryKey: ["brief", date],
    queryFn: () => api<DailyBrief>(`/brief?date=${date}`),
  });
  return (
    <div className="page brief-page">
      <PageHeading
        eyebrow="THE DAILY RESEARCH AGENDA"
        title="CIO Daily Brief"
        description="A deterministic, source-linked readout of the stored dataset. Reporting day: UTC."
        action={
          <input
            aria-label="Brief date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        }
      />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} />
      ) : (
        <>
          <div className="brief-cover">
            <div>
              <span className="eyebrow">CIO ATLAS / DAILY EDITION</span>
              <h2>
                The institutional
                <br />
                perspective.
              </h2>
              <p>
                {query.data.eventCount} observed events published on {date}.
                <br />
                Generated {formatTime(query.data.generatedAt, value.timezone)}.
              </p>
            </div>
            <span className="brief-number">
              {date.slice(8)}
              <small>
                {new Date(date)
                  .toLocaleDateString("en", { month: "long", timeZone: "UTC" })
                  .toUpperCase()}
              </small>
            </span>
          </div>
          <div className="brief-grid">
            {query.data.sections.map((section, i) => (
              <Panel
                key={section.title}
                title={section.title}
                eyebrow={String(i + 1).padStart(2, "0")}
              >
                {section.events.length ? (
                  <ol className="brief-links">
                    {section.events.map((e) => (
                      <li key={e.id}>
                        <Link
                          to={e.directHeadlineLink ? e.url : `/event/${e.id}`}
                          target={e.directHeadlineLink ? "_blank" : undefined}
                          rel={e.directHeadlineLink ? "noreferrer" : undefined}
                        >
                          {displayHeadline(e)}
                        </Link>
                        <TranslationNote item={e} />
                        <a href={e.url} target="_blank" rel="noreferrer">
                          {e.sourceName}
                          <ArrowUpRight size={11} />
                        </a>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="brief-empty">
                    No matching observations in this reporting day.
                  </p>
                )}
              </Panel>
            ))}
          </div>
          <Panel
            title="Questions for further research"
            eyebrow="THE CIO AGENDA"
          >
            <ol className="research-questions">
              {query.data.questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          </Panel>
          <p className="methodology-note">
            Sections may reference the same event. Up to five source-linked
            items are selected per section from the latest 100 events on the
            reporting day. This briefing is a structured record selection, not
            AI-generated analysis or a comprehensive market summary.
          </p>
        </>
      )}
    </div>
  );
}
export function SourcesPage() {
  const { value } = usePreferences();
  const [statusFilter, setStatusFilter] = useState("all");
  const [cursorHistory, setCursorHistory] = useState<string[]>([]);
  const [showMiddleEast, setShowMiddleEast] = useState(false);
  const summary = useQuery({
    queryKey: ["source-summary"],
    refetchInterval: (query) => ((query.state.data as ReturnType<typeof sourceAvailability> | undefined)?.pendingPublishers ?? 0) > 0 ? 60_000 : 21_600_000,
    queryFn: () => api<ReturnType<typeof sourceAvailability> & {revision?:string}>("/source-summary"),
  });
  const cursor = cursorHistory.at(-1);
  useEffect(()=>setCursorHistory([]),[summary.data?.revision]);
  const query = useQuery({
    queryKey: ["source-pages", statusFilter, summary.data?.revision, cursor],
    enabled: !!summary.data,
    queryFn: () => api<SourcePage>(`/sources${params({limit:60,status:statusFilter,cursor})}`),
    refetchInterval: query => query.state.data?.initializing ? 10_000 : (summary.data?.pendingPublishers ?? 0)>0 ? 60_000 : 21_600_000,
  });
  const requested = useQuery({
    queryKey: ["requested-source-status",summary.data?.revision],
    queryFn: () => api<SourceHealth[]>("/sources?requested=1"),
    enabled: !!summary.data,
    refetchInterval: (summary.data?.pendingPublishers ?? 0)>0 ? 60_000 : 21_600_000,
  });
  const availability = summary.data ?? sourceAvailability([]);
  const filteredSources = query.data?.items ?? [];
  const requestedSources = requested.data ?? [];
  return (
    <div className="page">
      <PageHeading
        eyebrow="TRANSPARENCY & PROVENANCE"
        title="Data Sources"
        description={
          summary.data
            ? `${availability.availablePublishers}/${availability.totalPublishers} publishers available · ${availability.availableFeeds}/${availability.totalFeeds} feeds available. Unchecked feeds are not counted as available.`
            : "Real providers, their observed freshness and what each can support."
        }
      />
      <Panel
        collapsible title="Requested publishers"
        eyebrow="INDIVIDUAL CONNECTION STATUS"
      >
        <p>
          Each publisher is tracked separately. Reference links below are not
          counted as connected feeds.
        </p>
        {REQUIRED_PUBLISHERS.map((publisher) => {
          const feeds = requestedSources.filter(
            (source) =>
              new URL(source.website).hostname.replace(/^www\./, "") ===
              publisher.domain,
          );
          const available = feeds.some(
            (source) =>
              feedCheckState(source).status === "available",
          );
          return (
            <p key={publisher.domain}>
              <a href={publisher.website} target="_blank" rel="noreferrer">
                {publisher.name}
              </a>{" "}
              ·{" "}
              {available
                ? "Connected"
                : feeds.length
                  ? "Configured; awaiting successful check"
                  : publisher.blocker}
            </p>
          );
        })}
      </Panel>
      <Panel collapsible title="Requested investment institutions" eyebrow="OFFICIAL SOURCES & COVERAGE">
        <p>Direct official feeds are identified below. Reference pages are excluded from connected-source totals; coverage links search reporting already collected across the site.</p>
        {institutionPublishers.map((institution) => {
          const feeds = requestedSources.filter(source => (institution.sourceIds as string[]).includes(source.id));
          const connected = feeds.some(source => feedCheckState(source).status === "available");
          const failed = feeds.some(source => feedCheckState(source).status === "failed");
          return <p key={institution.domain}>
            <a href={institution.website} target="_blank" rel="noreferrer">{institution.name}</a>{" · "}
            {connected ? "Official feed connected" : failed ? "Official feed configured; latest production fetch failed" : institution.sourceIds.length ? "Official feed verified; production check pending" : `Reference only: ${institution.reason}`}
            {" · "}<Link to={`/?q=${encodeURIComponent(institution.query)}&period=all`}>Search collected coverage</Link>
          </p>;
        })}
      </Panel>
      <Panel collapsible title="Requested Middle East outlets" eyebrow={`${middleEastPublishers.length} REQUESTED ENTRIES`}>
        <p>Only configured feeds contribute to source totals. Reference links do not ingest news. News fetching starts daily at 9 am IST, subject to scheduler delays and the free run budget. Unprocessed feeds remain due; local verification does not guarantee production access.</p>
        <details onToggle={event=>setShowMiddleEast(event.currentTarget.open)}>
          <summary>View all {middleEastPublishers.length} outlets and connection status</summary>
          {showMiddleEast && middleEastPublishers.map((publisher) => {
            const feeds = requestedSources.filter((source) => (publisher.sourceIds as string[]).includes(source.id));
            const available = feeds.some((source) => feedCheckState(source).status === "available");
            const failed = feeds.some((source) => feedCheckState(source).status === "failed");
            return <p key={publisher.number}>
              <a href={publisher.website} target="_blank" rel="noreferrer">{publisher.name}</a>
              {" · "}{publisher.region}{" · "}
              {available ? "Connected" : failed ? "Configured; latest production fetch failed" : publisher.sourceIds.length ? "Configured; awaiting successful production check" : `Reference only: ${publisher.reason}`}
            </p>;
          })}
        </details>
      </Panel>
      {((summary.isError && summary.data) || (query.isError && query.data)) && (
        <p role="status" className="inline-alert">Showing saved source status because the latest refresh failed. Availability may have changed. <button className="text-button" onClick={() => {void summary.refetch(); void query.refetch();}}>Retry source refresh</button></p>
      )}
      {summary.isError && !summary.data ? <ErrorState error={summary.error} retry={()=>summary.refetch()} /> : query.isPending ? (
        <Loading />
      ) : query.isError && !query.data ? (
        <ErrorState error={query.error} />
      ) : (
        <>
          <label className="source-status-filter">Source status{" "}
            <select aria-label="Source status" value={statusFilter} onChange={event => {setStatusFilter(event.target.value);setCursorHistory([]);}}>
              <option value="all">All feeds ({availability.totalFeeds})</option>
              <option value="failed">Failed only ({availability.failedFeeds})</option>
              <option value="pending">Awaiting check ({availability.pendingFeeds})</option>
              <option value="available">Available ({availability.availableFeeds})</option>
            </select>
          </label>
          <p>Availability checks run independently from news processing. “Feed reachable · news pending” means the feed passed a real fetch and parser check; its investment records have not yet been imported. Initial check status refreshes here every minute.</p>
          {query.data?.initializing ? <p role="status">Preparing the complete source directory. Existing news remains available; this view refreshes automatically.</p> : !filteredSources.length && <p role="status">No feeds match this filter.</p>}
          <p>Showing {filteredSources.length} of {statusFilter === "all" ? availability.totalFeeds : statusFilter === "failed" ? availability.failedFeeds : statusFilter === "pending" ? availability.pendingFeeds : availability.availableFeeds} feeds in this filter.</p>
          <div className="source-cards">
            {filteredSources.map((s) => (
              <Panel
                collapsible
                key={s.id}
                title={s.name}
                eyebrow={
                  s.reliability === "official"
                    ? "OFFICIAL PRIMARY SOURCE"
                    : s.reliability === "editorial"
                      ? "EDITORIAL REPORTING"
                      : "ISSUER PRESS RELEASES"
                }
                action={
                  <span
                    className={`tag ${feedCheckState(s).status === "failed" ? "review_required" : feedCheckState(s).status === "available" ? "source_supported" : ""}`}
                  >
                    {feedCheckState(s).status === "failed"
                      ? "Fetch failed"
                      : feedCheckState(s).status === "available"
                        ? !s.lastAttempt ? "Feed reachable · news pending" : "Available"
                        : "Awaiting check"}
                  </span>
                }
              >
                <dl className="source-facts">
                  <div>
                    <dt>Latest connection check</dt>
                    <dd>{formatTime(feedCheckState(s).checkedAt, value.timezone)}</dd>
                  </div>
                  <div>
                    <dt>News last imported</dt>
                    <dd>{formatTime(s.lastSuccess, value.timezone)}</dd>
                  </div>
                  <div>
                    <dt>Latest source publication</dt>
                    <dd>{formatTime(s.lastPublished, value.timezone)}</dd>
                  </div>
                  <div>
                    <dt>Next eligible request</dt>
                    <dd>{formatTime(s.nextFetch, value.timezone)}</dd>
                  </div>
                  <div>
                    <dt>Provider interval</dt>
                    <dd>
                      {s.intervalSeconds / 60} minutes · conditional requests
                    </dd>
                  </div>
                  <div>
                    <dt>Last feed item count</dt>
                    <dd>{s.itemCount}</dd>
                  </div>
                </dl>
                {feedCheckState(s).error && (
                  <p className="inline-alert">
                    {feedCheckState(s).error} · Valid stored data is retained.
                  </p>
                )}
                <p className="source-policy">{s.contentPolicy}</p>
                <a
                  className="source-link"
                  href={s.website}
                  target="_blank"
                  rel="noreferrer"
                >
                  Provider & feed information <ArrowUpRight size={13} />
                </a>
              </Panel>
            ))}
          </div>
          <div className="pagination">
            <button className="text-button" disabled={!cursorHistory.length || query.isFetching} onClick={()=>setCursorHistory(pages=>pages.slice(0,-1))}>Previous sources</button>
            <span>Page {cursorHistory.length+1}</span>
            <button className="text-button" disabled={!query.data?.nextCursor || query.isFetching} onClick={()=>query.data?.nextCursor && setCursorHistory(pages=>[...pages,query.data!.nextCursor!])}>Next sources</button>
          </div>
          <Panel collapsible title="Coverage & methodology">
            <div className="prose">
              <p>The active list focuses on business, investment and sector coverage. Publisher familiarity varies by market. Feed-directory metadata is available under ODbL-1.0, with separate attribution for InfoBubble, GDELT, Tranco and Majestic (CC BY 3.0). <a href="/source-directory/index.json" target="_blank" rel="noreferrer">Download the active directory</a>{" · "}<a href="/source-directory/ATTRIBUTION.txt" target="_blank" rel="noreferrer">Attribution and license scope</a>{" · "}<a href="/source-directory/archive-index.json" target="_blank" rel="noreferrer">Inactive discovery archive</a>. Publisher content retains its own rights. New publisher identities are deduplicated by registered domain, name and feed content; separate sites can share an owner.</p>
              <p>
                All {availability.totalFeeds} configured feed endpoints from{" "}
                {availability.totalPublishers} publishers
                are available through the paginated directory. News is served from stored records.
                News fetching starts daily at 9 am IST. The daily job processes this active topic-focused list within its free workload budget; failures and unfinished feeds remain due. “Next eligible request” is the earliest permitted retry, not a reserved execution time. Provider failures and their actual check dates remain visible.
              </p>
              <p>
                Coverage is an observed sample of central banks, regulators,
                development agencies, infrastructure and energy institutions,
                Abu Dhabi announcements, Indian company filings, issuer releases
                and editorial startup and investment news. At most 40 items are
                read from each response; busy feeds may lose items between
                checks. Direct institutional feeds vary by provider; reference-only
                institutions are excluded from connected feed totals. Geography filters only show records actually found
                in these feeds.
              </p>
              <p>
                Rule-based extraction recognizes explicit monetary mentions and
                supported headline formats. Uncertain figures are flagged internally and
                are excluded from reported capital totals. Source-supported
                means the cited text supports the extraction; it is not
                independent verification.
              </p>
              <p>
                Repeated canonical links and normalized identical headlines are
                deduplicated. Supported transaction headlines also match by
                named parties, amount, currency, status and publication window.
                Ambiguous matches remain separate. Article excerpts
                are capped, attributed and linked to the original publication.
              </p>
              <p>
                Reuters, Bloomberg, Financial Times, The National and Zawya are
                not connected. Current CNBC status is shown individually above. No
                restricted pages are scraped. Historical currency context comes
                from the ECB’s daily reference-rate feed; WTI spot history comes
                from the U.S. Energy Information Administration.
              </p>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
export function SettingsPage() {
  const { value, set } = usePreferences();
  const [update, setUpdate] = useState(false),
    [install, setInstall] = useState<any>(null);
  useEffect(() => {
    const handler = () => setUpdate(true);
    const prompt = (e: Event) => {
      e.preventDefault();
      setInstall(e);
    };
    window.addEventListener("atlas-update", handler);
    window.addEventListener("beforeinstallprompt", prompt);
    return () => {
      window.removeEventListener("atlas-update", handler);
      window.removeEventListener("beforeinstallprompt", prompt);
    };
  }, []);
  return (
    <div className="page settings-page">
      <PageHeading
        eyebrow="YOUR RESEARCH ENVIRONMENT"
        title="Workspace Settings"
        description="Personal presentation preferences persist in your browser and private database."
      />
      <Panel title="Appearance & density">
        <div className="settings-row">
          <div>
            <strong>Visual theme</strong>
            <p>Restrained contrast for extended research sessions.</p>
          </div>
          <div className="mode-toggle">
            <button
              className={value.theme === "dark" ? "selected" : ""}
              onClick={() => set({ theme: "dark" })}
            >
              Dark
            </button>
            <button
              className={value.theme === "light" ? "selected" : ""}
              onClick={() => set({ theme: "light" })}
            >
              Light
            </button>
          </div>
        </div>
        <div className="settings-row">
          <div>
            <strong>Layout mode</strong>
            <p>Executive reading or a denser terminal workspace.</p>
          </div>
          <div className="mode-toggle">
            <button
              className={value.mode === "executive" ? "selected" : ""}
              onClick={() => set({ mode: "executive" })}
            >
              Executive
            </button>
            <button
              className={value.mode === "terminal" ? "selected" : ""}
              onClick={() => set({ mode: "terminal" })}
            >
              Terminal
            </button>
          </div>
        </div>
        <div className="settings-row">
          <div>
            <strong>Display timezone</strong>
            <p>Source publication, retrieval and notification timestamps.</p>
          </div>
          <select
            aria-label="Display timezone"
            value={value.timezone}
            onChange={(e) => set({ timezone: e.target.value })}
          >
            {[
              ...new Set([
                value.timezone,
                "Asia/Kolkata",
                "Asia/Dubai",
                "Asia/Riyadh",
                "Europe/London",
                "America/New_York",
                "UTC",
              ]),
            ].map((zone) => (
              <option key={zone}>{zone}</option>
            ))}
          </select>
        </div>
      </Panel>
      <Panel title="Install & updates">
        <div className="settings-row">
          <div>
            <strong>
              <Download size={15} /> Install CIO Atlas
            </strong>
            <p>
              Use the browser’s install menu in Chrome, Brave or a supported
              mobile browser. HTTPS is required outside localhost.
            </p>
          </div>
          {install && (
            <button onClick={() => install.prompt()}>Install app</button>
          )}
        </div>
        <div className="settings-row">
          <div>
            <strong>
              <WifiOff size={15} /> Offline behavior
            </strong>
            <p>
              Install assets remain available offline. Private intelligence and
              authenticated pages require a live connection and are never cached
              by the service worker.
            </p>
          </div>
        </div>
        {update && (
          <div className="settings-row">
            <p>A new version is available.</p>
            <button onClick={() => window.location.reload()}>
              Reload to update
            </button>
          </div>
        )}
      </Panel>
      <Panel collapsible title="Security">
        <div className="prose">
          <p>
            <ShieldCheck size={15} /> Production access requires a Cloudflare
            Access application and signed JWT verification on the Worker. API
            credentials stay on the server. There is no application password
            stored in your browser.
          </p>
          <p>
            The research assistant, advanced event studies and AI synthesis
            belong to a future phase and are not active.
          </p>
        </div>
      </Panel>
    </div>
  );
}
export function HealthPage() {
  const { value } = usePreferences();
  const query = useQuery({
    queryKey: ["health"],
    queryFn: () =>
      api<{
        environment: string;
        authentication: string;
        pollSeconds: number;
        providerIntervalSeconds: number;
        runs: any[];
        fetches: any[];
        sources: SourceHealth[];
      }>("/health?compact=1"),
  });
  return (
    <div className="page">
      <PageHeading
        eyebrow="PIPELINE OBSERVABILITY"
        title="System Health"
        description="A successful fetch is a transport result. It does not establish the accuracy of a report."
      />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} />
      ) : (
        <>
          <div className="health-grid">
            <div>
              <span>Environment</span>
              <strong>{query.data.environment}</strong>
            </div>
            <div>
              <span>Central scheduler</span>
              <strong>{query.data.pollSeconds}s target</strong>
            </div>
            <div>
              <span>Feed fetch interval</span>
              <strong>{query.data.providerIntervalSeconds}s minimum</strong>
            </div>
            <div>
              <span>Authentication</span>
              <strong>{query.data.authentication}</strong>
            </div>
          </div>
          <Panel title="Ingestion runs">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Started</th>
                    <th>Status</th>
                    <th className="numeric">New articles</th>
                    <th className="numeric">New events</th>
                    <th className="numeric">Provider failures</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.runs.map((r) => (
                    <tr key={r.id}>
                      <td>{formatTime(r.started_at, value.timezone)}</td>
                      <td>
                        {r.completed_at ? "Completed" : "Running / interrupted"}
                      </td>
                      <td className="numeric">{r.new_articles}</td>
                      <td className="numeric">{r.new_events}</td>
                      <td className="numeric">{r.failures}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!query.data.runs.length && (
                <Empty
                  title="No ingestion runs recorded"
                  detail="Use Refresh intelligence or start the scheduler."
                />
              )}
            </div>
          </Panel>
          <Panel collapsible title="Provider fetch diagnostics">
            <p>Initial checks, failures and recoveries are recorded here. Routine successful checks update source status without duplicating log rows.</p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>Checked</th>
                    <th>HTTP</th>
                    <th className="numeric">Feed items</th>
                    <th className="numeric">Duration</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.fetches.map((f) => (
                    <tr key={f.id}>
                      <td>{f.source_id}</td>
                      <td>{formatTime(f.fetched_at, value.timezone)}</td>
                      <td>{f.status ?? "—"}</td>
                      <td className="numeric">{f.item_count}</td>
                      <td className="numeric">{f.duration_ms}ms</td>
                      <td>
                        {f.error ??
                          (f.status === 304 ? "Not modified" : "Fetched")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
export function MarketsPage() {
  return (
    <div className="page">
      <PageHeading
        eyebrow="MARKETS AS CONTEXT"
        title="Commodities & FX"
        description="Daily ECB currency reference rates and EIA WTI spot prices, with source publication dates and missing sessions preserved."
      />
      <Panel title="Euro reference rates" eyebrow="ECB · HISTORICAL CONTEXT">
        <Suspense fallback={<Loading />}>
          <MarketChart />
        </Suspense>
      </Panel>
      <Panel collapsible title="Dataset availability">
        <div className="prose">
          <p>
            EUR/USD and EUR/INR: sourced ECB daily observations, approximately
            90 calendar days of history. Holidays and non-trading dates are
            absent rather than interpolated. Rate timestamps describe
            observation dates; retrieval time is shown separately.
          </p>
          <p>
            Brent, WTI, gold, public equity indices and Treasury yields are not
            connected. These values and candlestick charts will be enabled only
            with genuine, authorized time series.
          </p>
        </div>
      </Panel>
    </div>
  );
}
