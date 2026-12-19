import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Radio } from "lucide-react";
import { api, params } from "../api";
import type { Dashboard, EventList } from "../../shared/types";
import { DOMAIN_NAMES } from "../../shared/domains";
import {
  CapitalTable,
  Distribution,
  Empty,
  ErrorState,
  EventItem,
  Loading,
  Panel,
  StatCards,
} from "../components/Common";
import { FiltersBar, useFilters } from "../components/Filters";
import { MarketStrip } from "../components/Shell";
import { formatTime, usePreferences } from "../preferences";
function TemporaryPublicNews() {
  const snapshot = useQuery({
    queryKey: ["temporary-public-news"],
    queryFn: async () => {
      const response = await fetch("/temporary-news.json");
      if (!response.ok) throw new Error("Temporary feed unavailable");
      return await response.json() as {
        collectedAt: string;
        items: { title: string; url: string; source: string; publishedAt: string }[];
      };
    },
    staleTime: 3600000,
    refetchInterval: false,
  });
  if (snapshot.isPending) return <Loading />;
  if (!snapshot.data) return <Empty title="Temporary feed unavailable" detail="Please try again later." />;
  return <Panel title="Temporary public news">
    <p>Saved coverage is temporarily unavailable. This public snapshot was collected {new Date(snapshot.data.collectedAt).toLocaleString("en-IN", {timeZone: "Asia/Kolkata"})} IST.</p>
    <ul>{snapshot.data.items.map(item => <li key={item.url}>
      <a href={item.url} target="_blank" rel="noreferrer">{item.title} ↗</a>
      <p><small>{item.source} · {new Date(item.publishedAt).toLocaleDateString("en-IN", {timeZone: "Asia/Kolkata"})}</small></p>
    </li>)}</ul>
  </Panel>;
}

export function DashboardPage() {
  const { domain } = useParams();
  const [filters, set, period] = useFilters(
    "1",
  );
  const { value } = usePreferences();
  const saved = domain === "saved",
    isCommand = !domain;
  const queryFilters = {
    ...filters,
    domain: ["saved", "command"].includes(domain ?? "command")
      ? undefined
      : domain,
    bookmarked: saved || undefined,
  };
  const dashboard = useQuery({
    queryKey: ["dashboard", queryFilters],
    queryFn: () => api<Dashboard>(`/dashboard${params({ ...queryFilters, compactSources: "1" })}`),
  });
  const list = useQuery({
    queryKey: ["events", queryFilters],
    queryFn: () => api<EventList>(`/events${params(queryFilters)}`),
    enabled: !isCommand,
  });
  const title = saved
    ? "Saved Intelligence"
    : (DOMAIN_NAMES[domain ?? "command"] ?? "Intelligence");
  if (domain && !DOMAIN_NAMES[domain])
    return (
      <Empty
        title="Page not found"
        detail="Choose a research domain from the sidebar."
      />
    );
  return (
    <div className="page dashboard-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {isCommand
              ? "YOUR GLOBAL INVESTMENT PERSPECTIVE"
              : saved
                ? "PERSONAL RESEARCH LIBRARY"
                : "DOMAIN INTELLIGENCE"}
          </div>
          <h1>{title}</h1>
          <p>
            {isCommand
              ? "A measured view of institutional capital, strategic sectors and the developments that matter."
              : saved
                ? "Source-linked intelligence, saved to your private workspace."
                : "Structured events, disclosed activity and source-backed context from the observed dataset."}
          </p>
        </div>
        <div className="heading-aside">
          <span>
            {new Intl.DateTimeFormat("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: value.timezone,
            }).format(new Date())}
          </span>
          <small>
            {value.timezone} <span>·</span>{" "}
            {dashboard.data?.lastUpdate
              ? `Updated ${formatTime(dashboard.data.lastUpdate, value.timezone)}`
              : "Awaiting first ingestion"}
          </small>
        </div>
      </div>
      {isCommand && <details className="quiet-disclosure"><summary>Market context</summary><MarketStrip /></details>}
      <FiltersBar filters={filters} set={set} period={period} />
      {dashboard.isPending ? (
        <Loading />
      ) : dashboard.isError && (isCommand || domain === "global") ? (
        <TemporaryPublicNews />
      ) : dashboard.isError ? (
        <ErrorState error={dashboard.error} retry={() => dashboard.refetch()} />
      ) : (
        <>
          <details className="quiet-disclosure coverage-overview"><summary>Coverage overview</summary>
          <StatCards stats={dashboard.data.stats} />
          <div className="coverage-caption">
            <Radio size={12} />
            <span>
              Observed sample from {dashboard.data.configuredSourceCount ?? dashboard.data.sources.length} configured
              feeds. Publication and retrieval delays apply. Counts reflect the
              selected period.
            </span>
            <Link to="/sources">
              Coverage & methodology <ArrowUpRight size={12} />
            </Link>
          </div>
          </details>
          <div className="dashboard-columns">
            <div className="primary-column">
              <Panel
                title={
                  saved
                    ? "Bookmarked intelligence"
                    : isCommand
                      ? "Capital & institutional intelligence"
                      : "Latest domain activity"
                }
                eyebrow="THE INTELLIGENCE FEED"
                action={
                  <span className="counter-label">
                    {isCommand
                      ? dashboard.data.events.length
                      : (list.data?.total ?? "—")}{" "}
                    {isCommand ? "LATEST" : "RECORDS"}
                  </span>
                }
              >
                {list.isError && !isCommand ? (
                  <ErrorState error={list.error} />
                ) : list.isPending && !isCommand ? (
                  <Loading />
                ) : (isCommand
                    ? dashboard.data.events
                    : (list.data?.items ?? [])
                  ).length ? (
                  (isCommand
                    ? dashboard.data.events
                    : (list.data?.items ?? [])
                  ).map((event, index) => (
                    <EventItem event={event} index={index} key={event.id} />
                  ))
                ) : (
                  <Empty
                    title={
                      saved
                        ? "Your research library is empty"
                        : "No matching events in this period"
                    }
                    detail={
                      saved
                        ? "Bookmark an event to keep it here."
                        : "Refresh intelligence to check the enabled feeds, or broaden your reporting period."
                    }
                  />
                )}
                {!isCommand && !!list.data?.total && (
                  <div className="pagination">
                    <span>{list.data.total} stored records</span>
                    <button
                      disabled={list.data.page === 1}
                      onClick={() => set("page", String(list.data!.page - 1))}
                    >
                      Previous
                    </button>
                    <span>Page {list.data.page}</span>
                    <button
                      disabled={
                        list.data.page * list.data.limit >= list.data.total
                      }
                      onClick={() => set("page", String(list.data!.page + 1))}
                    >
                      Next
                    </button>
                  </div>
                )}
                {isCommand && (
                  <Link className="panel-link" to="/global">
                    View all global intelligence <ArrowUpRight size={13} />
                  </Link>
                )}
              </Panel>
              <Panel
                collapsible
                title="Disclosed capital activity"
                eyebrow="REPORTED VALUES"
              >
                <CapitalTable stats={dashboard.data.stats} />
              </Panel>
            </div>
            <details className="secondary-column quiet-disclosure"><summary>Sector, investor & geographic breakdown</summary>
              <Panel
                title="Sector & domain activity"
                eyebrow="WHERE ATTENTION IS MOVING"
              >
                <Distribution items={dashboard.data.stats.sectors} />
                <div className="panel-bottom">
                  Events can belong to multiple sectors. Capital totals count
                  each event once.
                </div>
              </Panel>
              <Panel
                title="Investor activity"
                eyebrow="DISCLOSED PARTICIPATION"
              >
                <Distribution
                  items={dashboard.data.stats.investors}
                  labels={false}
                />
                <div className="panel-bottom">
                  Ranked by observed event count, not assets under management.
                </div>
              </Panel>
              <Panel title="Geographic lens" eyebrow="OBSERVED COVERAGE">
                <Distribution
                  items={dashboard.data.stats.geographies}
                  labels={false}
                />
              </Panel>
              <div className="research-note">
                <span className="eyebrow">THE CIO LENS</span>
                <h3>Evidence before interpretation.</h3>
                <p>
                  Commitments, fund targets and completed acquisitions describe
                  different capital decisions. Keep their purpose and status in
                  view.
                </p>
                <Link to="/brief">
                  Read the daily brief <ArrowUpRight size={13} />
                </Link>
              </div>
            </details>
          </div>
        </>
      )}
    </div>
  );
}
