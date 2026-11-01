-- Empty first-pass queues must not scan the full source catalogue.
CREATE INDEX IF NOT EXISTS sources_pending_probe ON sources(json_extract(definition,'$._catalogueRevision'),COALESCE(json_extract(definition,'$._probeAfter'),''),id) WHERE last_attempt IS NULL AND json_extract(definition,'$._probeAt') IS NULL;
-- Superseded index includes already-probed rows and wins planner selection.
DROP INDEX IF EXISTS sources_probe_due;
