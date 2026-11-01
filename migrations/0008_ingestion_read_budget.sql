-- Retention runs frequently; the source/time index cannot satisfy a global date filter.
CREATE INDEX IF NOT EXISTS fetches_expiry ON source_fetches(fetched_at,id);
CREATE INDEX IF NOT EXISTS ingestion_runs_completed ON ingestion_runs(completed_at DESC);
CREATE INDEX IF NOT EXISTS events_effective_time ON events(COALESCE(published_at,detected_at) DESC);
