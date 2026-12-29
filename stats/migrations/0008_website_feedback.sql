-- Optional private website feedback. No tracking identifiers or IP addresses.
-- The six-hour cron deletes expired records; owner inbox excludes them at 90 days.
CREATE TABLE IF NOT EXISTS website_feedback (
  id TEXT PRIMARY KEY NOT NULL,
  ts INTEGER NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('idea','bug','general')),
  platform TEXT NOT NULL CHECK (platform IN ('','mac','windows')),
  locale TEXT NOT NULL CHECK (locale IN ('en','it','es','fr','de')),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 5 AND 2000),
  reply_email TEXT CHECK (reply_email IS NULL OR length(reply_email) BETWEEN 3 AND 254)
);
CREATE INDEX IF NOT EXISTS website_feedback_ts ON website_feedback(ts);
