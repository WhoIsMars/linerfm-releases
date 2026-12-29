# Private website feedback rollout

This is a candidate, not an instruction to deploy without owner approval. Do not write to the live D1 database or enable the route until the release is approved. No paid integration or email service is necessary.

## Data boundary

* Public POST /feedback only from linerfm.xyz/www, with streamed 10 KiB cap and strict known-field schema; honeypot, existing rate-limit binding with disjoint feedback:IP keys (no IP stored), 50 accepted submissions per UTC day enforced by one SQL statement.
* One isolated website_feedback table. Random receipt ID, submitted category/message, optional computer and reply email, locale and timestamp. No connection to visitors, licenses, newsletter, marketing, analytics or Discord. No attachments or automatic email. The reply address is solely for follow-up to that submission.
* Owner inbox /dashboard/feedback-inbox is authenticated using the existing dashboard password or valid /dashboard cookie. It is read-only, no-store, escaped, CSP locked, no external scripts, excludes expired records at 90 days and paginates up to the 50/day ×90-day cap.
* The existing scheduled event runs cleanupFeedback every six hours and deletes rows at or before the 90-day cutoff even with feedback disabled. D1 backup retention follows existing account policy. Never export PII into analytics logs or publish feedback automatically. Obtain separate author permission before quoting private submissions.
* A person may request correction/deletion through support using their private receipt code. Validate exact receipt UUID, then use an authorized, parameterized deletion for only that receipt; never concatenate untrusted input into SQL, and never expose submissions publicly.

## Gated deploy procedure (after explicit approval)

1. Review exact clean base and current deployed Worker configuration/versions; verify there are no concurrent Worker changes. Snapshot current version/config for rollback; do not dump production PII. Confirm existing D1 and LEAD_LIMIT bindings and cron; no new services required.
2. Apply only migrations/0008_website_feedback.sql to the existing D1, idempotently; check table/index shape only, no real feedback.
3. Deploy reviewed Worker with FEEDBACK_ENABLED=0. Verify unauthenticated owner route returns 401, authenticated inbox works and is empty or shows existing records only to owner; POST /feedback from authorized Origin returns 503 while disabled. Do not fabricate a production submission.
4. After confirming the Worker and no conflicts, enable FEEDBACK_ENABLED=1 and persist that exact approved setting in deployment configuration so routine deploys do not disable it. Publish site only after Worker is active. Check live feedback page without accepting tracking or submitting PII; exercise positive request path in local test/preview and use a real owner-authorized submission only if needed.
5. Owner inbox at https://linerfm-site-stats.piccoletto.workers.dev/dashboard/feedback-inbox (existing dashboard session). User can announce https://linerfm.xyz/feedback/ himself; no automatic announcement.

## Rollback

If form or Worker misbehaves, set FEEDBACK_ENABLED=0 immediately using reviewed deployment config; this preserves submitted records and cron cleanup. Revert website CTA/page only as necessary. If reverting the Worker entirely, keep cleanupFeedback (or an approved equivalent scheduled expiry job) for any stored messages. Never drop the table or delete all feedback silently. If no production messages were accepted, leave the unused migration intact. The website continues to offer direct email/Discord support even if the form is temporarily unavailable.
