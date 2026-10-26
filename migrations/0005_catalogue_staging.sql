CREATE TABLE IF NOT EXISTS catalogue_revisions(revision TEXT PRIMARY KEY,generation INTEGER NOT NULL,source_count INTEGER NOT NULL,chunk_count INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS catalogue_stage(revision TEXT NOT NULL,id TEXT NOT NULL,chunk_id INTEGER NOT NULL,definition TEXT NOT NULL,PRIMARY KEY(revision,id));
CREATE INDEX IF NOT EXISTS catalogue_stage_chunk ON catalogue_stage(revision,chunk_id);
CREATE TABLE IF NOT EXISTS catalogue_chunks(revision TEXT NOT NULL,chunk_id INTEGER NOT NULL,chunk_hash TEXT NOT NULL,source_count INTEGER NOT NULL,PRIMARY KEY(revision,chunk_id));
CREATE TABLE IF NOT EXISTS catalogue_state(id INTEGER PRIMARY KEY CHECK(id=1),revision TEXT NOT NULL,generation INTEGER NOT NULL,source_count INTEGER NOT NULL,activated_at TEXT NOT NULL);
