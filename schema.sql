-- LootDrop owner stats (Cloudflare D1). One compact row per tracked event.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,            -- unix epoch seconds
  day_wib TEXT NOT NULL,          -- YYYY-MM-DD in Asia/Jakarta (UTC+7)
  session_hash TEXT NOT NULL,     -- anonymized daily hash (rotates every WIB day)
  type TEXT NOT NULL,             -- pv | code_copy | deal_click | daily_play
  path TEXT NOT NULL,
  source TEXT NOT NULL,           -- normalized referrer bucket
  country TEXT NOT NULL,          -- ISO country from request.cf.country
  device TEXT NOT NULL            -- mobile | desktop
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
CREATE INDEX IF NOT EXISTS idx_events_day_type ON events(day_wib, type);

-- Tiny rollups kept forever; raw events older than 30 days are folded in here and deleted.
CREATE TABLE IF NOT EXISTS daily_summary (
  day_wib TEXT NOT NULL,
  type TEXT NOT NULL,
  events INTEGER NOT NULL DEFAULT 0,
  uniques INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day_wib, type)
);
CREATE TABLE IF NOT EXISTS daily_breakdown (
  day_wib TEXT NOT NULL,
  dim TEXT NOT NULL,              -- source | path | country | device
  key TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day_wib, dim, key)
);

-- Server-automated content cache (updated ONLY by the 2-hour scheduled cron; ~6 writes/run = $0 extra).
CREATE TABLE IF NOT EXISTS content_cache (
  key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
