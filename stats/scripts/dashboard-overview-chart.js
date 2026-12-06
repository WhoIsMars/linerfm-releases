function heroHtml(rows) {
  const series = [
    { k: "visits", label: "Site visits", c: "var(--s1)" },
    { k: "downloads", label: "Downloads", c: "var(--s2)" },
  ];
  const week = rows.slice(-7);
  const recent = (key) => week.every((row) => row[key] != null) ? sum(week.map((row) => row[key])) : null;
  const totals = series.map(({ k, label }) => {
    const value = recent(k);
    return '<span class="' + (value > 0 ? 'signal-total-' + k : '') + '"><b>' +
      (value == null ? "Unavailable" : N(value)) + '</b> ' + label.toLowerCase() + '</span>';
  });
  const salesAvailable = rows.some((row) => row.orders.value != null);
  const salesPartial = salesAvailable && rows.some((row) => row.orders.state !== "complete");
  const orderCount = sum(week.map((row) => row.orders.value ?? 0));
  totals.push(salesAvailable
    ? '<span class="' + (salesPartial ? 'signal-total-sales partial' : orderCount > 0 ? 'signal-total-sales' : '') +
      '"><b>' + N(orderCount) + '</b> paid orders' + (salesPartial ? ' · partial data' : '') + '</span>'
    : '<span>Paid orders unavailable</span>');
  const heading = '<div class="signal-chart-head"><div><h2>Visits, downloads &amp; sales</h2>' +
    '<p class="signal-chart-totals" aria-label="Last 7 days">' + totals.join("") +
    '</p></div><p>Last 7 days above · Chart: last 30 days</p></div>';
  const chart = areaChart(rows.map((row) => ({ ...row, sales: row.orders.value })), series, {
    h: 205,
    omitUnavailable: true,
    aria: "Daily visits, downloads and paid orders, last 30 days",
    sales: salesAvailable ? "sales" : null,
    tip: (row) => [
      dm(row.day),
      row.visits == null ? "Site visits unavailable" : N(row.visits) + " site visits",
      row.downloads == null ? "Downloads unavailable" : N(row.downloads) + " downloads",
      row.orders.value == null ? "Paid orders unavailable" :
        N(row.orders.value) + " paid orders" + (row.orders.state === "partial" ? " (partial)" : ""),
    ].join("\n"),
  });
  return '<section class="signal-trend box hero" aria-label="Visits, downloads and sales">' + heading + chart +
    '<p class="signal-chart-note">Downloads count website activity. Order markers show counts independently of the traffic scale.' +
    (salesPartial ? ' Amber markers indicate partial order counts.' : '') + '</p></section>';
}

function bindOverviewChart(root, focusIndex) {
  const frame = $(".signal-trend .chartbox", root);
  if (!frame) return;
  const svg = $("svg.chart", frame);
  const hits = [...svg.querySelectorAll("rect.hit")];
  svg.setAttribute("role", "group");
  const show = (point) => {
    TIP.textContent = point.dataset.tip;
    TIP.classList.add("on");
    const bounds = point.getBoundingClientRect();
    TIP.style.left = Math.max(8, Math.min(innerWidth - TIP.offsetWidth - 8, bounds.left + bounds.width / 2)) + "px";
    TIP.style.top = Math.max(8, bounds.bottom - TIP.offsetHeight - 8) + "px";
  };
  hits.forEach((point, index) => {
    point.dataset.chartIndex = index;
    point.setAttribute("aria-label", point.dataset.tip);
    point.setAttribute("tabindex", index === (focusIndex ?? hits.length - 1) ? "0" : "-1");
    point.onfocus = () => show(point);
    point.onclick = () => show(point);
    point.onkeydown = (event) => {
      if (event.key === "Escape") { TIP.classList.remove("on"); return; }
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const next = hits[index + step];
      if (!step || !next) return;
      event.preventDefault();
      point.setAttribute("tabindex", "-1");
      next.setAttribute("tabindex", "0");
      next.focus();
    };
  });
  frame.querySelectorAll("[data-sale]").forEach((marker) => { marker.onclick = () => show(marker); });
  frame.onfocusout = (event) => { if (!frame.contains(event.relatedTarget)) TIP.classList.remove("on"); };
  if (focusIndex != null) hits[focusIndex]?.focus({ preventScroll: true });
}
