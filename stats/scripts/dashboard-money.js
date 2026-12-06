// Display provider gross separately; a sale count is never used as a financial amount.
function salesSummary(s, overview = false, users = null) {
  const counts = s.byProvider || {}, m = s.money || {};
  const count = (value) => value == null ? "—" : N(value);
  const figures = (values, empty = "No paid orders") => values == null ? "—" : !values.length ? empty :
    values.map(({cents, currency}) => new Intl.NumberFormat("it-IT", {style: "currency", currency}).format(cents / 100)).join(" · ");
  const period = m.stripeGrossAsOf == null ? "" : " Stripe gross is a dated snapshot (" +
    new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "short", timeZone: "Europe/Rome"}).format(m.stripeGrossAsOf) + ").";
  const headline = '<dl class="overview-ledger-kpis"><div class="ledger-main"><dt>Gross total</dt><dd>' +
    esc(figures(m.combinedGross)) + '</dd><small>All time · amount paid by customers</small></div>' +
    '<div><dt>Paid orders</dt><dd>' + esc(count(s.paid)) + '</dd><small>All time · both providers</small></div></dl>';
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
  const audience = !overview ? "" : '<dl class="signal-sales signal-users"><div><dt><a href="#users">Active computers</a></dt><dd>' +
    esc(count(users?.active7)) + '</dd><small>Last 7 days</small></div><div><dt><a href="#downloads">Website downloaders</a></dt><dd>' +
    esc(count(overview.downloaders30)) + '</dd><small>Last 30 days · not installations</small></div></dl>';
  return '<section class="signal-hero overview-ledger" aria-label="Sales and revenue"><div class="signal-summary-head"><div>' +
    '<p class="signal-period">Business snapshot</p><h2>Sales &amp; revenue</h2></div>' +
    (overview ? '<a class="signal-link" href="#sales">Sales details <span aria-hidden="true">↗</span></a>' : '') +
    '</div>' + headline + breakdown + balances + audience + '</section>';
}

function signalOverview(d, ov) {
  const local = ov.local, o = d.overview;
  $("#count").textContent = (local.status.pronto || 0) + " ready";
  const list = [
    [local.overdue, "Posts to reschedule", "#queue-desktop", "warn"],
    [local.to_review ?? local.new_edits, "Posts to review", "#queue-reels", "warn"],
    [local.decisions_open, "Open decisions", "#decisions", "warn"],
    [local.unread, "Unread feedback", "#feedback", "warn"],
    [o.refused24, "License refusals in 24 h", "#security", "bad"],
  ].filter(([n]) => Number(n) > 0);
  const alerts = list.length ? '<section class="signal-attention" aria-label="Needs attention"><h2>Needs attention</h2>' +
    list.map(([n, label, link, tone]) => '<a href="' + link + '" data-tone="' + tone + '"><b>' + N(n) + '</b> ' + label + '</a>').join("") + '</section>' : "";
  const rows = o.days.map((row, i) => ({ day: row.day, visits: row.visits, downloads: row.downloads,
    sales: o.sales.days[i] || 0 }));
  $("#view").dataset.ok = "1";
  return alerts + salesSummary(o.sales, o, d.users) +
    '<section class="signal-trend box hero" aria-label="Visits, downloads and sales">' + heroHtml(rows, o.sales.paid != null) + '</section>';
}
