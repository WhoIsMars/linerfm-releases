/** Shared UI source comes from the owner's Mac; apply the tracked online design at build time.
 * This keeps the existing social workflow and the private dashboard auth untouched. */
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./dashboard-presentation.css", import.meta.url), "utf8");
const moneyView = readFileSync(new URL("./dashboard-money.js", import.meta.url), "utf8");

function replaceOne(html, before, after) {
  if (html.split(before).length !== 2) throw new Error(`Dashboard source changed near: ${before.slice(0, 100)}`);
  return html.replace(before, () => after);
}

export function redesign(html) {
  html = replaceOne(html, "</style>", css + "\n</style>");
  html = replaceOne(html, "\n// --- Overview", "\n" + moneyView + "\n// --- Overview");
  html = replaceOne(html, '      <div class="kpis6">${tiles}</div>',
    '      ${salesSummary(s, true)}\n      <div class="kpis6">${tiles}</div>');
  const tileStart = html.indexOf('      kpi({ k: "sales", label: "Sales",');
  const tileEnd = html.indexOf('      kpi({ k: "visits7"', tileStart);
  if (tileStart < 0 || tileEnd < 0) throw new Error("Dashboard Overview metrics changed");
  html = html.slice(0, tileStart) + html.slice(tileEnd);
  const before = html.indexOf("    const p = s.byProvider || {};", html.indexOf('  sales: ["Sales", (d)'));
  const after = html.indexOf('      + (s.readable ? (()', before);
  if (before < 0 || after < 0) throw new Error("Dashboard Sales renderer changed");
  html = html.slice(0, before) + '    return salesSummary(s) + kpis([{ label: "Sales, 7 days", value: s.week ?? "Not available" }, { label: "Gifted licenses", value: s.gifted ?? "Not available", sub: "orders at €0, 100% discount" }])\n' + html.slice(after);
  html = replaceOne(html, '<h2>Orders <small>Stripe and Lemon Squeezy, test orders excluded</small></h2>',
    '<h2>Orders <small>Amounts are gross when reported. Test orders excluded.</small></h2>');
  return html.replaceAll('label: "sales so far", c: "var(--ok)"', 'label: "sales so far", c: "var(--cue)"');
}
