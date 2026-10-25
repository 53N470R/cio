-- Additive only: preserves events, provenance and personal state.
CREATE INDEX events_capital_window ON events(COALESCE(published_at,detected_at)) WHERE capital_kind!='none';
CREATE INDEX ingestion_runs_started ON ingestion_runs(started_at DESC);
CREATE INDEX rate_limit_window ON rate_limits(window);
