-- Fixed-account private notebooks. No account creation or shared note ownership.
CREATE TABLE IF NOT EXISTS private_note_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL CHECK(user_id IN ('jayesh','jatin','strr')),credential_version TEXT NOT NULL,created_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS private_notes(user_id TEXT NOT NULL CHECK(user_id IN ('jayesh','jatin','strr')),id TEXT NOT NULL,title TEXT NOT NULL,content TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),updated_at TEXT NOT NULL,PRIMARY KEY(user_id,id));
CREATE TABLE IF NOT EXISTS private_login_limits(key TEXT PRIMARY KEY,window INTEGER NOT NULL,count INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS private_login_window ON private_login_limits(window);
