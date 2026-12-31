-- Gole Awareness accounts, sessions, progress and scores (same schema the Worker applies on first use)
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, department TEXT NOT NULL DEFAULT 'General', role TEXT NOT NULL DEFAULT 'learner', track TEXT NOT NULL DEFAULT 'all', salt TEXT NOT NULL, hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, last_login_at TEXT, changed_at TEXT);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS progress (user_id TEXT NOT NULL, course_id TEXT NOT NULL, episode_id TEXT NOT NULL, best_score INTEGER NOT NULL DEFAULT 0, max_score INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, passed INTEGER NOT NULL DEFAULT 0, passed_at TEXT, tested_out INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, course_id, episode_id));
CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, course_id TEXT NOT NULL, episode_id TEXT NOT NULL, score INTEGER NOT NULL, max INTEGER NOT NULL, passed INTEGER NOT NULL, counted INTEGER NOT NULL, integrity TEXT, active_sec INTEGER, duration_sec INTEGER, pretest INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS attempts_user ON attempts(user_id);
CREATE TABLE IF NOT EXISTS login_fails (email TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS signup_limits (ip_hash TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS certs (code TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, course TEXT NOT NULL, completed_at TEXT NOT NULL);
