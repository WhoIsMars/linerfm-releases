// Display provider gross separately; a sale count is never used as a financial amount.
function salesSummary(s, overview = false, users = null) {
  const counts = s.byProvider || {};
  const number = (value) => value == null ? "Unavailable" : N(value);
  const gross = (values) => values == null ? "Unavailable" : !values.length ? "No paid orders"
    : values.map((entry) => eur(entry.cents, entry.currency)).join(" · ");
  const paid = number(s.paid);
  const countsText = "Stripe " + number(counts.stripe) + " · Lemon Squeezy " + number(counts.lemon);
  const asOf = s.money?.stripeGrossAsOf;
  const stripeFoot = asOf == null ? "" : " · verified " + new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/Rome" }).format(asOf);
  const totals = [
    ["Gross total", s.money?.combinedGross, "All time · before fees, taxes and partial refunds"],
    ["Stripe gross", s.money?.stripeGross, pluralOrUnknown(counts.stripe) + stripeFoot],
    ["Lemon Squeezy gross", s.money?.lemonGross, pluralOrUnknown(counts.lemon)],
  ];
  function pluralOrUnknown(value) {
    return value == null ? "Order count unavailable" : N(value) + (value === 1 ? " paid order" : " paid orders");
  }
  const metrics = (tag) => totals.map(([label, values, foot]) =>
    '<div><dt>' + esc(label) + '</dt><dd>' + esc(gross(values)) + '</dd><' + tag + '>' + esc(foot) + '</' + tag + '></div>'
  ).join("");
  const coverage = s.money?.combinedGross == null
    ? "Gross total requires verified amounts from both providers. Net payouts are not shown."
    : (asOf == null ? "" : "Stripe is a verified snapshot, not a live feed. ") + "Gross amounts are shown in their original currencies, with no conversion. Fully refunded orders are excluded; net payouts are not shown.";
  if (overview) return '<section class="signal-hero" aria-label="Sales and revenue">' +
    '<div class="signal-summary-head"><div><p class="signal-period">Business snapshot</p><h2>Sales &amp; revenue</h2></div>' +
    '<a class="signal-link" href="#sales">Sales details <span aria-hidden="true">↗</span></a></div>' +
    '<dl class="signal-sales"><div><dt>Paid orders</dt><dd>' + esc(paid) +
    '</dd><small>All time · ' + esc(countsText) + '</small></div>' +
    metrics("small") + '</dl><dl class="signal-sales signal-users">' +
    '<div><dt><a href="#users">Active computers</a></dt><dd>' + esc(users?.active7 == null ? "Unavailable" : N(users.active7)) +
    '</dd><small>Last 7 days</small></div>' +
    '<div><dt><a href="#downloads">Website downloaders</a></dt><dd>' + esc(overview.downloaders30 == null ? "Unavailable" : N(overview.downloaders30)) +
    '</dd><small>Last 30 days · not installations</small></div></dl>' +
    '<p class="signal-coverage">' + esc(coverage) + '</p></section>';
  return '<section class="box money-summary" aria-label="Sales and revenue">' +
    '<div class="money-heading"><h2>Sales &amp; revenue</h2><small>All time</small></div>' +
    '<dl class="money-values"><div><dt>Paid orders</dt><dd>' + esc(paid) + '</dd><span>' + esc(countsText) +
    '</span></div>' + metrics("span") + '</dl>' +
    '<p class="money-note">' + esc(coverage) + '</p></section>';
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
