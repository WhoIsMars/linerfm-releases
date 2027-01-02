# linerfm-site-stats

Worker Cloudflare delle visite del sito (`/hit`, `/lead`), della dashboard dell'owner (`/dashboard`) e del riepilogo su Discord.

**Il worker si pubblica solo da `main`** (`npx wrangler deploy` da un checkout di `main`): un deploy da un altro branch riporta indietro la dashboard.

Test: `npx vitest run`, tipi: `npx tsc --noEmit`. La pagina `/dashboard` viene da `~/LinerFM-Social/review/index.html`: `node scripts/copy-dash-page.mjs` prima di test e deploy.

### Stripe gross in the private dashboard

Set the optional Worker secret `DASH_STRIPE_READ_KEY` to a dedicated **live restricted** Stripe key with **Checkout Sessions: Read** and no write access. Configure it through Cloudflare secrets, never as a public variable or in source control. The dashboard reconciles paid license-ledger IDs against live Stripe receipts, stores only currency totals, and withholds the combined gross if either provider is missing. Gross is reported per currency before fees and partial refunds, and excludes fully refunded orders per the order ledger; it is not the net payout. Checkout and webhook secrets are unrelated and must not be used.

### Stripe sales net and payout dates (read-only)

The dashboard keeps three different figures separate: customer gross and verified
LinerFM sales net (Overview), account-wide available/pending Stripe balance (Sales),
and existing Stripe payouts with Stripe's estimated bank arrival (Sales). The
payout link opens Stripe Balances; the Worker never initiates a payout or changes
account settings.

The existing restricted live read key must be permitted to read Checkout Sessions,
Payment Intents with expanded Charges and Balance Transactions, Balance, and
Payouts. Do not copy the key into a browser, log or source file. Missing permissions,
incomplete reconciliation, or stale data are not inferred as zero. The pending
timeline shows Rome calendar days and only claims complete coverage when the bounded
90-day transaction scan reconciles to the independent Stripe pending balance.
Payouts are read separately and are never added to pending or available balance.

The sales net only includes the same eligible LinerFM license-ledger checkouts as
gross. It verifies same-currency captured charges, reconciled standard Stripe fees,
and no partial refund or dispute. Sales tax is subtracted only if actually reported
(explicit positive Checkout tax or completed Stripe Tax); otherwise only the
clearly-labelled after-fees figure is available. If Stripe fees, tax, or refund/FX
reconciliation cannot be established, the relevant net is unavailable. The net
is not income-tax-adjusted and is not a payout or bank balance. Lemon Squeezy
continues to contribute to the gross totals, not to an unverified combined net.

### Money and goal (Overview)

`/dashboard/api/wallet` (`src/dash-wallet.ts`) returns Stripe balance, unlock dates and payouts, the Lemon Squeezy
amount estimated from its orders (no payout or balance API exists), and the total towards the owner's goal. It reads two
D1 rows by key per call and caches the providers for 5 minutes: keep it independent from `numbers()`. The owner's own
figure and goal are typed in the page and live only in `dash_snapshot` (`wallet-goal`), never in this repository.
Payouts dated up to the day that figure was saved are treated as already in it. Bank dates need the Stripe key to read
the account's payout schedule; without that permission the page says so and shows no estimated bank date.

### Sales growth (Today)

The 10 paid-order daily target uses the existing Rome-day Stripe license ledger
and paid Lemon Squeezy orders, never activations or download counts. The previous
seven **completed** Rome calendar days are compared with 70 orders. Partial or
missing provider coverage shows known counts only, without a gap or pace estimate.
The existing gross, verified Stripe net, estimated Lemon net and wallet remain
separate; no combined net estimate is introduced.

The acquisition section reads only existing `hits` types (`view`, `pricing_view`,
`download`, `checkout`) in the same indexed Today read; Checkout and pricing rows are returned only for the recent seven dates. The seven Rome dates including
Today are deduplicated by viewed tab; pricing, Buy clicks and downloads describe
signals on those same tabs, not a sequential conversion funnel or people. Source
and client come from the first view in that range. Other or unknown sources and
missing client data stay visible; download destination groups may overlap.
Checkout attention compares the independent current-day Buy-click and paid-order
counts only when both provider counts are readable; it is not attribution or proof
of abandonment. Explicit test source tags are excluded using the current filter;
site opt-out is applied during collection. Historical untagged traffic cannot be
retroactively attributed to the owner. No extra collection, identifier output,
provider API call, database migration, or dashboard write is needed.

Use `node test/growth-browser.mjs [screenshot-dir]` to exercise the generated page
with synthetic data, offline in a transient headless browser. Re-run
`scripts/copy-dash-page.mjs` from the intended raw template before any authorized
release and review the generated bundle diff. This change leaves the local raw
template, all other dashboard tabs and provider/consent/security code unchanged.

### Newsletter (separate optional consent)

- Uses `POST /newsletter` on this Worker, with plain-text JSON `{email,locale,consent:true,version}`; only linerfm.xyz/www origins. No reuse of leads, order data, customer accounts or trial emails. No public list endpoint.
- Consent version `2026-12-28-v1` identifies the explicit checkbox and scope in `site/src/components/Newsletter.astro` (updates, styles, offers, unsubscribable). New versions require explicit new opt-in if scope changes. Visible email links use branded static pages at linerfm.xyz/newsletter/confirm/ and unsubscribe/ with fragment-only tokens. No analytics, referrer, or external images; token sent solely in explicit CORS POST body to the existing Worker. Direct Worker GET preview remains non-mutating and RFC 8058 one-click POST erases signup immediately. 48-hour confirmation token, only hash stored. Future campaigns must re-check current consent before every send, never use stale exports, omit pending subscribers, include visible unsubscribe and List-Unsubscribe / List-Unsubscribe-Post headers, no analytics pixels/redirect trackers, and no mail unless owner separately requests it.
- Same Resend sender `hello@linerfm.xyz`, premium HTML confirmation plus plain-text alternative and embedded CID logo. Existing per-IP limiter is isolated by its key prefix, plus D1 shared budget 20 attempted confirmations per UTC day to protect transactional mail. No PII in rate-limit table. Pending requests cleaned every six hours; confirmed records until unsubscribe.
- Aggregate count (no email addresses): `SELECT COUNT(*) AS active_confirmed FROM newsletter_signups WHERE confirmed_ts IS NOT NULL;` Pending count: `SELECT COUNT(*) FROM newsletter_signups WHERE confirmed_ts IS NULL AND expires_ts > unixepoch()*1000;`. For an explicitly authorized send only, a restricted server-side export may use `SELECT email, locale, consent_version, confirmed_ts, unsubscribe_token FROM newsletter_signups WHERE confirmed_ts IS NOT NULL;`. Keep the list private, do not paste into chats, logs or Git, do not persist a second list; re-read eligibility immediately before sending. Link base: `https://linerfm-site-stats.piccoletto.workers.dev/newsletter/unsubscribe?token=<unsubscribe_token>&lang=<locale>`.
- Release sequence: confirm Resend verified sender, open/click tracking OFF at domain level, consent/privacy text, and provider limits. Preview gateway/Worker + exact browser workflow with owner-authorized test address before exposing the live form; no actual campaigns. Install only additive migration `0007_newsletter_signups.sql` on the existing stats D1. Confirm current production Worker version/provenance before deploying from current main per README (never replace an unrelated dashboard version). Keep `NEWSLETTER_ENABLED=0` until ready. Enable endpoint, verify request validation and confirm/unsubscribe, then publish site; rollback/disable new signups if confirmation delivery is not secure. Unsubscribes remain available when signups disabled.


### Dodo Payments (owner-only; default OFF)

The live payment Worker owns all mutations and verifies signed webhooks against
independent Live payment detail. This stats Worker only reads its aggregate
`dodo_live_summary` view (migrations 0009–0012). Do not apply Dodo migrations
from the stats project. `DASH_DODO_BOOK=1` makes the authenticated Today page
show Dodo currency-specific gross, paid successes, refunds, disputes and
delivery statuses; eligible dated successes join Today, the 30-day chart and
sales goals. Full refunds and disputes are excluded from comparable totals.
Undated eligible payments, unknown amounts/currencies, errors, or a truncated
read never become a fabricated zero or complete total. Currency is not
converted. Lifetime sales, net and wallet remain Stripe/Lemon-only.

Optional `DASH_DODO_RECONCILE=1` and `DASH_DODO_DELIVERY_SLA_MINUTES` must match
the reviewed payment Worker SLA (integer 1–120). Counts across all dates and
the first 20 validated opaque order references with safe mapped reasons are
visible only behind owner authentication. No raw customer data, receipt
content, payment/session/correlation identifiers other than these explicitly
enabled order references, emails or license keys are read into responses.
No automatic messages, payment retries or manual license generation. A missing
reconciliation result is explicitly unavailable; consult the Worker guard and
support. A "fulfilled" count only means the mail service accepted the message.
Leave all flags absent until separately authorized; setting them is a separate
production action. No provider API calls or credentials are required here.
