import {useLiveTranslation} from "../live-translations";
import {displayHeadline, displaySummary} from "../../shared/translations";
import {TranslationNote} from "./TranslationNote";
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  Check,
  LoaderCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { invalidate, write } from "../api";
import type { EventRecord, Statistics } from "../../shared/types";
import { DOMAIN_NAMES } from "../../shared/domains";
import { formatTime, usePreferences } from "../preferences";
export function Loading() {
  return (
    <div className="state" role="status">
      <LoaderCircle size={22} className="spin" />
      <p>Retrieving source-backed intelligence…</p>
    </div>
  );
}
export function ErrorState({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  return (
    <div className="state error" role="alert">
      <AlertTriangle size={23} />
      <h3>Workspace unavailable</h3>
      <p>
        {error instanceof Error
          ? error.message
          : "The request could not be completed."}
      </p>
      {retry && <button onClick={retry}>Try again</button>}
    </div>
  );
}
export function Empty({
  title = "No matching intelligence",
  detail = "Try another period or filter. Source coverage is limited to the configured providers.",
}: {
  title?: string;
  detail?: string;
}) {
  return (
    <div className="empty">
      <span className="empty-rule" />
      <h3>{title}</h3>
      <p>{detail}</p>
    </div>
  );
}
export function Money({
  value,
  currency,
}: {
  value: number;
  currency: string;
}) {
  return (
    <>
      {currency}{" "}
      {new Intl.NumberFormat("en", {
        notation: "compact",
        maximumFractionDigits: 2,
      }).format(value)}
    </>
  );
}
export function Verification({ value }: { value: string }) {
  return (
    <span className={`tag verification ${value}`}>
      {value === "verified" ? <Check size={11} /> : null}
      {value.replaceAll("_", " ")}
    </span>
  );
}
export function BookmarkButton({ event }: { event: EventRecord }) {
  const mutation = useMutation({
    mutationFn: () =>
      write(`/bookmarks/${event.id}`, "PUT", { enabled: !event.bookmarked }),
    onSuccess: invalidate,
  });
  return (
    <button
      className={`icon-button bookmark ${event.bookmarked ? "active" : ""}`}
      aria-label={
        event.bookmarked ? "Remove bookmark" : "Bookmark intelligence"
      }
      aria-pressed={!!event.bookmarked}
      disabled={mutation.isPending}
      onClick={() => mutation.mutate()}
      title={
        mutation.error instanceof Error ? mutation.error.message : undefined
      }
    >
      <Bookmark size={16} fill={event.bookmarked ? "currentColor" : "none"} />
    </button>
  );
}
export function EventItem({
  event: originalEvent,
  index,
}: {
  event: EventRecord;
  index?: number;
}) {
  const event = useLiveTranslation(originalEvent);
  const { value } = usePreferences();
  const sector = event.domains.find(
    (d) => !["global", "deals", "capital-flows"].includes(d),
  );
  return (
    <article
      className={`event-item ${event.importance === "high" ? "priority" : ""}`}
    >
      <div className="event-index">
        {index !== undefined ? (
          String(index + 1).padStart(2, "0")
        ) : (
          <span className={event.unread ? "unread-dot" : "read-dot"} />
        )}
      </div>
      <div className="event-copy">
        <div className="event-meta">
          <span>{sector ? DOMAIN_NAMES[sector] : "Institutional capital"}</span>
          <span className="meta-divider">/</span>
          <time>
            {formatTime(
              event.publishedAt ?? event.fetchedAt,
              value.timezone,
              true,
            )}
          </time>
          {event.watched && <span className="watch-label">WATCHED</span>}
        </div>
        <Link
          className="event-headline"
          to={event.directHeadlineLink ? event.url : `/event/${event.id}`}
          target={event.directHeadlineLink ? "_blank" : undefined}
          rel={event.directHeadlineLink ? "noreferrer" : undefined}
        >
          {displayHeadline(event)}
        </Link>
        <TranslationNote item={event} />
        <p className="event-excerpt">
          {displaySummary(event) ||
            "Open the original source for the full announcement."}
        </p>
        <div className="event-foot">
          <a href={event.url} target="_blank" rel="noreferrer">
            {event.sourceName}
            <ArrowUpRight size={11} />
          </a>
          <Verification value={event.verification} />
          {event.amount !== null && (
            <span className="mono amount-label">
              {event.currency ? (
                <Money value={event.amount} currency={event.currency} />
              ) : (
                event.amountText
              )}
            </span>
          )}
          <details className="event-more"><summary>Details</summary><div>          <span className="event-status">{event.status}</span>
          <Link to={`/event/${event.id}`}>
            {event.officialEvidence?.length
              ? `${event.officialEvidence.length} official / issuer announcement${event.officialEvidence.length === 1 ? "" : "s"}`
              : "Awaiting official corroboration"}
          </Link></div></details>
        </div>
      </div>
      <BookmarkButton event={event} />
    </article>
  );
}
export function Panel({
  title,
  eyebrow,
  children,
  action,
  className = "",
  collapsible = false,
}: {
  title: string;
  eyebrow?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  collapsible?: boolean;
}) {
  const heading = <><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>{action}</>;
  if(collapsible) return <details className={`panel disclosure-panel ${className}`}><summary className="panel-head">{heading}</summary>{children}</details>;
  return <section className={`panel ${className}`}><div className="panel-head">{heading}</div>{children}</section>;
}

export function StatCards({ stats }: { stats: Statistics }) {
  return (
    <div className="stat-grid">
      <div>
        <span className="metric-label">Observed events</span>
        <strong>{stats.eventCount.toLocaleString()}</strong>
        <small>
          {stats.announcedCount} announced <span>·</span> {stats.completedCount}{" "}
          completed
        </small>
      </div>
      <div>
        <span className="metric-label">Source-supported</span>
        <strong>{stats.supportedCount.toLocaleString()}</strong>
        <small>Directly supported by feed text</small>
      </div>
      <div>
        <span className="metric-label">Manually verified</span>
        <strong>{stats.verifiedCount.toLocaleString()}</strong>
        <small>Reviewed against cited evidence</small>
      </div>
      <div>
        <span
          className="metric-label"
          title="An extracted amount, currency, investor role or completion claim is uncertain. Check the cited source before including it in capital totals."
        >
          Awaiting review
        </span>
        <strong className={stats.reviewCount ? "gold" : ""}>
          {stats.reviewCount.toLocaleString()}
        </strong>
        <small>Excluded from capital totals</small>
      </div>
    </div>
  );
}
export function Distribution({
  items,
  labels = true,
}: {
  items: { name: string; count: number }[];
  labels?: boolean;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return items.length ? (
    <div className="distribution">
      {items.slice(0, 8).map((i) => (
        <div className="distribution-row" key={i.name}>
          <div>
            <span>{labels ? (DOMAIN_NAMES[i.name] ?? i.name) : i.name}</span>
            <b className="mono">{i.count}</b>
          </div>
          <div className="bar-track">
            <span style={{ width: `${(i.count / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  ) : (
    <Empty
      title="No classified observations"
      detail="This breakdown will populate from stored events."
    />
  );
}
export function CapitalTable({ stats }: { stats: Statistics }) {
  return (
    <>
      <p className="panel-note">
        Disclosed values by currency, purpose and status. Observed sample only.
      </p>
      {stats.capital.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Capital category</th>
                <th>Status</th>
                <th className="numeric">Value</th>
                <th className="numeric">Events</th>
              </tr>
            </thead>
            <tbody>
              {stats.capital.map((c) => (
                <tr key={`${c.currency}-${c.kind}-${c.status}`}>
                  <td>{c.kind.replaceAll("_", " ")}</td>
                  <td>
                    <span className="tag">{c.status}</span>
                  </td>
                  <td className="numeric mono">
                    <Money value={c.value} currency={c.currency} />
                  </td>
                  <td className="numeric mono">{c.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          title="No supported disclosed values"
          detail="Uncertain amounts are excluded. No cross-currency conversions are applied."
        />
      )}
      <div className="panel-bottom">
        {stats.undisclosedCount} capital events with undisclosed amounts{" "}
        <span>·</span> {stats.reviewCount} review-required events excluded
      </div>
    </>
  );
}
