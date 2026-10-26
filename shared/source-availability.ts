import type { SourceHealth } from "./types";
type State = Pick<
  SourceHealth,
  "publisherId" | "lastAttempt" | "lastSuccess" | "failures"
> & Partial<Pick<SourceHealth, "probeAt" | "probeOk" | "probeError" | "lastError">>;
export function feedCheckState(source: State) {
  if (source.probeAt && (!source.lastAttempt || source.probeAt > source.lastAttempt))
    return { status: source.probeOk ? "available" : "failed", checkedAt: source.probeAt, error: source.probeError ?? null } as const;
  return { status: !source.lastAttempt ? "pending" : source.lastSuccess && !source.failures ? "available" : "failed", checkedAt: source.lastAttempt, error: source.lastError ?? null } as const;
}
export function sourceAvailability(sources: readonly State[]) {
  const publishers = new Map<
    string,
    { available: boolean; pending: boolean }
  >();
  let availableFeeds = 0,
    pendingFeeds = 0;
  for (const source of sources) {
    const id = source.publisherId.trim().toLowerCase();
    const state = publishers.get(id) ?? { available: false, pending: false };
    const check = feedCheckState(source);
    const available = check.status === "available";
    if (available) availableFeeds++;
    if (check.status === "pending") pendingFeeds++;
    state.available ||= available;
    state.pending ||= check.status === "pending";
    publishers.set(id, state);
  }
  const states = [...publishers.values()];
  const availablePublishers = states.filter((s) => s.available).length;
  const pendingPublishers = states.filter(
    (s) => !s.available && s.pending,
  ).length;
  return {
    totalPublishers: publishers.size,
    availablePublishers,
    pendingPublishers,
    unavailablePublishers:
      publishers.size - availablePublishers - pendingPublishers,
    totalFeeds: sources.length,
    availableFeeds,
    pendingFeeds,
    failedFeeds: sources.length - availableFeeds - pendingFeeds,
  };
}
