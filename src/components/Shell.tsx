import {CioMark} from "./CioMark";
import {displayHeadline, displaySummary} from "../../shared/translations";
import {TranslationNote} from "./TranslationNote";
import { AccountMenu } from "../accounts";
import { Notes } from "./Notes";
import { sourceAvailability } from "../../shared/source-availability";
import { useEffect, useRef, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Command,
  Globe2,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  X,
  ArrowUpRight,
} from "lucide-react";
import {
  DOMAIN_GROUPS,
  DOMAIN_NAMES,
  classificationRules,
} from "../../shared/domains";
import type { EventList, MarketSeries } from "../../shared/types";
import { api, invalidate, params, write, researchDataIsStale } from "../api";
import { formatTime, usePreferences } from "../preferences";
export function Shell() {
  const [savedResearch, setSavedResearch] = useState(researchDataIsStale);
  useEffect(() => {
    const saved = () => setSavedResearch(true);
    window.addEventListener("cio-research-stale", saved);
    if (researchDataIsStale) saved();
    return () => window.removeEventListener("cio-research-stale", saved);
  }, []);
  const { value, set, syncError } = usePreferences();
  const [collapsed, setCollapsed] = useState(false),
    [mobile, setMobile] = useState(false),
    [searchOpen, setSearchOpen] = useState(false),
    [term, setTerm] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [searchDomain, setSearchDomain] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const counts = useQuery({
    queryKey: ["counts"],
    queryFn: () => api<Record<string, number>>("/notifications/counts"),
  });
  const sources = useQuery({
    queryKey: ["source-summary"],
    refetchInterval: (query) => ((query.state.data as ReturnType<typeof sourceAvailability> | undefined)?.pendingPublishers ?? 0) > 0 ? 60_000 : 21_600_000,
    queryFn: () => api<ReturnType<typeof sourceAvailability>>("/source-summary"),
  });
  const search = useQuery({
    queryKey: ["search", term.trim(), searchDomain],
    queryFn: () =>
      api<EventList>(
        `/events${params({ q: term.trim(), domain: searchDomain || undefined, limit: 8 })}`,
      ),
    enabled: searchOpen && term.trim().length > 1,
  });
  const refresh = useMutation({
    mutationFn: () => write<{ newEvents: number; skipped: boolean }>("/ingest"),
    onSuccess: invalidate,
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setMobile(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);
  useEffect(() => {
    setMobile(false);
    setSearchOpen(false);
  }, [location.pathname]);
  const availability = sources.data ?? sourceAvailability([]);
  const healthy = availability.availablePublishers;
  return (
    <div className={`workspace ${collapsed ? "sidebar-collapsed" : ""}`}>
      {mobile && (
        <button
          className="mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={`sidebar ${mobile ? "mobile-open" : ""}`}>
        <Link className="brand" to="/" aria-label="CIO Atlas home">
          <span className="brand-symbol"><CioMark /></span>
          {!collapsed && (
            <span>
              CIO <b>ATLAS</b>
              <small>INSTITUTIONAL INTELLIGENCE</small>
            </span>
          )}
        </Link>
        <div className="workspace-label">
          <span className="status-light" />
          {!collapsed && (
            <>
              PRIVATE WORKSPACE <ShieldCheck size={12} />
            </>
          )}
        </div>
        <nav aria-label="Main navigation">
          {DOMAIN_GROUPS.map((group) => (
            <div className="nav-group" key={group.label}>
              {!collapsed && (
                <div className="nav-group-label">{group.label}</div>
              )}
              {group.items.map(([id, name]) => (
                <NavLink
                  title={name}
                  to={id === "command" ? "/" : `/${id}`}
                  end
                  key={id}
                  className={({ isActive }) =>
                    isActive ? "nav-item active" : "nav-item"
                  }
                >
                  {collapsed ? (
                    <span className="nav-initial">
                      {id === "command" ? (
                        <LayoutDashboard size={16} />
                      ) : (
                        name
                          .split(" ")
                          .map((s) => s[0])
                          .slice(0, 2)
                          .join("")
                      )}
                    </span>
                  ) : (
                    <>
                      <span>{name}</span>
                      {!!counts.data?.[id] && (
                        <b className="nav-count">
                          {counts.data[id] > 99 ? "99+" : counts.data[id]}
                        </b>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          {!collapsed && (
            <span>
              <Globe2 size={13} /> GCC · UNITED STATES · INDIA
            </span>
          )}
          <button
            className="icon-button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
      </aside>
      <div className="main-workspace">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMobile(true)}
          >
            <Menu size={20} />
          </button>
          <div className="breadcrumb">
            <span>RESEARCH DESK</span>
            <i>/</i>
            <b>Global perspective</b>
          </div>
          <button
            className="search-trigger"
            onClick={() => setSearchOpen(true)}
          >
            <Search size={14} />
            <span>Search events, institutions, themes</span>
            <kbd>⌘ K</kbd>
          </button>
          <div className="topbar-tools">
            <div className="mode-toggle" aria-label="Layout mode">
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
            <button
              className="icon-button"
              onClick={() =>
                set({ theme: value.theme === "dark" ? "light" : "dark" })
              }
              aria-label="Toggle theme"
            >
              {value.theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <Link
              to="/notifications"
              className="icon-button notification-button"
              aria-label="Notifications"
            >
              <Bell size={17} />
              {!!counts.data?.global && <span />}
            </Link>
            <AccountMenu />
          </div>
        </header>
        {savedResearch && <div className="system-strip" role="status">
          Showing saved research while updates are unavailable. Check the displayed publication and update dates.
        </div>}
        <div className="system-strip">
          <span>
            <span
              className={`status-light ${healthy === availability.totalPublishers && healthy > 0 ? "" : "warning"}`}
            />
            {sources.isError && !sources.data
              ? "Source status unavailable — database request failed"
              : sources.data?.totalPublishers
                ? `${healthy}/${availability.totalPublishers} publishers available${sources.isError ? " · saved status; refresh failed" : ""}`
                : "Checking sources"}
            <span className="strip-divider">|</span>Daily refresh · 9 am IST
          </span>
          <button
            onClick={() => refresh.mutate()}
            disabled={refresh.isPending}
            className="text-button"
          >
            <RefreshCw size={11} className={refresh.isPending ? "spin" : ""} />
            {refresh.isPending ? "Checking sources…" : "Refresh intelligence"}
          </button>
        </div>
        {refresh.isError && (
          <div className="inline-alert" role="alert">
            {refresh.error.message}
          </div>
        )}
        {refresh.isSuccess && (
          <div className="refresh-result" role="status">
            {refresh.data.skipped
              ? "An ingestion cycle is already running."
              : `${refresh.data.newEvents} new events. Providers still within their fetch interval are skipped.`}
          </div>
        )}
        {syncError && (
          <div className="inline-alert" role="status">
            Preferences remain in this browser. Database synchronization is
            unavailable; retry a preference change when connected.
          </div>
        )}
        <main id="main-content">
          <Outlet />
        </main>
        <Notes />
        <footer className="page-footer">
          <span>
            CIO ATLAS <b>·</b> PRIVATE INVESTMENT INTELLIGENCE
          </span>
          <a className="strr-product" href="https://strr.tech" target="_blank" rel="noreferrer">
            © {new Date().getFullYear()} · an <strong>strr</strong> product
          </a>
          <span>
            Observed coverage. Source-backed facts. Measured interpretation.
          </span>
        </footer>
      </div>
      {searchOpen && (
        <div className="modal-backdrop" onClick={() => setSearchOpen(false)}>
          <div
            className="search-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Global intelligence search"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="search-dialog-input">
              <Search size={19} />
              <input
                ref={searchRef}
                aria-label="Global search"
                placeholder="Search institutions, events or themes…"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
              <button
                className="icon-button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <select
              aria-label="Search section"
              value={searchDomain}
              onChange={(e) => setSearchDomain(e.target.value)}
            >
              <option value="">All sections and sectors</option>
              {classificationRules.map(([id]) => (
                <option key={id} value={id}>
                  {DOMAIN_NAMES[id] ?? id}
                </option>
              ))}
            </select>
            <div className="search-results">
              {term.length < 2 ? (
                <p>
                  Enter at least two characters to search stored intelligence.
                </p>
              ) : search.isPending ? (
                <p>Searching…</p>
              ) : search.isError ? (
                <p role="alert">{search.error.message}</p>
              ) : search.data?.items.length ? (
                search.data.items.map((e) => (
                  <button
                    key={e.id}
                    onClick={() =>
                      e.directHeadlineLink
                        ? window.location.assign(e.url)
                        : navigate(`/event/${e.id}`)
                    }
                  >
                    <span>
                      {displayHeadline(e)}
                      {e.translation?.state==='ready' && e.translation.originalLanguage!=='en' && <small>Originally in {e.translation.languageName} · machine translated</small>}
                      <small>
                        {e.sourceName} ·{" "}
                        {formatTime(e.publishedAt, value.timezone)}
                      </small>
                    </span>
                    <ArrowUpRight size={16} />
                  </button>
                ))
              ) : (
                <p>No stored events match this search.</p>
              )}
            </div>
            {term.trim().length > 1 && (
              <Link
                onClick={() => setSearchOpen(false)}
                to={`/${searchDomain || "global"}${params({ q: term.trim(), period: "all" })}`}
              >
                View all matching results ({search.data?.total ?? "…"})
              </Link>
            )}
            <div className="search-hint">
              <Command size={12} /> K to open <span>ESC to close</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export function MarketStrip() {
  const query = (currency: string) => ({
    queryKey: ["market-strip", currency],
    queryFn: () => api<MarketSeries>(`/market?currency=${currency}`),
    staleTime: currency === "WTI" ? 43_200_000 : 86_400_000,
    refetchInterval: currency === "WTI" ? 43_200_000 : 86_400_000,
  });
  const usd = useQuery(query("USD")),
    inr = useQuery(query("INR"));
  return (
    <div className="market-strip">
      <div className="market-strip-label">
        <Globe2 size={16} />
        <span>
          MARKET
          <br />
          CONTEXT
        </span>
      </div>
      {[usd, inr].map((q, i) => {
        const points = q.data?.points ?? [],
          last = points.at(-1),
          prev = points.at(-2),
          change = last && prev ? (last.value / prev.value - 1) * 100 : null;
        return (
          <div className="market-quote" key={i}>
            <div>
              <span>EUR / {i ? "INR" : "USD"}</span>
              <small>
                {q.data?.stale ? "CACHED / DELAYED" : "ECB REFERENCE"}
              </small>
            </div>
            <strong className="mono">
              {last
                ? last.value.toFixed(i ? 2 : 4)
                : q.isPending
                  ? "—"
                  : "Unavailable"}
            </strong>
            <div>
              <span
                className={
                  change === null
                    ? "muted"
                    : change >= 0
                      ? "positive"
                      : "negative"
                }
              >
                {change !== null
                  ? `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`
                  : "No observations"}
              </span>
              <small>{last?.date ?? "Provider unavailable"}</small>
            </div>
          </div>
        );
      })}
      <div className="market-context-note">
        Daily reference rates, not live quotes.
        <br />
        <Link to="/commodities-fx">
          Explore sourced market context <ArrowUpRight size={11} />
        </Link>
      </div>
    </div>
  );
}
