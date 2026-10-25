import type { SourceHealth } from "./types";
type State = Pick<
  SourceHealth,
  "publisherId" | "lastAttempt" | "lastSuccess" | "failures"
>;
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
    const available =
      !!source.lastAttempt && !!source.lastSuccess && source.failures === 0;
    if (available) availableFeeds++;
    if (!source.lastAttempt) pendingFeeds++;
    state.available ||= available;
    state.pending ||= !source.lastAttempt;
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
