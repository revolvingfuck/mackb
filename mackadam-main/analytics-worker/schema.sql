CREATE TABLE IF NOT EXISTS hits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,            -- unix seconds
  type TEXT NOT NULL,             -- pageview | leave | event
  pid TEXT, sid TEXT, visitor TEXT,   -- pageview id, session id, daily-rotating hashed visitor
  path TEXT, title TEXT, referrer TEXT, ref_host TEXT,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT,
  name TEXT, props TEXT,          -- custom events
  country TEXT, region TEXT, city TEXT, lat REAL, lon REAL, tz TEXT,
  asn INTEGER, isp TEXT, colo TEXT,
  browser TEXT, os TEXT, device TEXT, ua TEXT, lang TEXT,
  screen TEXT, viewport TEXT, dpr REAL, conn TEXT,
  touch INTEGER, dark INTEGER, cores INTEGER, mem REAL,
  ttfb INTEGER, dcl INTEGER, load_ms INTEGER,   -- page speed (ms)
  duration INTEGER, scroll INTEGER              -- seconds visible, max scroll %
);
CREATE INDEX IF NOT EXISTS idx_hits_ts ON hits(ts);
