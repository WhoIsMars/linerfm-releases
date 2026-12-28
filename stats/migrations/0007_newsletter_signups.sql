-- Optional first-party double opt-in. Pending records expire in 48 hours and are cleaned by cron.
-- Confirmed records are only active until unsubscribe/deletion; never imported from any other table.
CREATE TABLE IF NOT EXISTS newsletter_signups (
  email TEXT PRIMARY KEY NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('en','it','es','fr','de')),
  consent_version TEXT NOT NULL,
  request_ts INTEGER NOT NULL,
  expires_ts INTEGER,
  confirm_hash TEXT UNIQUE,
  unsubscribe_token TEXT NOT NULL UNIQUE,
  delivery TEXT NOT NULL CHECK (delivery IN ('reserved','sent','failed')),
  confirmed_ts INTEGER,
  CHECK ((confirmed_ts IS NULL AND expires_ts IS NOT NULL AND confirm_hash IS NOT NULL) OR
         (confirmed_ts IS NOT NULL AND expires_ts IS NULL AND confirm_hash IS NULL))
);
CREATE INDEX IF NOT EXISTS newsletter_expiry ON newsletter_signups (expires_ts) WHERE confirmed_ts IS NULL;
CREATE TABLE IF NOT EXISTS newsletter_send_budget (
  day INTEGER PRIMARY KEY,
  sends INTEGER NOT NULL CHECK (sends BETWEEN 1 AND 20)
);

