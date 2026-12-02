import {RelatedNews} from "../components/RelatedNews";
import {displayHeadline, displaySummary} from "../../shared/translations";
import {TranslationNote} from "../components/TranslationNote";
import { lazy, Suspense, useEffect, useRef } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Eye } from "lucide-react";
import { api, invalidate, write } from "../api";
import type { EventDetail } from "../../shared/types";
import { DOMAIN_NAMES } from "../../shared/domains";
import {
  BookmarkButton,
  ErrorState,
  Loading,
  Money,
  Panel,
  Verification,
} from "../components/Common";
import { formatTime, usePreferences } from "../preferences";
const MarketChart = lazy(() => import("../components/MarketChart"));
export function DetailPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const showRelated = params.get("related") === "1";
  const { value } = usePreferences();
  const seen = useRef("");
  const query = useQuery({
    queryKey: ["event", id],
    queryFn: () => api<EventDetail>(`/events/${id}`),
  });
  useEffect(() => {
    if (query.data && id && seen.current !== id) {
      seen.current = id;
      void write("/notifications/read", "POST", { eventId: id })
        .then(invalidate)
        .catch(() => {});
    }
  }, [query.data, id]);
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} />;
  const e = query.data.event;
  const fields: [string, React.ReactNode][] = [
    ["Investor", e.investor ?? "Not identified"],
    ["Recipient / vehicle", e.recipient ?? "Not identified"],
    [
      "Disclosed amount",
      e.amount === null ? (
        "Undisclosed"
      ) : e.currency ? (
        <Money value={e.amount} currency={e.currency} />
      ) : (
        `${e.amountText} · currency unconfirmed`
      ),
    ],
    ["Capital category", e.capitalKind.replaceAll("_", " ")],
    ["Transaction status", e.status],
    ["Investor type", e.investorType ?? "Not confirmed"],
    ["Geography", e.geographies.join(" · ") || "Not identified"],
    [
      "Event occurrence",
      e.occurredAt
        ? formatTime(e.occurredAt, value.timezone)
        : "Exact date not recorded",
    ],
  ];
  return (
    <div className="page detail-page">
      <Link className="back-link" to="/global">
        <ArrowLeft size={14} /> Global intelligence
      </Link>
      <div className="detail-heading">
        <div className="eyebrow">
          INTELLIGENCE REPORT <span> / </span> {e.eventType.toUpperCase()}
        </div>
        <h1>{displayHeadline(e)}</h1>
        <TranslationNote item={e} />
        <div className="detail-meta">
          <a href={e.url} target="_blank" rel="noreferrer">
            {e.sourceName}
            <ArrowUpRight size={12} />
          </a>
          <span>Published {formatTime(e.publishedAt, value.timezone)}</span>
          <span>Retrieved {formatTime(e.fetchedAt, value.timezone)}</span>
          <Verification value={e.verification} />
          <BookmarkButton event={e} />
        </div>
        <nav className="event-actions" aria-label="Article sections">
          <Link className="news-action" aria-current={!showRelated ? "page" : undefined} to={`/event/${encodeURIComponent(e.id)}`}>Story summary</Link>
          <Link className="news-action news-action-related" aria-current={showRelated ? "page" : undefined} to={`/event/${encodeURIComponent(e.id)}?related=1`}>Related news</Link>
          <a className="news-action" href={e.url} target="_blank" rel="noreferrer">Original source</a>
        </nav>
        <div className="domain-tags">
          {e.domains
            .filter((d) => d !== "global")
            .map((d) => (
              <Link key={d} to={`/${d}`}>
                {DOMAIN_NAMES[d] ?? d}
              </Link>
            ))}
        </div>
      </div>
      {showRelated ? <RelatedNews key={e.id} eventId={e.id} source={{sourceName:e.sourceName,url:e.url}} /> : <div className="detail-columns">
        <div>
          <Panel title="Source summary" eyebrow="FACTUAL REPORTING">
            <p id="story-summary" className="source-summary" style={{scrollMarginTop:96}}>
              {displaySummary(e) ||
                "The source feed provided a headline only. Consult the original release for transaction details."}
            </p>
            <a
              className="source-link"
              href={e.url}
              target="_blank"
              rel="noreferrer"
            >
              Read the original source <ArrowUpRight size={14} />
            </a>
            <div className="panel-bottom">
              Feed excerpt only. Source statements and extraction have not been
              independently confirmed.
            </div>
          </Panel>
          <Panel
            title="Traceable sources"
            eyebrow={`${query.data.sources.length} SOURCE RECORDS`}
          >
            <div className="source-list">
              {query.data.sources.map((s) => (
                <a href={s.url} target="_blank" rel="noreferrer" key={s.id}>
                  <strong>
                    {s.sourceName}
                    <ArrowUpRight size={12} />
                  </strong>
                  <p>{displayHeadline(s)}</p>
                  <TranslationNote item={s} />
                  <small>
                    Published {formatTime(s.publishedAt, value.timezone)}
                    <br />
                    Retrieved {formatTime(s.fetchedAt, value.timezone)}
                  </small>
                </a>
              ))}
            </div>
          </Panel>
          {!!e.officialEvidence?.length && <Panel
            collapsible title="Official announcement cross-check"
            eyebrow="AUTOMATIC EVIDENCE MATCHING"
          >
            {e.officialEvidence?.length ? (
              <>
                <p>
                  Matching official or issuer announcements are linked below.
                  This supports the event identity; individual claims are not independently confirmed.
                </p>
                {e.officialEvidence.map((item) => (
                  <p key={item.url}>
                    <a href={item.url} target="_blank" rel="noreferrer">
                      {item.sourceName} ·{" "}
                      {item.kind === "official"
                        ? "Official outlet"
                        : "Issuer announcement"}{" "}
                      <ArrowUpRight size={12} />
                    </a>
                    <small>
                      {" "}
                      · Published {formatTime(
                        item.publishedAt,
                        value.timezone,
                      )}{" "}
                      · {item.method.replaceAll("_", " ")}
                    </small>
                  </p>
                ))}
              </>
            ) : null}
          </Panel>}
          <Panel title="Investment details" eyebrow="STRUCTURED EXTRACTION">
            <dl className="details-grid">
              {fields.map(([label, content]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{content}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel
            collapsible title="Historical market context"
            eyebrow="SOURCE-BACKED OBSERVATIONS"
          >
            <Suspense fallback={<Loading />}>
              <MarketChart
                anchor={e.announcedAt ?? e.publishedAt}
                anchorLabel={
                  e.announcedAt ? "Announcement" : "Source publication"
                }
                defaultCurrency={
                  e.domains.includes("oil-gas")
                    ? "WTI"
                    : e.geographies.includes("India")
                      ? "INR"
                      : "USD"
                }
              />
            </Suspense>
          </Panel>
          <Panel collapsible title="Documented timeline" eyebrow="KEEPING DATES DISTINCT">
            <div className="timeline">
              {query.data.timeline.map((item) => (
                <div key={item.id}>
                  <span className="timeline-dot" />
                  <time>{formatTime(item.at, value.timezone)}</time>
                  <strong>{item.label}</strong>
                  <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                    Source <ArrowUpRight size={11} />
                  </a>
                </div>
              ))}
            </div>
            <div className="panel-bottom">
              Publication and detection timestamps do not establish announcement
              or completion dates. No milestones are inferred.
            </div>
          </Panel>
        </div>
        <aside>
          <Panel collapsible title="Source evidence" eyebrow="EXTRACTED EVIDENCE">
            <div className="evidence-intro">
              <Eye size={16} />
              <div>
                <strong>
                  {Math.round(e.confidence * 100)}% extraction confidence
                </strong>
                <p>
                  Rule-based estimate, not a calibrated probability. Verify all
                  material fields.
                </p>
              </div>
            </div>
            <div className="evidence-list">
              {e.evidence.map((field, index) => (
                <div key={index}>
                  <span>{field.field}</span>
                  <blockquote>“{field.quote}”</blockquote>
                  <p>{field.reason}</p>
                </div>
              ))}
            </div>
          </Panel>
        </aside>
      </div>}
    </div>
  );
}
