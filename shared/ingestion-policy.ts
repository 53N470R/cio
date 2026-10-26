// Shared by the scheduler and its displayed cadence. Publisher eligibility and
// failure backoff still apply independently to every source.
export const INGESTION_POLICY = {
  sourcesPerRun: 16,
  concurrency: 8,
  scheduledSourcesPerRun: 8,
  recordsPerBatch: 80,
} as const;
