CREATE TABLE IF NOT EXISTS news_translations(id TEXT PRIMARY KEY,headline TEXT NOT NULL,summary TEXT NOT NULL,original_language TEXT,state TEXT NOT NULL DEFAULT 'pending',record TEXT,next_attempt TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS news_translations_due ON news_translations(state,next_attempt,id);
