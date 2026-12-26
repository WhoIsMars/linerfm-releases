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
