// News cycles start at 00:00, 06:00, 12:00 and 18:00 IST.
// Currency refresh retains its independent daily 06:00 IST trigger.
export const DAILY_REFRESH_CRON = "30 0 * * *";
export function dailyNewsBoundary(at: string): string {
  const now = Date.parse(at);
  const day = 6 * 60 * 60_000;
  const offset = 30 * 60_000;
  return new Date(Math.floor((now - offset) / day) * day + offset).toISOString();
}
export function newsRefreshDue(
  health: { lastAttempt?: string | null; nextFetch?: string | null } | undefined,
  at: string,
): boolean {
  return (!health?.lastAttempt || health.lastAttempt < dailyNewsBoundary(at)) &&
    (!health?.nextFetch || health.nextFetch <= at);
}
