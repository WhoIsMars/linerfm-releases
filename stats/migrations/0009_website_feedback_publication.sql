-- Explicit, forward-only publication consent; there is no backfill of private feedback.
CREATE TABLE IF NOT EXISTS website_feedback_publication (
  feedback_id TEXT PRIMARY KEY NOT NULL REFERENCES website_feedback(id) ON DELETE CASCADE,
  consent_ts INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','approved','withdrawn')),
  approved_ts INTEGER,
  CHECK ((state = 'approved' AND approved_ts IS NOT NULL) OR (state <> 'approved' AND approved_ts IS NULL))
);
CREATE INDEX IF NOT EXISTS website_feedback_publication_state ON website_feedback_publication(state, approved_ts);
