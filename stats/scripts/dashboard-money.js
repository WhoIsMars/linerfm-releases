// Display provider gross separately; a sale count is never used as a financial amount.
function salesSummary(s, history = null) {
  const counts = s.byProvider || {}, m = s.money || {};
  const count = (value) => value == null ? "—" : N(value);
  const figures = (values, empty = "No paid orders") => values == null ? "—" : !values.length ? empty :
    values.map(({cents, currency}) => new Intl.NumberFormat("it-IT", {style: "currency", currency}).format(cents / 100)).join(" · ");
  const period = m.stripeGrossAsOf == null ? "" : " Stripe gross is a dated snapshot (" +
    new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "short", timeZone: "Europe/Rome"}).format(m.stripeGrossAsOf) + ").";
  const headline = '<dl class="overview-ledger-kpis"><div class="ledger-main"' + (m.combinedGross == null ? ' data-missing' : "") + '><dt>Gross total</dt><dd>' +
    esc(figures(m.combinedGross)) + '</dd><small>All time · amount paid by customers</small></div>' +
    '<div><dt>Paid orders</dt><dd' + (s.paid > 0 ? ' class="ledger-positive"' : "") + '>' + esc(count(s.paid)) + '</dd><small>All time · both providers</small></div></dl>';
  const gross = m.combinedGross;
  const average = s.paid > 0 && gross?.length === 1 ?
    figures([{currency:gross[0].currency, cents:Math.round(gross[0].cents / s.paid)}]) : "—";
  const offer = '<dl class="overview-ledger-kpis"><div><dt>Current license</dt><dd>€13.49</dd>' +
    '<small>One-time · €10.00 net target after tax and fees</small></div>' +
    '<div><dt>Gross per paid order</dt><dd>' + esc(average) +
    '</dd><small>All time · shown for a single currency only</small></div></dl>';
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
    '<p class="signal-coverage">Net sales after taxes and fees aren’t available here. Check the provider reports; payouts are separate from sales.</p>' +
    '<p class="ledger-links"><a href="https://dashboard.stripe.com/balance/overview" target="_blank" rel="noopener noreferrer">Stripe balances ↗</a>' +
    '<a href="https://app.lemonsqueezy.com/payouts" target="_blank" rel="noopener noreferrer">Lemon Squeezy payouts ↗</a></p></section>';
  const audience = !history ? "" : '<dl class="signal-sales signal-users"><div><dt><a href="#users">Active computers</a></dt><dd>' +
    esc(count(history.activeComputers7)) + '</dd><small>Last 7 days</small></div><div><dt><a href="#downloads">Website downloaders</a></dt><dd>' +
    esc(count(history.websiteDownloaders30)) + '</dd><small>Last 30 days · not installations</small></div></dl>';
  return '<section class="signal-hero overview-ledger" aria-label="Sales and revenue"><div class="signal-summary-head"><div>' +
    '<p class="signal-period">Business snapshot</p><h2>Sales &amp; revenue</h2></div>' +
    (history ? '<a class="signal-link" href="#sales">Sales details <span aria-hidden="true">↗</span></a>' : '') +
    '</div>' + headline + offer + breakdown + balances + audience + '</section>';
}
