/** Compose the redesigned private dashboard from the original owner dashboard. */
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./dashboard-presentation.css", import.meta.url), "utf8");
const moneyView = readFileSync(new URL("./dashboard-money.js", import.meta.url), "utf8");

function replaceOne(html, before, after) {
  if (html.split(before).length !== 2) throw new Error(`Dashboard source changed near: ${before.slice(0, 100)}`);
  return html.replace(before, () => after);
}

function replaceRegion(html, start, end, next) {
  const a = html.indexOf(start), b = html.indexOf(end, a + start.length);
  if (a < 0 || b <= a) throw new Error("Missing dashboard region: " + start);
  return html.slice(0, a) + next + html.slice(b);
}

export function redesign(html) {
  html = replaceOne(html, "</style>", css + "\n</style>");
  html = replaceOne(html, "\n// --- Overview", "\n" + moneyView + "\n// --- Overview");
  html = replaceRegion(html, "let HERO_ROWS = []", "// provenienza delle visite", `
function heroHtml(rows, salesReadable) {
  const series = [
    { k: "visits", label: "Site visits", c: "var(--s1)" },
    { k: "downloads", label: "Downloads", c: "var(--cue)" },
  ];
  const week = rows.slice(-7);
  const totals = series.map(({k, label}) => '<span><b>' + N(sum(week.map((row) => row[k]))) +
    '</b> ' + label.toLowerCase() + '</span>');
  totals.push(salesReadable
    ? '<span><b>' + N(sum(week.map((row) => row.sales))) + '</b> paid orders</span>'
    : '<span>Paid orders unavailable</span>');
  const heading = '<div class="signal-chart-head"><div><h2>Visits, downloads &amp; sales</h2>' +
    '<p class="signal-chart-totals" aria-label="Last 7 days">' + totals.join("") +
    '</p></div><p>Last 7 days above · Chart: last 30 days</p></div>';
  const chart = areaChart(rows, series, {
    h: 205,
    aria: salesReadable ? "Daily visits, downloads and paid orders, last 30 days" : "Daily visits and downloads, last 30 days. Sales unavailable.",
    sales: salesReadable ? "sales" : null,
    tip: (row) => [dm(row.day), N(row.visits) + " site visits", N(row.downloads) + " downloads",
      salesReadable ? N(row.sales) + " paid orders" : "Paid orders unavailable"].join(String.fromCharCode(10)),
  });
  return heading + chart + '<p class="signal-chart-note">Downloads count website activity, not installations.' +
    (salesReadable ? ' Green markers show paid orders on that day.' : '') + '</p>';
}
async function overview(refresh = false) {
  return dashView("overview", "Overview", signalOverview, refresh);
}

`);
  const before = html.indexOf("    const p = s.byProvider || {};", html.indexOf('  sales: ["Sales", (d)'));
  const after = html.indexOf('      + (s.readable ? (()', before);
  if (before < 0 || after < 0) throw new Error("Dashboard Sales renderer changed");
  html = html.slice(0, before) + '    return salesSummary(s) + kpis([{ label: "Paid orders, last 7 days", value: s.week ?? "Unavailable" }, { label: "Free licenses", value: s.gifted ?? "Unavailable", sub: "orders at €0, 100% discount" }])\n' + html.slice(after);
  return replaceOne(html, '<h2>Orders <small>Stripe and Lemon Squeezy, test orders excluded</small></h2>',
    '<h2>Orders <small>Gross amounts when reported. Test orders excluded.</small></h2>');
}
