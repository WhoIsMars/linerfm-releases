const SOCIAL_BRAND = { instagram: "#f08cc6", tiktok: "#59dedb", youtube: "#ff727c" };
function socialLines(points, platform, mode = "views", ceiling = null) {
  const watch = mode === "watch", amount = (n) => watch ? n.toFixed(1) + " s" : N(n);
  const values = points.filter(({views}) => views != null);
  if (!values.length) return '<p class="social-empty">No view readings for this period.</p>';
  const max = ceiling ?? intMax(Math.max(1, ...values.flatMap(({views,avg7}) => [views, avg7 || 0])), 3);
  const X = (i) => 58 + i * 319 / Math.max(1, points.length-1);
  const Y = (n) => 112 - (n/max)*99;
  function pathFor(key) {
    let open = false;
    return points.map((point,i) => {
      if (point[key] == null) {open=false; return "";}
      const text = (open ? "L" : "M") + X(i).toFixed(1) + " " + Y(point[key]).toFixed(1);
      open=true; return text;
    }).join(" ");
  }
  const axes = intTicks(max,3).map((value) => '<line x1="56" x2="382" y1="' + Y(value) + '" y2="' + Y(value) +
    '"/><text x="50" y="' + (Y(value)+3) + '" text-anchor="end">' + (watch ? value + ' s' : N(value)) + '</text>').join("");
  const dates = [0, Math.floor(points.length/2),points.length-1].map((i,n) =>
    '<text x="' + X(i) + '" y="134" text-anchor="' + ["start","middle","end"][n] + '">' + dm(points[i].day) + '</text>').join("");
  const dots = points.map((v,i)=> v.views == null ? "" : '<circle cx="' + X(i) + '" cy="' + Y(v.views) + '" r="2.4"><title>' +
    esc(dm(v.day) + ": " + amount(v.views) + (watch ? " · " + plural(v.sample, "video") : " views")) + '</title></circle>').join("");
  const stride = 319 / Math.max(1, points.length-1);
  const hits = points.map((point,i) => {
    const start = i === 0 ? 56 : X(i) - stride / 2;
    const end = i === points.length - 1 ? 382 : X(i) + stride / 2;
    const daily = point.views == null ? "No reading" : amount(point.views);
    const trend = point.avg7 == null ? "Not available" : amount(point.avg7);
    const formattedDay = new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"})
      .format(new Date(point.day + "T12:00:00Z"));
    return '<rect class="social-hit" x="' + start + '" width="' + (end-start) + '" y="10" height="106" data-day="' +
      esc(formattedDay) + '" data-daily="' + esc(daily) + '" data-trend="' + esc(trend) + '" data-sample="' + (point.sample || 0) +
      '" data-x="' + X(i) + '" data-y="' + (point.views == null ? "" : Y(point.views)) + '"/>';
  }).join("");
  return '<div class="social-chart" data-mode="' + mode + '"><svg class="social-lines" viewBox="0 0 392 143" tabindex="0" role="img" aria-label="' + esc(PNAME[platform]) +
    (watch ? ' average watch time in seconds by publication day, 30 days' : ' daily views and seven-day trend, 30 days') +
    '. Use left and right arrows to inspect each day."><g class="social-axis">' + axes + dates + '</g><path class="social-line-daily" d="' +
    pathFor("views") + '"/><path class="social-line-trend" d="' + pathFor("avg7") + '"/><g class="social-dots">' + dots +
    '</g><line class="social-guide" y1="10" y2="116" hidden/><circle class="social-active-dot" r="4" hidden/><g aria-hidden="true">' + hits +
    '</g></svg><p class="social-readout" aria-hidden="true">Hover or tap for the daily figures.</p><span class="social-sr" aria-live="polite"></span></div>';
}
function showSocialDay(hit, announce) {
  const box = hit.closest(".social-chart"), {day,daily,trend,sample,x,y} = hit.dataset;
  if (box._active === hit && !announce) return;
  box._active = hit;
  const guide = box.querySelector(".social-guide"), marker = box.querySelector(".social-active-dot");
  guide.removeAttribute("hidden"); guide.setAttribute("x1",x); guide.setAttribute("x2",x);
  if (y) { marker.removeAttribute("hidden"); marker.setAttribute("cx",x); marker.setAttribute("cy",y); }
  else marker.setAttribute("hidden","");
  const watch = box.dataset.mode === "watch";
  const text = day + " · " + (watch ? "Avg. watch: " : "Views: ") + daily +
    (watch && +sample > 0 ? " (" + plural(+sample,"post") + ")" : "") + " · 7-day trend: " + trend;
  box.querySelector(".social-readout").textContent = text;
  if (announce) box.querySelector(".social-sr").textContent = text;
}
document.addEventListener("pointermove", e => {
  const hit = e.target.closest(".social-hit");
  if (hit && e.pointerType !== "touch") showSocialDay(hit, false);
});
document.addEventListener("click", e => {
  const hit = e.target.closest(".social-hit");
  if (hit) showSocialDay(hit, true);
});
document.addEventListener("focusin", e => {
  const chart = e.target.closest(".social-lines");
  if (!chart) return;
  const hit = chart.closest(".social-chart")._active || [...chart.querySelectorAll(".social-hit")].findLast(x => x.dataset.y);
  if (hit) showSocialDay(hit, true);
});
document.addEventListener("keydown", e => {
  const chart = e.target.closest(".social-lines");
  if (!chart || !["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) return;
  const hits = [...chart.querySelectorAll(".social-hit")], idx = hits.indexOf(chart.closest(".social-chart")._active);
  const next = e.key === "Home" ? 0 : e.key === "End" ? hits.length - 1 : Math.max(0, Math.min(hits.length-1, idx + (e.key === "ArrowRight" ? 1 : -1)));
  if (hits[next]) {e.preventDefault(); showSocialDay(hits[next], true);}
});

function watchTimeCharts(platforms) {
  const scale = intMax(Math.max(3, ...platforms.flatMap((p) => (p.watchSeries ?? []).flatMap((v) => [v.seconds ?? 0, v.avg7 ?? 0]))), 3);
  const charts = platforms.map((p) => '<article class="social-plot" style="--brand:' + SOCIAL_BRAND[p.platform] + '"><h3>' +
    esc(PNAME[p.platform]) + '</h3>' + (p.watchSeconds == null ?
      '<p class="social-empty">' + (p.platform === "youtube" ? 'Watch time is not in the current YouTube feed.' : 'No measured watch time in this period.') + '</p>' :
      '<div class="social-views-total"><b>' + p.watchSeconds.toFixed(1) + ' s</b><span>across ' + plural(p.watchSample,"measured post") +
      '</span></div>' + socialLines(p.watchSeries.map(({day, seconds, avg7, sample}) => ({day, views: seconds, avg7, sample})), p.platform, "watch", scale)) + (p.watchWindow ? '<p class="social-caption">' + (p.watchWindow.source === "youtube-analytics" ? "YouTube Analytics" : "YouTube Studio export") + ' · viewing period ' + esc(dm(p.watchWindow.from)) + ' to ' + esc(dm(p.watchWindow.through)) + '</p>' : "") + '</article>').join("");
  return '<section class="box social-watch"><div class="social-top"><div><h2>Average watch time</h2>' +
    '<p>Seconds watched by publication day · last 30 days · same scale for each platform</p></div>' +
    '<div class="social-key"><span>Daily post average</span><span>7-day trend</span></div></div><div class="social-plots">' + charts +
    '</div><p class="social-caption">Each dot averages the measured posts published that day. These are their latest available measurements, not watch time collected on that day. No dot means no measurement.</p></section>';
}
function socialView(d) {
  const platforms = d.socialDetail?.platforms;
  if (!platforms) return '<p class="muted">Social insights are not available yet. Use Refresh to check again.</p>';
  const charts = platforms.map((p) => '<article class="social-plot" style="--brand:' + SOCIAL_BRAND[p.platform] + '"><h3>' +
    esc(PNAME[p.platform]) + '</h3><div class="social-views-total"><b>' + (p.views30 == null ? "Unavailable" : N(p.views30)) +
    '</b><span>views recorded in 30 days</span></div>' + socialLines(p.series,p.platform) +
    '<p class="social-caption">' + (p.plottedThrough ? 'Chart through ' + esc(dm(p.plottedThrough)) : 'No view series available') +
    (p.baselineAt && (!p.lastRead || p.baselineAt > p.lastRead) ? ' · Metricool reading ' + esc(tsNice(p.baselineAt)) : '') + '</p></article>').join("");
  const metrics = platforms.map((p) => '<tr style="--brand:' + SOCIAL_BRAND[p.platform] + '"><th scope="row"><i></i>' +
    esc(PNAME[p.platform]) + '</th><td><strong>' + N(p.websiteVisits) + '</strong></td><td>' +
    (p.watchSeconds == null ? '<span class="muted">Not available</span>' :
      '<strong>' + p.watchSeconds.toFixed(1) + ' s</strong><small>' + plural(p.watchSample,"video") + ' measured</small>') + '</td></tr>').join("");
  const engagement = platforms.map((p) => '<tr style="--brand:' + SOCIAL_BRAND[p.platform] + '"><th scope="row"><i></i>' +
    esc(PNAME[p.platform]) + '</th><td>' + (p.audience?.followers == null ? 'Not available' : '<strong>' + N(p.audience.followers) + '</strong><small>Read ' + esc(tsNice(p.audience.at)) + '</small>') +
    '</td><td>' + (p.likes == null ? 'Not available' : '<strong>' + N(p.likes) + '</strong><small>Posts measured on ' + esc(tsNice(p.lastRead)) + '</small>') + '</td></tr>').join("");
  const ig = platforms.find((p) => p.platform === "instagram");
  const gap = ig?.baselineAt && (!ig.lastRead || ig.baselineAt > ig.lastRead) ?
    '<p class="social-caption">Instagram: the direct feed is behind. Metricool supplies comparison readings from its first saved snapshot onward. It cannot fill earlier days.</p>' : '';
  return '<section class="social-dashboard"><section class="box social-trends"><div class="social-top"><div><h2>Views over time</h2>' +
    '<p>Last 30 days · each platform has its own vertical scale</p></div><div class="social-key"><span>Daily views</span><span>7-day trend (thick line)</span></div></div>' +
    '<div class="social-plots">' + charts + '</div><p class="social-caption">Missing days are left blank. Views are recorded when the platforms are read, so a gap can shift when a gain appears.</p>' + gap + '</section>' + watchTimeCharts(platforms) +
    '<section class="box social-insights"><h2>Watch time and website traffic</h2><p class="social-caption">Last 30 days</p><table><thead><tr><th scope="col">Platform</th>' +
    '<th scope="col">Visits to linerfm.xyz</th><th scope="col">Average watch time per measured post</th></tr></thead><tbody>' + metrics + '</tbody></table>' +
    '<p class="social-caption">Visits count website sessions attributed to each platform, including Italy. Watch time is the average of the reported per-video times for recent posts; each measured post counts once. For YouTube, the source and end date are shown above.</p></section>' +
    '<section class="box social-insights"><h2>Audience and engagement</h2><table><thead><tr><th scope="col">Platform</th><th scope="col">Followers</th><th scope="col">Recorded likes</th></tr></thead><tbody>' +
    engagement + '</tbody></table><p class="social-caption">Likes are cumulative on the posts present in each platform’s latest reading day, not likes gained that day.</p></section>' +
    '<section class="box social-attention"><h2>Needs attention</h2><p class="social-caption">Reply status is not synced. Open the inboxes to verify which comments still need an answer.</p>' +
    '<div class="social-key"><a href="https://business.facebook.com/latest/inbox" target="_blank" rel="noopener noreferrer">Instagram inbox</a> · ' +
    '<a href="https://www.tiktok.com/creator-center" target="_blank" rel="noopener noreferrer">TikTok Studio</a> · ' +
    '<a href="https://studio.youtube.com/" target="_blank" rel="noopener noreferrer">YouTube Studio</a></div></section></section>';
}
