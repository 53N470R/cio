import { useSearchParams } from "react-router-dom";
import { Filter } from "lucide-react";
import { useEffect, useState } from "react";
import type { Filters } from "../../shared/types";
export function useFilters(
  defaultPeriod = "1",
): [Filters, (key: string, value: string) => void, string] {
  const [p, set] = useSearchParams();
  const rawPeriod = p.get("period") ?? (p.get("q") ? "all" : defaultPeriod);
  const period = ["1", "7", "30", "90", "all", "custom"].includes(rawPeriod)
    ? rawPeriod
    : "1";
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 21_600_000);
    return () => clearInterval(timer);
  }, []);
  const from =
    period === "all"
      ? undefined
      : period === "custom"
        ? (p.get("from") ?? undefined)
        : new Date(clock - Number(period) * 864e5).toISOString();
  const to =
    period === "custom" && p.get("to")
      ? `${p.get("to")}T23:59:59.999Z`
      : undefined;
  return [
    {
      datedOnly: (period === "all" && !p.get("q")) || undefined,
      q: p.get("q") ?? undefined,
      from: from?.length === 10 ? `${from}T00:00:00.000Z` : from,
      to,
      status: p.get("status") ?? undefined,
      verification: p.get("verification") ?? undefined,
      page: Number(p.get("page") ?? 1),
    },
    (key, value) => {
      const next = new URLSearchParams(p);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      set(next, { replace: true });
    },
    period,
  ];
}
export function FiltersBar({
  filters,
  set,
  period,
}: {
  filters: Filters;
  set: (key: string, value: string) => void;
  period: string;
}) {
  const [search, setSearch] = useState(filters.q ?? "");
  useEffect(() => setSearch(filters.q ?? ""), [filters.q]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== (filters.q ?? "")) set("q", search);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);
  return (
    <div className="filter-bar">
      <div className="period-switch" aria-label="Reporting period">
        {[
          ["1", "24H"],
          ["7", "7D"],
          ["30", "30D"],
          ["90", "90D"],
          ["all", "All history"],
          ["custom", "Custom"],
        ].map(([v, label]) => (
          <button
            key={v}
            onClick={() => set("period", v)}
            className={period === v ? "selected" : ""}
          >
            {label}
          </button>
        ))}
      </div>
      {period === "custom" && (
        <div className="custom-dates">
          <input
            aria-label="Period start"
            type="date"
            value={filters.from?.slice(0, 10) ?? ""}
            onChange={(e) => set("from", e.target.value)}
          />
          <span>—</span>
          <input
            aria-label="Period end"
            type="date"
            value={filters.to?.slice(0, 10) ?? ""}
            onChange={(e) => set("to", e.target.value)}
          />
        </div>
      )}
      <details className="advanced-filters" open={!!filters.status || !!filters.verification || !!filters.q}><summary><Filter size={13} /> Filters{filters.status || filters.verification || filters.q ? " · active" : ""}</summary><div className="filter-controls">
        <select
          aria-label="Event status"
          value={filters.status ?? ""}
          onChange={(e) => set("status", e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="announced">Announced</option>
          <option value="completed">Completed</option>
          <option value="unknown">Not applicable</option>
        </select>
        <select
          aria-label="Verification filter"
          value={filters.verification ?? ""}
          onChange={(e) => set("verification", e.target.value)}
        >
          <option value="">All evidence</option>
          <option value="source_supported">Source-supported</option>
          <option value="review_required">Requires review</option>
          <option value="verified">Verified</option>
        </select>
        <input
          aria-label="Search intelligence"
          placeholder="Filter intelligence…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div></details>
    </div>
  );
}
