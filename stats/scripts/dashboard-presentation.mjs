/** Compose the redesigned private dashboard from the original owner dashboard. */
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./dashboard-presentation.css", import.meta.url), "utf8");
const overviewChart = readFileSync(new URL("./dashboard-overview-chart.js", import.meta.url), "utf8");
const todayView = readFileSync(new URL("./dashboard-today.js", import.meta.url), "utf8");
const todayCss = readFileSync(new URL("./dashboard-today.css", import.meta.url), "utf8");
const moneyView = readFileSync(new URL("./dashboard-money.js", import.meta.url), "utf8");

const eventsView = readFileSync(new URL("./dashboard-events.js", import.meta.url), "utf8");
const socialPage = readFileSync(new URL("./dashboard-social.js", import.meta.url), "utf8");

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
  html = replaceOne(html, "</style>", css + "\n" + todayCss + "\n</style>");
  html = replaceOne(html, "\n// --- Overview", "\n" + moneyView + "\n// --- Overview");
  html = replaceRegion(html, "let HERO_ROWS = []", "// provenienza delle visite", overviewChart + "\n" + todayView + "\n\n");
  html = replaceOne(html, 'function areaChart(rows, series, { h = 260, tip, aria, sales = null, onLine = null })',
    'function areaChart(rows, series, { h = 260, tip, aria, sales = null, onLine = null, omitUnavailable = false })');
  html = replaceOne(html, '<polygon points="0,${h} ${pts(s0.k)} ${W},${h}" fill="url(#${gid})"/>',
    '${(!omitUnavailable || rows.some((r) => r[s0.k] != null)) ? `<polygon points="0,${h} ${pts(s0.k)} ${W},${h}" fill="url(#${gid})"/>` : ""}');
  html = replaceOne(html, 'series.map((s) => `<polyline class="ln" points="${pts(s.k)}" stroke="${s.c}"/>`)',
    'series.filter((s) => !omitUnavailable || rows.some((r) => r[s.k] != null)).map((s) => `<polyline class="ln" points="${pts(s.k)}" stroke="${s.c}"/>`)');
  html = replaceOne(html, 'data-sale data-tip="${esc(tip(r))}"',
    'data-sale data-coverage="${r.orders?.state || ""}" data-tip="${esc(tip(r))}"');
  html = replaceOne(html, 'const onTab = (tab) => (decodeURIComponent(location.hash.slice(1)) || (narrow() ? "queue" : "overview")).startsWith(tab);',
    'const selectedTab = () => { const hash = decodeURIComponent(location.hash.slice(1)); return TABS.find((tab) => hash.startsWith(tab)) || "overview"; };\nconst onTab = (tab) => selectedTab() === tab;');
  html = replaceOne(html, '  const pick = TABS.find((t) => h.startsWith(t));\n  const tab = pick || (narrow() ? "queue" : "overview");',
    '  const tab = selectedTab();');
  html = replaceOne(html, '  await loadFeedback();\n  document.body.classList.remove("reel-mode");',
    '  if (tab !== "overview") await loadFeedback();\n  document.body.classList.remove("reel-mode");');
  html = replaceOne(html, '  if (tab === "overview") return overview();',
    '  if (tab === "overview") { api("/api/overview?lite=1").then((o) => badges(o.local)).catch(() => {}); return overview(); }');
  html = replaceOne(html, 'if (tab === "queue" && narrow() && !/^queue-(desktop|skipped|grid)/.test(h)) return reels();',
    'if (tab === "queue" && (h === "" || h === "queue" || h === "queue-reels")) return reels();');
  html = replaceOne(html, '<div class="narrowcol"><div class="pagehead"><h1 class="page">Decisions to make</h1><span class="muted">Your choice goes to feedback.jsonl for the marketing session. Nothing is done until it reads it.</span></div>',
    '<div class="decision-room"><div class="pagehead"><h1 class="page">Decisions</h1><span class="muted">Pending choices first. A saved choice does not publish or schedule anything.</span></div>');
  html = replaceOne(html, '<div class="section">Decided (${done.length})</div>${decisionsHtml(done)}',
    '<details class="showall"><summary>Past decisions (${done.length})</summary>${decisionsHtml(done)}</details>');
  html = replaceOne(html, 'if (!dir) { v.innerHTML = head + `<p class="muted">Only videos with two or more versions are listed.</p>`; return bindHead(); }',
    'if (!dir) { v.innerHTML = head + (dirs.length ? `<section class="box"><h2>Waiting for comparison</h2><div class="compare-pending">${dirs.map((d) => `<a href="#compare=${encodeURIComponent(d)}">${esc(editName(d).title)}${editName(d).date ? " · " + esc(editName(d).date) : ""}</a>`).join("")}</div></section>` : `<p class="muted">No groups with at least two available previews.</p>`); return bindHead(); }');
  html = replaceOne(html, '<span class="src"><label><input type="checkbox" id="sk"',
    '<span class="src"><a class="btn" href="#queue-reels">Reel view</a><label><input type="checkbox" id="sk"');
  html = replaceOne(html, '  const judgeTxt = (j)',
    '  if (!feed.length) { document.body.classList.remove("reel-mode"); v.innerHTML = `<div class="pagehead"><h1 class="page">Review</h1></div><p>Nothing to review.</p><a class="btn" href="#queue-desktop">Go to list view</a>`; return; }\n  const judgeTxt = (j)');
  // Feedback stays in the internal workflow; remove the log and unread counter from the main dashboard.
  html = replaceRegion(html, '    <button role="tab" data-tab="feedback">', '  </nav>', '');
  html = replaceOne(html, 'fb.hidden = !L.unread; fb.textContent = L.unread;', 'if (fb) { fb.hidden = !L.unread; fb.textContent = L.unread; }');
  html = html.replaceAll("reviewForm(it.id, it.video)", "reviewForm(it.id, it.video || it.slides?.[0])");
  html = replaceOne(html, 'async function reels() {', 'async function reels(resume = 0) {');
  html = replaceOne(html, '  secs.forEach((s) => REEL_OBS.observe(s));',
    '  secs.forEach((s) => REEL_OBS.observe(s));\n  if (resume && secs.length) secs[Math.min(resume, secs.length - 1)].scrollIntoView({block: "start"});');
  html = replaceOne(html, 'data-n="${n}" data-file="${esc(src)}"',
    'data-n="${n}" data-file="${esc(src || (x.kind === "item" ? x.it.slides?.[0] || "" : ""))}"');
  html = replaceOne(html, 'await review(x, sec, { vote: +k.dataset.v }); b.classList.add("on"); close(); toast(`Voted ${k.dataset.v}/5`);',
    'k.disabled = true; await review(x, sec, { vote: +k.dataset.v }); close(); toast(`Voted ${k.dataset.v}/5`); await reloadReviewQueue(n);');
  html = replaceOne(html, 'b.classList.add("on"); close(); toast("Note saved for Claude");',
    'close(); toast("Note saved for Claude");');
  html = replaceOne(html, 'await loadFeedback(); const box = form.closest("[data-fbbox]"); if (box) box.querySelector(".fbs").innerHTML = fbList(box._match);',
    'await loadFeedback(); const box = form.closest("[data-fbbox]"); if (box) box.querySelector(".fbs").innerHTML = fbList(box._match); await reloadReviewQueue(+form.dataset.reelIndex || 0);');
  html = replaceOne(html, '          bindReviews(sheet);', '          form.dataset.reelIndex = n; bindReviews(sheet);');
  html = replaceOne(html, 'async function loadFeedback() {', `async function reloadReviewQueue(index = 0) {
  const h = location.hash.slice(1);
  if (!h.startsWith("queue") && !(h === "" && narrow())) return;
  if (/^queue-(desktop|grid|skipped)/.test(h)) {
    const y = window.scrollY; await queue(); window.scrollTo(0, y);
  } else await reels(index);
  api("/api/overview?lite=1").then((o) => badges(o.local)).catch(() => {});
}
async function loadFeedback() {`);
  html = replaceOne(html, 'const nTodo = pairs.length + todo.length + fresh.length;',
    'const nTodo = pairs.reduce((n, h) => n + h.hooks.filter(([, fs]) => !h.g.reviewed?.[fs[fs.length - 1]]).length, 0) + todo.length + fresh.length;');
  html = replaceOne(html, 'const TONE = { ok: "var(--ok)", bad: "var(--onair)", warn: "var(--cue)", "": "var(--s1)" };',
    'const TONE = { ok: "var(--ok)", bad: "var(--onair)", warn: "var(--signal-warning)", "": "var(--s1)" };');
  html = replaceOne(html, '  const seg = `<div class="filters"><div class="seg" role="group" aria-label="Filter">${[["all", "All"], ["license", "Licensed"], ["notbought", "Not bought"]]',
    '  const geo = new Map(); for (const row of rows) { const name = row.country ? country(row.country) : "Unknown country"; geo.set(name, (geo.get(name) || 0) + 1); }\n  const ranked = [...geo.entries()].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]));\n  const seg = `<div class="filters"><div class="seg" role="group" aria-label="Filter">${[["all", "All"], ["license", "Licensed"], ["notbought", "Not bought"]]');
  html = replaceOne(html, '    + `<section class="box"><h2>Every computer',
    '    + `<section class="box"><h2>Computers by country <small>Top 8 for this filter, not unique people</small></h2>${hbars(ranked.slice(0, 8).map(([name,n]) => ({name,n})))}</section>`\n    + `<section class="box"><h2>Every computer');
  html = replaceOne(html, 'const hk = (g, sk) => "queue" + (g ? "-grid" : "") + (sk ? "-skipped" : "");',
    'const hk = (g, sk) => (g ? "queue-grid" : "queue-desktop") + (sk ? "-skipped" : "");');
  html = replaceOne(html, '<video playsinline muted loop preload="none" data-src="${f(src)}"></video>',
    '<video class="ready-media" playsinline muted loop preload="none" data-src="${f(src)}" ${x.kind === "item" && x.it.cover ? `poster="${f(x.it.cover)}"` : ""}></video>');
  html = replaceOne(html, 'if (e.name === "NotAllowedError") hint(vid, "Tap to play");',
    'if (e.name === "NotAllowedError") hint(vid, "Click or tap to play"); else if (e.name !== "AbortError") hint(vid, "Video unavailable. Scroll to the next reel or open List view.");');
  html = replaceOne(html, '(x.kind === "item" ? x.it.variants.length : x.g.variants.length) > 1',
    '(x.kind === "item" ? x.it.variants?.length || 0 : x.g.variants.length) > 1');
  html = replaceOne(html, '  document.body.classList.remove("reel-mode");\n  if (tab !== "overview"',
    '  document.body.classList.remove("reel-mode"); REEL_OBS?.disconnect();\n  if (tab !== "overview"');
  html = replaceOne(html, 'function rundown(m, days, hm) {',
    'function calendarStatus(it) { return `<small class="cal-label">${esc(it.overdue ? "Overdue" : LABEL[it.status] || it.status)}</small>`; }\nfunction rundown(m, days, hm) {');
  html = replaceOne(html, '<span>${esc(i.title)}</span><small>${esc(LABEL[i.status] || i.status)}</small></button>',
    '<span>${esc(i.title)}</span>${calendarStatus(i)}</button>');
  html = replaceOne(html, '<span>${esc(i.time)} ${esc(i.title)}</span></button>',
    '<span>${esc(i.time)} ${esc(i.title)}</span>${calendarStatus(i)}</button>');
  html = replaceOne(html, 'two or more versions of the same video, side by side',
    '${ONLINE ? "Only versions with synced previews are shown online. Other versions may still be on the Mac." : "Two or more versions of the same video, side by side."}');
  html = replaceOne(html, 'No two versions of the same video here: nothing to compare.',
    'No pair of playable previews is available for this video. <a href="#compare">Back to available comparisons</a>.');
  html = replaceOne(html, "const SECTIONS = {", eventsView + "\nconst SECTIONS = {");
  html = replaceRegion(html, '  events: ["Events", (d)', '  users: ["Users",', '  events: ["Events", eventsView],\n');
  html = replaceRegion(html, '  return kpis([{ label: "Computers in total"', '    + `<section class="box"><h2>Computers by country', `  return businessMetrics("Computers at a glance", [
    ["Active computers", u.active7, "Last 7 days", "app"], ["Licensed computers", u.license, "All recorded computers", "positive"],
    ["Without a paid license", nb, "All recorded computers"], ["Computers recorded", u.total, "All time"],
  ])\n`);
  html = replaceRegion(html, '    return kpis([{ label: "Computers active today"', '      + `<section class="box"><h2>Active computers per day', `    return businessMetrics("App activity at a glance", [
      ["Active computers", a.today, "Last 24 hours", "app"], ["Active computers", a.week, "Last 7 days", "app"],
      ["New computers", a.newTrials7, "Last 7 days"], ["App events", a.events30, "Last 30 days"],
    ])\n`);
  html = replaceRegion(html, '    return kpis([{ label: "Downloaded from the site"', '      + `<section class="box"><h2>Downloads per release', `    return businessMetrics("Downloads at a glance", [
      ["Website downloaders", w.downloaders, "Last 30 days · grouped by browser session", "site"], ["Mac installer downloads", rel ? w.dmg : null, "GitHub · all releases"],
      ["Windows installer downloads", rel ? w.win : null, "GitHub · all releases, updates included"], ["Mac app updates", rel ? w.updates : null, "GitHub · already installed"],
    ])\n`);
  html = replaceRegion(html, 'function socialGoal(sd) {', 'async function section(tab) {', socialPage + "\n");
  html = replaceRegion(html, '  // filtri di Users e Social:', '  await dashView(tab, title, render);', `  v.onclick = (e) => {
    const b = e.target.closest("[data-users]"); if (!b || !v._d) return;
    v.innerHTML = v.firstElementChild.outerHTML + usersView(v._d, b.dataset.users);
    $("#refresh").onclick = () => dashView(tab, title, render, true); capRows(v); moreHints(v);
  };
`);
  html = replaceOne(html, '  sales: ["Sales", (d) => { const s = d.sales;', '  sales: ["Sales", (d, ov) => { const s = d.sales;');
  const before = html.indexOf("    const p = s.byProvider || {};", html.indexOf('  sales: ["Sales", (d, ov)'));
  const after = html.indexOf('      + (s.readable ? (()', before);
  if (before < 0 || after < 0) throw new Error("Dashboard Sales renderer changed");
  html = html.slice(0, before) + '    return salesSummary(s)\n' + html.slice(after);
  const saleAnchor = html.indexOf('  sales: ["Sales",');
  if (saleAnchor < 0) throw new Error("Missing Sales view");
  html = html.slice(0, saleAnchor) + replaceOne(html.slice(saleAnchor), '</section>`; })() : "") + `', '</section>`; })() : "") + stripePayoutSchedule(s) + lemonPayoutSnapshot(ov?.numbers?.lemonPayout, s.money?.lemonGross) + `');
  return replaceOne(html, '<h2>Orders <small>Stripe and Lemon Squeezy, test orders excluded</small></h2>',
    '<h2>Orders <small>Gross amounts when reported. Test orders excluded.</small></h2>');
}
