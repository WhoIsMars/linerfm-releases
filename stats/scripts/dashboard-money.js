// Display provider gross separately; a sale count is never used as a financial amount.
function salesSummary(s, history = null) {
  const counts = s.byProvider || {}, m = s.money || {};
  const count = (value) => value == null ? "—" : N(value);
  const figures = (values, empty = "No paid orders") => values == null ? "—" : !values.length ? empty :
    values.map(({cents, currency}) => new Intl.NumberFormat("it-IT", {style: "currency", currency}).format(cents / 100)).join(" · ");
  const money = (values) => values == null ? "Unavailable" : figures(values, "€0.00");
  const stripeNet = m.stripeNet || {};
  const period = m.stripeGrossAsOf == null ? "" : " Stripe gross is a dated snapshot (" +
    new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "short", timeZone: "Europe/Rome"}).format(m.stripeGrossAsOf) + ").";
  const headline = '<dl class="overview-ledger-kpis"><div class="ledger-main"' + (m.combinedGross == null ? ' data-missing' : "") + '><dt>Gross total</dt><dd>' +
    esc(figures(m.combinedGross)) + '</dd><small>All time · amount paid by customers</small></div>' +
    '<div><dt>Stripe net sales</dt><dd>' + esc(money(stripeNet.afterFeesAndCollectedTax)) + '</dd><small>All time · after Stripe fees and observed sales tax</small></div>' +
    '<div><dt>Paid orders</dt><dd' + (s.paid > 0 ? ' class="ledger-positive"' : "") + '>' + esc(count(s.paid)) + '</dd><small>All time · both providers</small></div></dl>';
  const breakdown = '<table class="overview-ledger-table"><caption>Gross sales by provider</caption><thead><tr>' +
    '<th scope="col">Provider</th><th scope="col">Orders</th><th scope="col">Gross</th></tr></thead><tbody>' +
    [["Stripe", counts.stripe, m.stripeGross], ["Lemon Squeezy", counts.lemon, m.lemonGross]].map(([label, qty, amount]) =>
      '<tr><th scope="row">' + esc(label) + '</th><td>' + esc(count(qty)) + '</td><td>' + esc(figures(amount)) + '</td></tr>').join("") +
    '</tbody></table><p class="signal-coverage">' + esc(m.combinedGross == null ?
      "Gross total requires verified amounts from both providers." :
      "Gross includes taxes charged to customers and is before fees and partial refunds. Fully refunded orders are excluded." + period) + '</p>';
  const balances = '<section class="overview-balances" aria-label="Balances and net sales">' +
    '<h3>Balances &amp; net sales</h3>' +
    (m.stripeBalance ? '<p><b>Stripe balance</b> <span>Available ' + esc(figures(m.stripeBalance.available, "None")) + '</span><span>Pending ' +
      esc(figures(m.stripeBalance.pending, "None")) + '</span></p><p class="signal-coverage">The Stripe account balance is not the lifetime net from sales.</p>' : '') +
    (stripeNet.afterFees != null && stripeNet.afterFeesAndCollectedTax == null ?
      '<p><b>Stripe sales after fees only</b><span>' + esc(money(stripeNet.afterFees)) + '</span></p>' : '') +
    '<p class="signal-coverage">' + esc(stripeNet.afterFeesAndCollectedTax == null
      ? "Stripe net needs reconciled fees and sales tax data. Lemon Squeezy net is not verified here."
      : "Stripe net excludes verified sales tax and Stripe processing fees, not income tax. Lemon Squeezy net is not verified here.") + '</p>' +
    '<p class="ledger-links"><a href="https://dashboard.stripe.com/balance/overview" target="_blank" rel="noopener noreferrer">Stripe balances ↗</a>' +
    '<a href="https://app.lemonsqueezy.com/payouts" target="_blank" rel="noopener noreferrer">Lemon Squeezy payouts ↗</a></p></section>';
  const audience = !history ? "" : '<dl class="signal-sales signal-users"><div><dt><a href="#users">Active computers</a></dt><dd>' +
    esc(count(history.activeComputers7)) + '</dd><small>Last 7 days</small></div><div><dt><a href="#downloads">Website downloaders</a></dt><dd>' +
    esc(count(history.websiteDownloaders30)) + '</dd><small>Last 30 days · not installations</small></div></dl>';
  return '<section class="signal-hero overview-ledger" aria-label="Sales and revenue"><div class="signal-summary-head"><div>' +
    '<p class="signal-period">Business snapshot</p><h2>Sales &amp; revenue</h2></div>' +
    (history ? '<a class="signal-link" href="#sales">Sales details <span aria-hidden="true">↗</span></a>' : '') +
    '</div>' + headline + breakdown + balances + audience + '</section>';
}

function stripePayoutSchedule(s) {
  const m = s.money || {}, flow = m.stripeCashFlow || {};
  const amount = ({cents, currency}) => new Intl.NumberFormat("it-IT", {style: "currency", currency}).format(cents / 100);
  const balance = (items) => items == null ? "Unavailable" : items.map(amount).join(" · ") || "None";
  const date = (value) => new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"})
    .format(new Date(value + "T12:00:00Z"));
  const table = (rows, caption, empty, status = null) => rows == null || !rows.length
    ? '<h3>' + esc(caption) + '</h3><p class="signal-coverage">' + esc(rows == null ? "Unavailable from Stripe." : empty) + '</p>'
    : '<table class="overview-ledger-table"><caption>' + esc(caption) + '</caption><thead><tr><th scope="col">Date</th><th scope="col">Amount</th>' +
      (status ? '<th scope="col">Status</th>' : '') + '</tr></thead><tbody>' + rows.map(row =>
        '<tr><th scope="row">' + esc(date(row.day)) + '</th><td>' + esc(amount(row)) + '</td>' +
        (status ? '<td>' + esc(status[row.status] || "Unknown") + '</td>' : '') + '</tr>').join("") + '</tbody></table>';
  return '<section class="signal-hero overview-ledger" aria-label="Stripe availability and bank payouts">' +
    '<h2>Stripe balance &amp; payouts</h2><dl class="overview-ledger-kpis"><div><dt>Available on Stripe</dt><dd>' +
    esc(balance(m.stripeBalance?.available)) + '</dd><small>Ready for payout subject to account settings</small></div>' +
    '<div><dt>Pending on Stripe</dt><dd>' + esc(balance(m.stripeBalance?.pending)) +
    '</dd><small>Not available for payout yet</small></div></dl>' +
    '<p class="signal-coverage">Stripe account-wide balances. These are separate from LinerFM sales and from bank payouts already created.</p>' +
    table(flow.settlement, "Expected to become available on Stripe", flow.settlementComplete ? "No dated pending funds." : "No pending dates could be reconciled.") +
    (flow.settlement != null && !flow.settlementComplete ? '<p class="signal-coverage">Partial schedule: these dates do not reconcile to the full pending balance.</p>' : '') +
    table(flow.payouts, "Expected bank arrival · payouts already created", "No upcoming or recently reported payouts returned by Stripe.", {
      pending: "Pending", in_transit: "In transit", paid: "Reported paid by Stripe",
    }) +
    '<p class="signal-coverage">Bank dates are estimates from Stripe. Funds becoming available on Stripe are not a bank payout.</p>' +
    '<p class="ledger-links"><a href="https://dashboard.stripe.com/balance/overview" target="_blank" rel="noopener noreferrer">Open Stripe Balances ↗</a></p>' +
    '<p class="signal-coverage">Use Stripe Balances to check your automatic schedule or initiate a manual payout if enabled. No payout is initiated here.</p></section>';
}
