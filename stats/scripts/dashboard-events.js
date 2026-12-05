// The event stream is a capped list, not the source of the seven-day totals.
const EVENT_GROUPS = [
  ["all", "All events"], ["orders", "Orders"], ["site", "Site"], ["app", "App"], ["issues", "Problems"],
];
function eventGroup(e) {
  if (e.type === "order") return e.state === "rimborsato" ? "issues" : "orders";
  if (e.type !== "access") return "site";
  if (e.outcome === "refused" || e.tone === "bad" || e.kind === "refund" || e.kind === "disabled") return "issues";
  return e.kind === "sale" ? "orders" : "app";
}
function eventCard(e) {
  const group = eventGroup(e);
  let title = "", detail = "", badge = "", positive = false;
  if (e.type === "access") {
    ({title, detail} = evText(e)); badge = group === "issues" ? "Problem" : group === "orders" ? "Sale" : "App";
    positive = group === "orders" || e.kind === "activate" && e.outcome === "ok";
  } else if (e.type === "order") {
    positive = e.state === "pagato";
    badge = positive ? "Paid" : e.state === "rimborsato" ? "Refund" : e.state === "regalato" ? "Gifted" : "Order";
    title = positive ? "Paid order" : e.state === "rimborsato" ? "Order refunded" : e.state === "regalato" ? "Gifted license" : "Order update";
    detail = e.provider || "Lemon Squeezy";
    if (e.cents > 0 && e.currency) detail += " · " + eur(e.cents, e.currency) + " gross";
  } else {
    badge = e.type === "visit" ? "Visit" : "Download";
    title = e.type === "visit" ? "Site visit" : e.type === "visit+download" ? "Visit → download" : "Website download";
    detail = [e.from, e.country ? country(e.country) : "", e.arches ? arches(e.arches) : ""].filter(Boolean).join(" · ");
  }
  return '<li class="event-row" data-group="' + group + '" data-positive="' + positive + '"><span class="event-badge">' +
    esc(badge) + '</span><div><b>' + esc(title) + '</b>' + (detail ? '<small>' + esc(detail) + '</small>' : '') +
    '</div><time datetime="' + new Date(e.ts).toISOString() + '">' +
    esc(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Rome",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(e.ts)) + '</time></li>';
}
function businessMetrics(title, stats) {
  return '<section class="event-summary" aria-label="' + esc(title) + '"><p>' + esc(title) + '</p><dl>' +
    stats.map(([label, count, scope = "", tone = "neutral"]) => '<div data-tone="' + esc(tone) + '"><dt>' + esc(label) +
      '</dt><dd class="' + (count == null ? "missing" : "") + '">' + (count == null ? "Unavailable" : typeof count === "number" ? N(count) : esc(count)) +
      '</dd>' + (scope ? '<small>' + esc(scope) + '</small>' : '') + '</div>').join("") + '</dl></section>';
}
function eventsView(d) {
  const e = d.events;
  const stats = [["Paid orders",e.sales7,"Last 7 days","positive"],["Site visits",e.visits7,"Last 7 days","site"],
    ["Website downloaders",e.people7,"Last 7 days","site"],["New computers",e.trials7,"Last 7 days","app"],
    ["License refusals",d.overview?.refused24,"Last 24 hours",d.overview?.refused24 > 0 ? "issue" : "neutral"]];
  const rows = e.list.filter((r) => Number.isFinite(r.ts));
  const dayFormat = new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Rome",weekday:"short",day:"numeric",month:"short",year:"numeric"});
  const days = new Map();
  for (const row of rows) {
    const day = dayFormat.format(row.ts);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(eventCard(row));
  }
  return businessMetrics("Events at a glance", stats) + '<section class="box event-log" aria-label="Event timeline"><div class="event-head"><div><h2>Recent events</h2>' +
    '<p class="muted">Latest ' + N(rows.length) + ' records in the last 30 days · Rome time</p></div>' +
    '<div class="seg" role="group" aria-label="Event type">' + EVENT_GROUPS.map(([id,label]) => '<button type="button" data-event-filter="' +
    id + '" aria-pressed="' + (id === "all") + '">' + label + '</button>').join("") + '</div></div>' +
    '<p class="muted" data-event-empty ' + (rows.length ? 'hidden' : '') + '>No matching events in this timeline.</p>' +
    [...days].map(([day, list]) => '<section class="event-day"><h3>' + esc(day) + '</h3><ul>' + list.join("") + '</ul></section>').join("") +
    '</section><p class="foot">First app opens are not trials or sales. Site activity is grouped by browser session. Paid orders include Stripe and Lemon Squeezy.</p>';
}
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-event-filter]");
  const log = button?.closest(".event-log");
  if (!log) return;
  const filter = button.dataset.eventFilter;
  for (const btn of log.querySelectorAll("[data-event-filter]")) btn.setAttribute("aria-pressed", String(btn === button));
  let shown = 0;
  for (const day of log.querySelectorAll(".event-day")) {
    let count = 0;
    for (const row of day.querySelectorAll(".event-row")) {
      row.hidden = filter !== "all" && row.dataset.group !== filter;
      if (!row.hidden) count++;
    }
    day.hidden = !count;
    shown += count;
  }
  log.querySelector("[data-event-empty]").hidden = shown > 0;
});
function socialTraffic(sd) {
  const f = sd.funnel[SOCIAL_P], period = SOCIAL_P === "week" ? "Last 7 days" : "Today";
  const stats = [
    ["Social views", f.views, period + " · Instagram, TikTok, YouTube", "site"],
    ["Website visits", f.visits, period + " · all recorded sources", "site"],
    ["Website downloads", f.downloads, period + " · visitors who downloaded", "site"],
    ["App opens", f.opens, period + " · computers", "app"],
    ["Buy clicks in the app", f.buy, period + " · computers"],
    ["Paid orders", f.sales, period + " · Stripe + Lemon Squeezy", "positive"],
  ];
  const bySource = f.bySource.map(([name, count]) => ({ name, n: count }));
  return '<section class="social-priority" data-sq="funnel"><div class="pagehead"><h2>Traffic and sales</h2><div class="seg" role="group" aria-label="Period">' +
    [["today","Today"],["week","7 days"]].map(([key,label]) => '<button type="button" data-socialp="' + key +
      '" aria-pressed="' + (key === SOCIAL_P) + '">' + label + '</button>').join("") + '</div></div>' +
    businessMetrics("Key numbers", stats) + '<section class="box"><h2>Where website visits came from</h2>' +
    hbars(bySource, "var(--s1)", "No source data for this period.") +
    '<p class="foot">Website and app numbers exclude Italy in this view. These are counts from different sources, not a single customer journey. Sales are not attributed to individual posts.</p></section></section>';
}
