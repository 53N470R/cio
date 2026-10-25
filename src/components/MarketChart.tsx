import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Brush,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Expand, ExternalLink } from "lucide-react";
import { api, params } from "../api";
import type { MarketSeries } from "../../shared/types";
import { Empty, ErrorState, Loading } from "./Common";
export default function MarketChart({
  anchor,
  anchorLabel = "Source publication",
  defaultCurrency = "USD",
}: {
  anchor?: string | null;
  anchorLabel?: string;
  defaultCurrency?: string;
}) {
  const [currency, setCurrency] = useState(defaultCurrency),
    [window, setWindow] = useState("30"),
    [percentage, setPercentage] = useState(false),
    [fromCustom, setFromCustom] = useState(""),
    [toCustom, setToCustom] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const oil = currency === "WTI";
  const center = anchor ? Date.parse(anchor) : Date.now();
  const from =
    window === "custom"
      ? fromCustom
      : new Date(center - Number(window) * 864e5).toISOString().slice(0, 10);
  const to =
    window === "custom"
      ? toCustom
      : new Date(
          Math.min(
            Date.now(),
            anchor ? center + Number(window) * 864e5 : Date.now(),
          ),
        )
          .toISOString()
          .slice(0, 10);
  const query = useQuery({
    queryKey: ["market", currency, from, to],
    queryFn: () =>
      api<MarketSeries>(`/market${params({ currency, from, to })}`),
    enabled: !!from && !!to && from <= to,
    staleTime: currency === "WTI" ? 43_200_000 : 86_400_000,
    refetchInterval: currency === "WTI" ? 43_200_000 : 86_400_000,
  });
  const first = query.data?.points[0]?.value;
  const positiveWindow =
    !!query.data?.points.length && query.data.points.every((p) => p.value > 0);
  const points =
    query.data?.points.map((p) => ({
      ...p,
      time: Date.parse(p.date),
      display:
        percentage && positiveWindow && first
          ? (p.value / first - 1) * 100
          : p.value,
    })) ?? [];
  const last = points.at(-1),
    change =
      positiveWindow && first && last ? (last.value / first - 1) * 100 : null;
  return (
    <div ref={ref} className="market-chart">
      <div className="chart-toolbar">
        <div className="chart-title">
          <strong>{oil ? "WTI · Cushing spot" : `EUR / ${currency}`}</strong>
          <span>
            {oil ? "DAILY SPOT · USD/BARREL" : "DAILY REFERENCE RATE"}
          </span>
        </div>
        <select
          aria-label="Chart series"
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
        >
          <option value="USD">EUR / USD</option>
          <option value="INR">EUR / INR</option>
          <option value="WTI">WTI · USD/barrel</option>
        </select>
        <button
          onClick={() => setPercentage((p) => !p)}
          aria-pressed={percentage}
          className={percentage ? "selected" : ""}
          disabled={!positiveWindow}
        >
          % change
        </button>
        <button
          className="icon-button"
          aria-label="Full screen chart"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void ref.current?.requestFullscreen();
          }}
        >
          <Expand size={15} />
        </button>
      </div>
      <div className="chart-range">
        {["1", "7", "30", "90", "custom"].map((w) => (
          <button
            key={w}
            className={window === w ? "selected" : ""}
            onClick={() => setWindow(w)}
          >
            {w === "custom" ? "Custom" : anchor ? `±${w}D` : `${w}D`}
          </button>
        ))}
        {window === "custom" && (
          <>
            <input
              type="date"
              aria-label="Chart start date"
              value={fromCustom}
              onChange={(e) => setFromCustom(e.target.value)}
            />
            <input
              type="date"
              aria-label="Chart end date"
              value={toCustom}
              onChange={(e) => setToCustom(e.target.value)}
            />
          </>
        )}
      </div>
      {query.isPending && query.fetchStatus !== "idle" ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} />
      ) : !points.length ? (
        <Empty
          title="No observations in this window"
          detail={
            oil
              ? "The EIA integration retains up to two years of daily spot observations. Missing sessions and unavailable future dates are not filled."
              : `ECB's rolling historical feed covers approximately 90 calendar days. Weekends, holidays and unavailable future observations are not filled.`
          }
        />
      ) : (
        <>
          <div className="chart-headline">
            <strong className="mono">
              {last?.value.toFixed(oil || currency === "INR" ? 2 : 4)}
            </strong>
            <span
              className={
                change !== null && change < 0 ? "negative" : "positive"
              }
            >
              {change !== null
                ? `${change >= 0 ? "+" : ""}${change.toFixed(2)}% over observed window`
                : ""}
            </span>
            {query.data?.stale && (
              <span className="tag review_required">CACHED / DELAYED</span>
            )}
          </div>
          <div className="chart-canvas">
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart
                data={points}
                margin={{ top: 20, right: 18, left: 0, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="time"
                  type="number"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(t) => new Date(t).toISOString().slice(5, 10)}
                  stroke="var(--muted)"
                  tick={{ fontSize: 10 }}
                  minTickGap={35}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  tickFormatter={(v) =>
                    `${Number(v).toFixed(percentage && positiveWindow ? 1 : oil ? 2 : currency === "INR" ? 1 : 3)}${percentage && positiveWindow ? "%" : ""}`
                  }
                  stroke="var(--muted)"
                  width={62}
                  tick={{ fontSize: 10 }}
                />
                <Tooltip
                  labelFormatter={(v) =>
                    new Date(Number(v)).toISOString().slice(0, 10)
                  }
                  formatter={(v) => [
                    `${Number(v).toFixed(oil || percentage ? 2 : 4)}${percentage && positiveWindow ? "%" : oil ? " USD/barrel" : ` ${currency}/EUR`}`,
                    oil ? "WTI spot price" : "Reference rate",
                  ]}
                  contentStyle={{
                    background: "var(--panel)",
                    border: "1px solid var(--border)",
                    color: "var(--text)",
                    fontSize: 12,
                  }}
                />
                {anchor &&
                  center >= points[0].time &&
                  center <= points.at(-1)!.time && (
                    <ReferenceLine
                      x={Date.parse(anchor.slice(0, 10))}
                      stroke="var(--gold)"
                      strokeDasharray="4 4"
                      label={{
                        value: anchorLabel,
                        position: "insideTopRight",
                        fill: "var(--gold)",
                        fontSize: 10,
                      }}
                    />
                  )}
                <Area
                  type="linear"
                  dataKey="display"
                  stroke="var(--gold)"
                  fill="var(--gold-faint)"
                  strokeWidth={1.7}
                  isAnimationActive={false}
                  connectNulls={false}
                />
                <Brush
                  dataKey="date"
                  height={20}
                  stroke="var(--border-strong)"
                  fill="var(--panel)"
                  tickFormatter={(v) => String(v).slice(5)}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
      {query.data?.error && <p className="inline-alert">{query.data.error}</p>}
      <div className="chart-caption">
        <span>
          Drag the range handles to zoom; drag the selection to pan. Observation
          dates follow the provider's published sessions.
        </span>
        <a
          href={
            query.data?.sourceUrl ??
            "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html"
          }
          target="_blank"
          rel="noreferrer"
        >
          {oil ? "EIA" : "ECB"} source <ExternalLink size={11} />
        </a>
      </div>
      <p className="chart-disclaimer">
        {oil
          ? "WTI is the Cushing, Oklahoma daily spot benchmark in USD per barrel, not a futures contract or a GCC private-investment return. Missing values are not interpolated; percentage comparisons are disabled for non-positive price windows."
          : "Currency context is a temporal comparison. EUR is the base currency. Rates are daily reference observations, not executable prices."}{" "}
        Market changes around an event do not establish causation or measure
        private investment performance.
      </p>
      {query.data && (
        <p className="data-stamp">
          Retrieved {query.data.fetchedAt ?? "not yet"} · Available observations{" "}
          {query.data.availableFrom ?? "—"} to {query.data.availableTo ?? "—"}
          {anchor
            ? ` · Anchor: ${anchorLabel.toLowerCase()}, ${anchor.slice(0, 10)}`
            : ""}
        </p>
      )}
    </div>
  );
}
