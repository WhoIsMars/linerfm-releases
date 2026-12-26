function openOverviewVisit(local, session, isReload) {
  const localKey = "linerfm.overview.latest.v1";
  const sessionKey = "linerfm.overview.visit.v1";
  const read = (store, key) => {
    try { return JSON.parse(store()?.getItem(key) ?? "null"); } catch { return null; }
  };
  const write = (store, key, value) => {
    try { store()?.setItem(key, JSON.stringify(value)); } catch { /* Storage can be disabled. */ }
  };
  const snapshot = (value) => value && typeof value.day === "string" && Number.isSafeInteger(value.at) ? value : null;
  const priorSession = isReload ? read(session, sessionKey) : null;
  const previous = snapshot(priorSession ? priorSession.previous : read(local, localKey));
  write(session, sessionKey, { previous });
  return { previous, save(current) {
    if (!snapshot(current) || !["visits", "downloads", "orders", "gross"].some((key) => overviewValue(current, key) != null)) return;
    if (current.at < (snapshot(read(local, localKey))?.at ?? 0)) return;
    const { day, at, visits, downloads, orders, gross } = current;
    write(local, localKey, { day, at, visits, downloads, orders, gross });
  } };
}

function overviewValue(reading, key) {
  const value = reading?.[key];
  if (Number.isSafeInteger(value)) return value;
  return value?.state === "complete" && Number.isSafeInteger(value.value) ? value.value : null;
}

function overviewChange(current, previous, key) {
  if (!previous || current.day !== previous.day || current.at < previous.at) return null;
  const before = overviewValue(previous, key), after = overviewValue(current, key);
  return before == null || after == null ? null : after - before;
}

const overviewVisitKey = ONLINE ? openOverviewVisit(() => localStorage, () => sessionStorage,
  performance.getEntriesByType("navigation")[0]?.type === "reload") : null;
const todayDate = (day, wide = false) => new Intl.DateTimeFormat("en-GB", {
  ...(wide ? { weekday: "long", year: "numeric" } : {}), day: "numeric", month: wide ? "long" : "short", timeZone: "UTC",
}).format(new Date(day + "T12:00:00Z"));
const todayTime = (at) => new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome",
}).format(at);
const todayMoney = (cents, currency = "EUR") => new Intl.NumberFormat("en-IE", {
  style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(cents / 100);

function todayMetric(data, earlier, key, name, detail = "") {
  const metric = data[key], value = typeof metric === "object" ? metric?.value : metric;
  const format = key === "gross" ? todayMoney : N;
  const change = overviewChange(data, overviewVisitKey.previous, key);
  const refreshed = earlier?.day === data.day && overviewValue(data, key) != null
    && overviewValue(earlier, key) !== overviewValue(data, key);
  const delta = change == null ? "" : `<span class="today-delta${change > 0 ? " gain" : ""}"
      title="Change since your last visit" aria-label="${change === 0 ? "No change" : (change > 0 ? "Up " : "Down ") + esc(format(Math.abs(change)))} since your last visit">(${change > 0 ? "+" : change < 0 ? "−" : ""}${esc(format(Math.abs(change)))})</span>`;
  const status = value == null ? "Unavailable" : metric?.state === "partial" ? "Partial data" : "";
  return `<div class="today-metric" data-metric="${key}" data-state="${status ? "incomplete" : value > 0 ? "recorded" : "zero"}">
    <h2>${name}</h2><div class="today-number" ${refreshed ? 'data-updated="true"' : ""}>
      <strong${value == null ? ' class="today-missing" aria-hidden="true"' : ""}>${value == null ? "—" : esc(format(value))}</strong>${delta}
    </div>${status ? `<p class="today-status">${status}</p>` : ""}${detail}
  </div>`;
}

function todayProviders(providers) {
  return `<dl class="today-providers">${[["stripe", "Stripe"], ["lemon", "Lemon Squeezy"]].map(([key, label]) => {
    const gross = providers[key]?.gross;
    const amount = gross == null ? "Unavailable" : gross.length
      ? gross.map(({ cents, currency }) => todayMoney(cents, currency)).join(" · ") : todayMoney(0);
    return `<div><dt>${label}</dt><dd>${esc(amount)}</dd></div>`;
  }).join("")}</dl>`;
}

function todayAttention(data) {
  const alerts = [];
  if (data.refusals > 0) alerts.push(["problem", `${N(data.refusals)} license activation ${data.refusals === 1 ? "refusal" : "refusals"} today`, "#security"]);
  if (data.refusals == null) alerts.push(["warning", "License activity is unavailable"]);
  if (data.visits == null) alerts.push(["warning", "Website activity is unavailable"]);
  for (const [provider, label] of [[data.providers.stripe, "Stripe"], [data.providers.lemon, "Lemon Squeezy"]]) {
    if (provider.orders == null) alerts.push(["warning", `${label} orders are unavailable`]);
    else if (provider.gross == null) alerts.push(["warning", `${label} gross could not be verified`]);
  }
  if (!alerts.length) return "";
  return `<section class="today-attention"><h2>Needs attention</h2><ul>${alerts.slice(0, 3).map(([tone, text, link]) =>
    `<li data-tone="${tone}"><span>${tone === "problem" ? "Problem" : "Attention"}</span>${link ? `<a href="${link}">${esc(text)}</a>` : esc(text)}</li>`).join("")}</ul></section>`;
}

function todayHead(day, message, salesAt = null) {
  return `<header class="today-head"><div><h1>Today</h1>
    <p><time datetime="${esc(day)}">${esc(todayDate(day, true))}</time> <span>·</span> Rome time</p></div>
    <div class="today-refresh"><p role="status">${esc(message)}${salesAt ? `<small>Sales checked ${esc(todayTime(salesAt))}</small>` : ""}</p>
      <button class="btn" type="button" id="today-refresh">${icon("refresh")}Refresh</button></div></header>`;
}

function todayRender(data, earlier, message) {
  const prior = overviewVisitKey.previous;
  const since = data.since && prior ? `<section class="today-since"><div><h2>Since your last visit</h2>
    <p>Website activity since ${esc(todayDate(prior.day))} at ${esc(todayTime(prior.at))}</p></div>
    <dl><div><dt>Site visits</dt><dd>${N(data.since.visits)}</dd></div>
      <div><dt>Downloads</dt><dd>${N(data.since.downloads)}</dd></div></dl></section>` : "";
  const comparison = prior?.day === data.day && data.at >= prior.at ?
    `Changes compare with your last visit at ${todayTime(prior.at)}.` : "Changes appear after a previous visit on the same Rome day.";
  const currencies = Object.values(data.providers).some((provider) => provider.gross?.some((amount) => amount.currency !== "EUR"));
  return `<div class="today-overview">${todayHead(data.day, message, data.salesAt)}
    <section class="today-kpis" aria-label="Today's totals">
      ${todayMetric(data, earlier, "visits", "Site visits")}
      ${todayMetric(data, earlier, "downloads", "Downloads")}
      ${todayMetric(data, earlier, "orders", "Paid orders")}
      ${todayMetric(data, earlier, "gross", "Gross revenue", todayProviders(data.providers))}
    </section>
    <p class="today-comparison">${esc(comparison)} History is saved in this browser.</p>
    <div class="wallet-slot"></div>
    ${since}${todayAttention(data)}${heroHtml(data.days)}
    <p class="today-footnote">Gross is the amount customers paid, including tax, before fees and partial refunds. Fully refunded orders are excluded.${currencies ? " Other currencies appear in the provider breakdown at their original amounts." : ""}</p>
    <div class="today-history"></div></div>`;
}

let todayLast = null;
let overviewHistory = null;

async function renderOverviewHistory(view, refresh) {
  function render() {
    const target = $(".today-history", view);
    if (!target) return;
    if (overviewHistory) target.innerHTML = salesSummary(overviewHistory.sales, overviewHistory);
    else target.innerHTML = '<p class="today-history-note">Historical metrics are unavailable.</p>';
  }
  if (overviewHistory) render();
  try {
    overviewHistory = await api("/api/overview-history" + (refresh ? "?refresh=1" : ""));
    render();
  } catch (error) {
    if (error.message !== LEFT_VIEW) render();
  }
}
const TODAY_POLL = 2 * 60 * 1000;

async function overview(refresh = false) {
  clearTimeout(DASH_RETRY);
  const view = $("#view"), previous = overviewVisitKey.previous;
  $("#count").textContent = "";
  const day = todayRome();
  if (!view.querySelector(".today-overview")) {
    view.innerHTML = `<div class="today-overview">${todayHead(day, "Reading data…")}</div>`;
  }
  const refreshButton = $("#today-refresh", view);
  const keepRefresh = document.activeElement === refreshButton;
  refreshButton.disabled = true;
  let nextPoll = TODAY_POLL;
  try {
    const query = new URLSearchParams();
    if (refresh) query.set("refresh", "1");
    if (previous) query.set("since", String(previous.at));
    const data = await api("/api/today?" + query);
    if (!onTab("overview")) return;
    const focusIndex = document.activeElement?.dataset.chartIndex;
    mountWallet(view, () => { view.innerHTML = todayRender(data, todayLast, "Updated " + todayTime(data.at)); });
    bindOverviewChart(view, focusIndex == null ? null : Number(focusIndex));
    todayLast = data;
    const untilMidnight = data.nextMidnight - data.at;
    if (untilMidnight > 0) nextPoll = Math.min(nextPoll, untilMidnight);
    overviewVisitKey.save(data);
  } catch (error) {
    if (error.message === LEFT_VIEW || !onTab("overview")) return;
    if (todayLast?.day === todayRome()) {
      mountWallet(view, () => { view.innerHTML = todayRender(todayLast, null, "Refresh failed · last reading " + todayTime(todayLast.at)); });
      bindOverviewChart(view);
    } else {
      mountWallet(view, () => { view.innerHTML = `<div class="today-overview">${todayHead(todayRome(), "Today's data is unavailable")}
        <div class="wallet-slot"></div><div class="today-history"></div></div>`; });
    }
  }
  renderWallet(refresh);
  renderOverviewHistory(view, refresh);
  if (keepRefresh) $("#today-refresh", view).focus({ preventScroll: true });
  $("#today-refresh", view).onclick = () => overview(true);
  DASH_RETRY = setTimeout(() => { if (!document.hidden && onTab("overview")) overview(); }, nextPoll);
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && onTab("overview") && !$("#today-refresh")?.disabled && (!todayLast || todayLast.day !== todayRome() || Date.now() - todayLast.at >= TODAY_POLL)) overview();
});
