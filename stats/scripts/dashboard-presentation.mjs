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
let HERO_ROWS = [], HERO = "visits", HERO_SALES_READABLE = false;
const HEROES = [
  ["visits", "Site visits", "var(--s1)"],
  ["downloads", "Downloads", "var(--s2)"],
  ["sales", "Paid orders", "var(--cue)"],
];
function heroHtml() {
  const available = HEROES.filter(([key]) => key !== "sales" || HERO_SALES_READABLE);
  const [key, title, tint] = available.find(([key]) => key === HERO) || available[0];
  const series = [{ k: key, label: title, c: tint }];
  const values = HERO_ROWS.map((row) => row[key]);
  const count = sum(values.slice(-7));
  const buttons = available.map(([id, label]) => '<button type="button" data-hero="' + id + '" aria-pressed="' +
    (key === id) + '">' + label + '</button>').join("");
  const heading = '<div class="signal-chart-head"><div><h2>Daily trend</h2>' +
    '<p><b>' + N(count) + '</b> ' + title.toLowerCase() + ' in the last 7 days</p></div>' +
    '<div class="seg" role="group" aria-label="Choose a trend">' + buttons + '</div></div>';
  const chart = values.some((n) => n > 0)
    ? areaChart(HERO_ROWS, series, { h: 205, aria: title + " by day, last 30 days",
        tip: (row) => dm(row.day) + ": " + N(row[key]) + " " + title.toLowerCase() })
    : '<div class="signal-empty">No ' + title.toLowerCase() + ' recorded in the last 30 days.</div>';
  return heading + chart + '<p class="signal-chart-note">Chart: last 30 days. Downloads count website download activity, not installations.</p>';
}
document.addEventListener("click", (event) => {
  const button = event.target.closest && event.target.closest("[data-hero]");
  const panel = button?.closest(".signal-trend");
  if (!panel) return;
  const target = button.dataset.hero;
  if (!HEROES.some(([id]) => id === target)) return;
  HERO = target;
  panel.innerHTML = heroHtml();
  panel.querySelector('[data-hero="' + target + '"]')?.focus();
});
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
