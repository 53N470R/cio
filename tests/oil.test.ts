import { test } from "node:test";
import assert from "node:assert/strict";
import { parseWti } from "../worker/oil";
const row = (week: string, values: string[]) =>
  `<tr><td class='B6'>${week}</td>${values.map((v) => `<td class='B3'>${v}</td>`).join("")}</tr>`;
const wrap = (rows: string) =>
  `<html><title>Cushing, OK WTI Spot Price FOB (Dollars per Barrel)</title><table><tr><th>Week Of</th><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th></tr>${rows}</table></html>`;
test("EIA daily spot prices preserve negative WTI, missing sessions and year boundaries", () => {
  assert.deepEqual(
    parseWti(
      wrap(
        row("2020 Apr-20 to Apr-24", ["-36.98", "8.91", "-", "NA", "17.13"]),
      ),
    ),
    [
      { date: "2020-04-20", value: -36.98 },
      { date: "2020-04-21", value: 8.91 },
      { date: "2020-04-24", value: 17.13 },
    ],
  );
  assert.deepEqual(
    parseWti(
      wrap(row("1985 Dec-30 to Jan- 3", ["", "", "", "25.56", "26.00"])),
    ),
    [
      { date: "1986-01-02", value: 25.56 },
      { date: "1986-01-03", value: 26 },
    ],
  );
  assert.equal(
    parseWti(
      wrap(row("2020 Apr-20 to Apr-24", ["-36.98", "8.91", "", "", ""])),
      "2026-01-01",
    ).length,
    0,
  );
});
test("changed headings, invalid prices and malformed weekday rows fail instead of producing curves", () => {
  assert.throws(() => parseWti("<html>Access denied</html>"));
  assert.throws(() =>
    parseWti(wrap(row("2020 Apr-20 to Apr-24", ["oops", "8.91", "", "", ""]))),
  );
  assert.throws(() =>
    parseWti(
      wrap(row("2020 Apr-21 to Apr-25", ["12", "13", "14", "15", "16"])),
    ),
  );
});

test("WTI is persisted with provenance and retained with stale warning during an outage", async () => {
  const { Store } = await import("../worker/store");
  const { testDatabase } = await import("./helpers/sqlite");
  const { marketSeries } = await import("../worker/market");
  const store = new Store(testDatabase());
  const live = await marketSeries(
    store,
    "WTI",
    "2026-10-01",
    "2026-10-16",
    async () =>
      new Response(
        wrap(row("2026 Oct-12 to Oct-16", ["99", "100", "101", "", ""])),
      ),
  );
  assert.equal(live.points.length, 3);
  assert.equal(live.unit, "USD per barrel");
  assert.match(live.sourceUrl, /eia.gov/);
  await store.db
    .prepare("UPDATE market_series SET fetched_at='2020-01-01T00:00:00Z'")
    .run();
  const cached = await marketSeries(
    store,
    "WTI",
    "2026-10-01",
    "2026-10-16",
    async () => new Response("unavailable", { status: 503 }),
  );
  assert.deepEqual(cached.points, live.points);
  assert.equal(cached.stale, true);
  assert.match(cached.error!, /Energy Information/);
});
