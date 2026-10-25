import type { FxPoint, MarketSeries } from "../shared/types";
import type { Store } from "./store";
import type { FetcherFn } from "./providers";
import { fetchBounded, readBounded } from "./providers";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { parseWti, WTI_URL } from "./oil";
export const FX_URL =
  "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml";
export function parseFx(xml: string, currency: string): FxPoint[] {
  if (
    !["USD", "INR"].includes(currency) ||
    /<!DOCTYPE|<!ENTITY/i.test(xml) ||
    XMLValidator.validate(xml) !== true
  )
    throw new Error("Invalid ECB reference-rate data");
  const doc = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    parseAttributeValue: false,
  }).parse(xml);
  const rows = doc.Envelope?.Cube?.Cube;
  if (!rows) throw new Error("ECB observation structure unavailable");
  const points: FxPoint[] = [];
  for (const row of Array.isArray(rows) ? rows : [rows]) {
    const date = row["@_time"];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? ""))
      throw new Error("Invalid observation date");
    const rates = Array.isArray(row.Cube) ? row.Cube : [row.Cube];
    const rate = rates.find((r: any) => r?.["@_currency"] === currency);
    if (!rate) continue;
    const value = Number(rate["@_rate"]);
    if (!Number.isFinite(value) || value <= 0)
      throw new Error("Invalid exchange rate");
    points.push({ date, value });
  }
  return [...new Map(points.map((p) => [p.date, p])).values()].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}
export async function marketSeries(
  store: Store,
  currency: string,
  from: string,
  to: string,
  fetcher: FetcherFn = fetch,
  forceRefresh = false,
): Promise<MarketSeries> {
  const oil = currency === "WTI";
  const id = oil ? "WTI" : `EUR${currency}`;
  const provider = oil
    ? "U.S. Energy Information Administration"
    : "European Central Bank";
  const sourceUrl = oil ? WTI_URL : FX_URL;
  const cached = await store.db
    .prepare("SELECT record,fetched_at FROM market_series WHERE id=?")
    .bind(id)
    .first<{ record: string; fetched_at: string }>();
  let series: MarketSeries = cached
    ? { ...JSON.parse(cached.record), fetchedAt: cached.fetched_at }
    : {
        id,
        label: oil ? "WTI · Cushing spot" : `EUR / ${currency}`,
        unit: oil ? "USD per barrel" : `${currency} per EUR`,
        provider,
        sourceUrl,
        fetchedAt: null,
        points: [],
        availableFrom: null,
        availableTo: null,
        stale: true,
      };
  if (
    forceRefresh ||
    !cached ||
    !Number.isFinite(Date.parse(cached.fetched_at)) ||
    Date.now() - Date.parse(cached.fetched_at) >= (oil ? 6 : 24) * 3600000
  ) {
    try {
      const response = await fetchBounded(sourceUrl, {}, fetcher);
      if (!response.ok) throw new Error("Historical data unavailable");
      const text = await readBounded(response);
      const points = oil
        ? parseWti(
            text,
            new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10),
          )
        : parseFx(text, currency);
      if (!points.length) throw new Error("No valid observations");
      series = {
        ...series,
        points,
        fetchedAt: new Date().toISOString(),
        availableFrom: points[0].date,
        availableTo: points.at(-1)!.date,
        stale: false,
      };
      delete series.error;
      await store.db.batch([
        store.db
          .prepare(
            "INSERT INTO market_series(id,label,provider,source_url,fetched_at,record) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET fetched_at=excluded.fetched_at,record=excluded.record",
          )
          .bind(
            id,
            series.label,
            series.provider,
            sourceUrl,
            series.fetchedAt,
            JSON.stringify(series),
          ),
        store.db
          .prepare(
            "INSERT INTO market_observations(series_id,observation_date,value) SELECT ?,json_extract(value,'$.date'),json_extract(value,'$.value') FROM json_each(?) WHERE 1 ON CONFLICT(series_id,observation_date) DO UPDATE SET value=excluded.value",
          )
          .bind(id, JSON.stringify(points)),
      ]);
    } catch {
      series = {
        ...series,
        stale: true,
        error: `${provider} fetch failed. Showing previously retrieved observations where available.`,
      };
    }
  }
  if (
    series.availableTo &&
    Date.now() - Date.parse(series.availableTo) > 5 * 864e5
  )
    series.stale = true;
  return {
    ...series,
    points: series.points.filter((p) => p.date >= from && p.date <= to),
  };
}

// The daily cron runs independently of browser traffic. ECB retains the actual
// business-day observation date; weekends never create synthetic rates.
export async function refreshCurrencies(
  store: Store,
  fetcher: FetcherFn = fetch,
) {
  const today = new Date().toISOString().slice(0, 10);
  return Promise.all(
    ["USD", "INR"].map((currency) =>
      marketSeries(store, currency, "1900-01-01", today, fetcher, true),
    ),
  );
}
