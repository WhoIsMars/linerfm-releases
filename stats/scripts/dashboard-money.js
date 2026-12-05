// Display provider gross separately; a sale count is never used as a financial amount.
function salesSummary(s, overview = false) {
  const values = s.money?.lemonGross ?? null;
  const counts = s.byProvider || {};
  const amount = values === null ? "Unavailable" : !values.length ? "No paid orders"
    : values.map((entry) => eur(entry.cents, entry.currency)).join(" · ");
  const paid = s.paid == null ? "Unavailable" : N(s.paid);
  const number = (v) => v == null ? "unavailable" : N(v);
  const countsText = "Stripe " + number(counts.stripe) + " · Lemon Squeezy " + number(counts.lemon);
  const mark = '<div class="signal-art" aria-hidden="true">' +
    '<svg class="signal-record" viewBox="0 0 360 320" fill="none" focusable="false">' +
    '<defs><linearGradient id="signal-vinyl" x1="42" y1="225" x2="300" y2="65" gradientUnits="userSpaceOnUse">' +
    '<stop stop-color="#16101a"/><stop offset=".48" stop-color="#492352"/><stop offset=".68" stop-color="#25203d"/><stop offset="1" stop-color="#0e0b15"/></linearGradient>' +
    '<radialGradient id="signal-label"><stop stop-color="#ee9b80"/><stop offset="1" stop-color="#b2465c"/></radialGradient>' +
    '<linearGradient id="signal-shine"><stop stop-color="#ffe2b7" stop-opacity="0"/><stop offset=".5" stop-color="#ffe2b7" stop-opacity=".85"/><stop offset="1" stop-color="#ffe2b7" stop-opacity="0"/></linearGradient>' +
    '<pattern id="signal-dots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".7" fill="#e2b9ff"/></pattern>' +
    '<clipPath id="signal-disc-clip"><circle cx="180" cy="160" r="118"/></clipPath></defs>' +
    '<circle cx="180" cy="160" r="138" stroke="#feac89" stroke-opacity=".19" stroke-dasharray="1 9"/>' +
    '<circle cx="180" cy="160" r="126" stroke="#d3a7f5" stroke-opacity=".32" stroke-width=".6"/>' +
    '<circle cx="180" cy="160" r="118" fill="url(#signal-vinyl)" stroke="#d6b4ff" stroke-opacity=".52"/>' +
    '<g opacity=".32" stroke="#b48bce" stroke-width=".7"><circle cx="180" cy="160" r="105"/><circle cx="180" cy="160" r="101"/><circle cx="180" cy="160" r="96"/><circle cx="180" cy="160" r="90"/><circle cx="180" cy="160" r="83"/><circle cx="180" cy="160" r="78"/><circle cx="180" cy="160" r="71"/><circle cx="180" cy="160" r="66"/></g>' +
    '<circle class="signal-halftone" cx="180" cy="160" r="117" fill="url(#signal-dots)"/>' +
    '<path d="M92 101a106 106 0 0 1 159-17M250 232a103 103 0 0 1-137 6" stroke="#ffc49e" stroke-opacity=".52" stroke-linecap="round"/>' +
    '<g clip-path="url(#signal-disc-clip)"><rect class="signal-sweep" x="30" y="-75" width="85" height="435" transform="rotate(-32 180 160)" fill="url(#signal-shine)"/></g>' +
    '<circle cx="180" cy="160" r="38" fill="url(#signal-label)" stroke="#ffc49e" stroke-width=".7"/>' +
    '<path d="M153 153h12m-12 5h8m33 9h12m-7 5h7" stroke="#fbe1cb" stroke-opacity=".63"/>' +
    '<circle cx="180" cy="160" r="5" fill="#231626" stroke="#efd6ca"/></svg></div>';
  if (overview) return '<section class="signal-hero" aria-label="Sales and revenue">' + mark +
    '<div class="signal-content"><p class="signal-period">All time</p><h2>Sales &amp; revenue</h2>' +
    '<dl class="signal-sales"><div><dt>Paid orders</dt><dd>' + esc(paid) +
    '</dd><small>' + esc(countsText) + '</small></div>' +
    '<div><dt>Lemon Squeezy gross</dt><dd class="signal-euro">' + esc(amount) +
    '</dd><small>Before fees and taxes</small></div></dl>' +
    '<a class="signal-link" href="#sales">Open sales details <span aria-hidden="true">↗</span></a>' +
    '<p class="signal-coverage">Stripe amounts and net payouts aren’t available here yet.</p></div></section>';
  return '<section class="box money-summary" aria-label="Sales and revenue">' +
    '<div class="money-heading"><h2>Sales &amp; revenue</h2><small>All time</small></div>' +
    '<dl class="money-values"><div><dt>Paid orders</dt><dd>' + esc(paid) + '</dd><span>' + esc(countsText) +
    '</span></div><div><dt>Lemon Squeezy gross</dt><dd>' + esc(amount) +
    '</dd><span>Before fees and taxes</span></div></dl>' +
    '<p class="money-note">Stripe amounts and net payouts aren’t available here yet. The paid order count includes both providers.</p></section>';
}

function signalOverview(d, ov) {
  const local = ov.local, o = d.overview;
  $("#count").textContent = (local.status.pronto || 0) + " ready";
  const list = [
    [local.overdue, "Posts to reschedule", "#queue-desktop"],
    [local.to_review ?? local.new_edits, "Posts to review", "#queue"],
    [local.decisions_open, "Open decisions", "#decisions"],
    [local.unread, "Unread feedback", "#feedback"],
    [o.refused24, "License refusals in 24 h", "#security"],
  ].filter(([n]) => Number(n) > 0);
  const alerts = list.length ? '<section class="signal-attention" aria-label="Needs attention"><h2>Needs attention</h2>' +
    list.map(([n, label, link]) => '<a href="' + link + '"><b>' + N(n) + '</b> ' + label + '</a>').join("") + '</section>' : "";
  HERO_ROWS = o.days.map((row, i) => ({ day: row.day, visits: row.visits, downloads: row.downloads,
    sales: o.sales.days[i] || 0 }));
  HERO_SALES_READABLE = o.sales.paid != null;
  if (HERO === "sales" && !HERO_SALES_READABLE) HERO = "visits";
  $("#view").dataset.ok = "1";
  return salesSummary(o.sales, true) + alerts +
    '<section class="signal-trend box hero" aria-label="Daily trend">' + heroHtml() + '</section>';
}
