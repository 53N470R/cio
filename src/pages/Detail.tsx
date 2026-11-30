import {RelatedNews} from "../components/RelatedNews";
import {displayHeadline, displaySummary} from "../../shared/translations";
import {TranslationNote} from "../components/TranslationNote";
import { lazy, Suspense, useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, CheckCircle2, Eye } from "lucide-react";
import { api, invalidate, write } from "../api";
import type { EventDetail } from "../../shared/types";
import { DOMAIN_NAMES } from "../../shared/domains";
import {
  BookmarkButton,
  Empty,
  ErrorState,
  EventItem,
  Loading,
  Money,
  Panel,
  Verification,
} from "../components/Common";
import { formatTime, usePreferences } from "../preferences";
const MarketChart = lazy(() => import("../components/MarketChart"));
export function DetailPage() {
  const { id } = useParams();
  const { value } = usePreferences();
  const seen = useRef("");
  const query = useQuery({
    queryKey: ["event", id],
    queryFn: () => api<EventDetail>(`/events/${id}`),
  });
  const review = useMutation({
    mutationFn: () =>
      write(`/events/${id}/review`, "POST", { confirmEvidence: true }),
    onSuccess: invalidate,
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
        : "Exact date not verified",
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
      <div className="detail-columns">
        <div>
          <Panel title="Source summary" eyebrow="FACTUAL REPORTING">
            <p className="source-summary">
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
              independently confirmed unless explicitly reviewed.
            </div>
          </Panel>
          <Panel
            collapsible title="Official announcement cross-check"
            eyebrow="AUTOMATIC EVIDENCE MATCHING"
          >
            {e.officialEvidence?.length ? (
              <>
                <p>
                  Matching official or issuer announcements are linked below.
                  This supports the event identity; individual claims still
                  require review.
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
            ) : (
              <p>
                Awaiting official corroboration. No matching announcement has
                been linked from the connected official and issuer feeds. This
                does not establish whether the report is true or false.
              </p>
            )}
          </Panel>
          <RelatedNews key={e.id} eventId={e.id} />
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
                  e.announcedAt ? "Verified announcement" : "Source publication"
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
          <Panel collapsible title="Evidence & verification" eyebrow="REVIEW DESK">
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
            {e.verification !== "verified" ? (
              <div className="review-action">
                <p>
                  Confirm only after checking the cited source. This marks your
                  review of the extraction.
                </p>
                <button
                  onClick={() => review.mutate()}
                  disabled={review.isPending}
                >
                  <CheckCircle2 size={14} /> Confirm extraction reviewed
                </button>
                {review.isError && <p role="alert">{review.error.message}</p>}
              </div>
            ) : (
              <div className="panel-bottom">
                <CheckCircle2 size={13} /> Extraction reviewed by a workspace
                user.
              </div>
            )}
          </Panel>
          <Panel
            collapsible title="Traceable sources"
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
          <Panel collapsible title="Related domain activity">
            {query.data.related.length ? (
              query.data.related.map((x) => <EventItem key={x.id} event={x} />)
            ) : (
              <Empty title="No related observations yet" />
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
