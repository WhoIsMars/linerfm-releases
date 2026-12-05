# linerfm-site-stats

Worker Cloudflare delle visite del sito (`/hit`, `/lead`), della dashboard dell'owner (`/dashboard`) e del riepilogo su Discord.

**Il worker si pubblica solo da `main`** (`npx wrangler deploy` da un checkout di `main`): un deploy da un altro branch riporta indietro la dashboard.

Test: `npx vitest run`, tipi: `npx tsc --noEmit`. La pagina `/dashboard` viene da `~/LinerFM-Social/review/index.html`: `node scripts/copy-dash-page.mjs` prima di test e deploy.

### Stripe gross in the private dashboard

Set the optional Worker secret `DASH_STRIPE_READ_KEY` to a dedicated **live restricted** Stripe key with **Checkout Sessions: Read** and no write access. Configure it through Cloudflare secrets, never as a public variable or in source control. The dashboard reconciles paid license-ledger IDs against live Stripe receipts, stores only currency totals, and withholds the combined gross if either provider is missing. Gross is reported per currency before fees and partial refunds, and excludes fully refunded orders per the order ledger; it is not the net payout. Checkout and webhook secrets are unrelated and must not be used.
