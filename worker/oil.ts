import type { FxPoint } from "../shared/types";
import { plainText } from "./intelligence";
export const WTI_URL = "https://www.eia.gov/dnav/pet/hist/RWTCd.htm";
export function parseWti(html: string, notBefore = "0000-01-01"): FxPoint[] {
  if (
    !/Cushing,\s*OK WTI Spot Price FOB \(Dollars per Barrel\)/i.test(
      plainText(html, 1_500_000),
    ) ||
    !/>\s*Week Of\s*</i.test(html)
  )
    throw new Error("EIA WTI dataset structure unavailable");
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const points: FxPoint[] = [];
  let weeks = 0;
  for (const match of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...match[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(
      (c) => plainText(c[1], 200),
    );
    const week = cells[0]?.match(
      /^(\d{4})\s+([A-Z][a-z]{2})-\s*(\d{1,2})\s+to\s+([A-Z][a-z]{2})-\s*(\d{1,2})$/,
    );
    if (!week) continue;
    weeks++;
    if (cells.length !== 6) throw new Error("Invalid EIA weekday row");
    const month = months.indexOf(week[2]),
      start = new Date(Date.UTC(Number(week[1]), month, Number(week[3])));
    if (
      month < 0 ||
      start.getUTCDay() !== 1 ||
      start.getUTCMonth() !== month ||
      start.getUTCDate() !== Number(week[3])
    )
      throw new Error("Invalid EIA week date");
    if (
      new Date(start.getTime() + 4 * 864e5).toISOString().slice(0, 10) <
      notBefore
    )
      continue;
    for (let day = 0; day < 5; day++) {
      const raw = cells[day + 1];
      if (["", "-", "--", "NA", "W"].includes(raw)) continue;
      if (!/^-?\d+(?:\.\d+)?$/.test(raw))
        throw new Error("Invalid EIA spot price");
      const value = Number(raw),
        date = new Date(start.getTime() + day * 864e5)
          .toISOString()
          .slice(0, 10);
      if (!Number.isFinite(value)) throw new Error("Invalid EIA spot price");
      if (date >= notBefore && date <= new Date().toISOString().slice(0, 10))
        points.push({ date, value });
    }
  }
  if (!weeks) throw new Error("No EIA weekly observations found");
  return [...new Map(points.map((p) => [p.date, p])).values()].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}
