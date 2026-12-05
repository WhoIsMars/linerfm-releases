const SOCIAL_BRAND = { instagram: "#f08cc6", tiktok: "#59dedb", youtube: "#ff727c" };
function socialLines(points, platform) {
  const values = points.filter(({views}) => views != null);
  if (!values.length) return '<p class="social-empty">No view readings for this period.</p>';
  const max = intMax(Math.max(1, ...values.flatMap(({views,avg7}) => [views, avg7 || 0])), 3);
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
    '"/><text x="50" y="' + (Y(value)+3) + '" text-anchor="end">' + N(value) + '</text>').join("");
  const dates = [0, Math.floor(points.length/2),points.length-1].map((i,n) =>
    '<text x="' + X(i) + '" y="134" text-anchor="' + ["start","middle","end"][n] + '">' + dm(points[i].day) + '</text>').join("");
  const dots = points.map((v,i)=> v.views == null ? "" : '<circle cx="' + X(i) + '" cy="' + Y(v.views) + '" r="2.4"><title>' +
    esc(dm(v.day) + ": " + N(v.views) + " views") + '</title></circle>').join("");
  return '<svg class="social-lines" viewBox="0 0 392 143" role="img" aria-label="' + esc(PNAME[platform]) +
    ' daily views and seven-day trend, 30 days"><g class="social-axis">' + axes + dates + '</g><path class="social-line-daily" d="' +
    pathFor("views") + '"/><path class="social-line-trend" d="' + pathFor("avg7") + '"/><g class="social-dots">' + dots + '</g></svg>';
}
function socialView(d) {
  const platforms = d.socialDetail?.platforms;
  if (!platforms) return '<p class="muted">Social insights are not available yet. Use Refresh to check again.</p>';
  const charts = platforms.map((p) => '<article class="social-plot" style="--brand:' + SOCIAL_BRAND[p.platform] + '"><h3>' +
    esc(PNAME[p.platform]) + '</h3><div class="social-views-total"><b>' + (p.views30 == null ? "Unavailable" : N(p.views30)) +
    '</b><span>views recorded in 30 days</span></div>' + socialLines(p.series,p.platform) +
    '<p class="social-caption">' + (p.lastRead ? 'Last view reading: ' + esc(tsNice(p.lastRead)) + ' Rome time' : 'No view reading available') + '</p></article>').join("");
  const metrics = platforms.map((p) => '<tr style="--brand:' + SOCIAL_BRAND[p.platform] + '"><th scope="row"><i></i>' +
    esc(PNAME[p.platform]) + '</th><td><strong>' + N(p.websiteVisits) + '</strong></td><td>' +
    (p.watchSeconds == null ? '<span class="muted">Not available</span>' :
      '<strong>' + p.watchSeconds.toFixed(1) + ' s</strong><small>' + plural(p.watchSample,"video") + ' measured</small>') + '</td></tr>').join("");
  return '<section class="social-dashboard"><section class="box social-trends"><div class="social-top"><div><h2>Views over time</h2>' +
    '<p>Last 30 days · each platform has its own vertical scale</p></div><div class="social-key"><span>Daily views</span><span>7-day trend</span></div></div>' +
    '<div class="social-plots">' + charts + '</div><p class="social-caption">Missing days are left blank. Views are recorded when the platforms are read, so a gap can shift when a gain appears.</p></section>' +
    '<section class="box social-insights"><h2>Watch time and website traffic</h2><p class="social-caption">Last 30 days</p><table><thead><tr><th scope="col">Platform</th>' +
    '<th scope="col">Visits to linerfm.xyz</th><th scope="col">Typical watch time</th></tr></thead><tbody>' + metrics + '</tbody></table>' +
    '<p class="social-caption">Visits count website sessions attributed to each platform, including Italy. Watch time is the median of per-video averages for recent posts with measured data. The current YouTube feed doesn’t include watch time.</p></section></section>';
}
