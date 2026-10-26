// 06:00 IST is 00:30 UTC. Continuation ticks finish the same daily cycle.
export const DAILY_REFRESH_CRON = "30 0 * * *";
export function dailyNewsBoundary(at: string): string {
  const now = Date.parse(at);
  const day = 86_400_000;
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
