// Separate current first-open signals from actual provider outcomes; no IDs in this data.
function checkoutFunnelCard(x) {
  const D = x?.devices, O = x?.outcomes;
  const cell = (label, val, sub="") => '<div class="st"><span>'+esc(label)+'</span><b>'+N(val)+'</b><small>'+esc(sub)+'</small></div>';
  const strip = (cells) => '<div class="strip">'+cells.join("")+'</div>';
  const stage = D ? strip([cell("New computers",D.opened),cell("Pressed Buy",D.buy),
    cell("Choice page served",D.choice),cell("Provider request recorded",D.requested),cell("Provider link created",D.created),cell("License activated",D.activated,"Not necessarily from this purchase")]) :
    '<p class="muted">First-open stage tracking unavailable.</p>';
  const cols=["attempts","created","paid","requestErrors","expired","paymentFailed","unresolved","unknown"];
  const labels=["Requests","Links created","Paid checkouts","Creation errors","Confirmed expired","Async payment failed","No final result","Unknown creation"];
  function totals(rows) {
    return Object.fromEntries(cols.map(k=>[k,rows.reduce((n,r)=>n+Number(r[k]||0),0)]));
  }
  function period(key,title) {
    const rows=O.groups.filter(r=>r.period===key), t=totals(rows);
    if (!rows.length) return '<h3>'+esc(title)+'</h3><p class="muted">No tracked requests in this window.</p>';
    const distinct=O.distinct.find(r=>r.period===key);
    const providerRows=["stripe","lemon"].map(p=>{
      const g=rows.filter(r=>r.provider===p); if (!g.length) return "";
      const v=totals(g);
      return '<tr><td>'+esc(p==="stripe"?"Stripe":"Lemon Squeezy")+'</td>'+cols.map(k=>'<td class="n">'+N(v[k])+'</td>').join("")+'</tr>';
    }).join("");
    const head='<thead><tr><th>Provider</th>'+labels.map(l=>'<th class="n">'+esc(l)+'</th>').join("")+'</tr></thead>';
    const details=rows.slice(0,20).map(r=>'<tr><td>'+esc([r.provider,r.source,r.os||"unknown",r.appVersion||"unknown",r.cohort].join(" · "))+'</td>'+cols.map(k=>'<td class="n">'+N(r[k])+'</td>').join("")+'</tr>').join("");
    return '<h3>'+esc(title)+'</h3>'+strip([cell("Checkout requests",t.attempts),cell("Links created",t.created),cell("Paid checkouts",t.paid),cell("No final result",t.unresolved,"Not necessarily abandoned")])+
      (distinct?'<p class="foot">'+N(distinct.knownDevices)+' distinct known computers · '+N(distinct.paidDevices)+' with a confirmed paid checkout.</p>':'')+
      '<div style="overflow:auto"><table>'+head+'<tbody>'+providerRows+'</tbody></table></div>'+
      '<details class="showall"><summary>Breakdown by source, first-launch OS/version and cohort</summary><div style="overflow:auto"><table>'+head.replace("Provider","Segment")+'<tbody>'+details+'</tbody></table></div>'+(rows.length>20?'<p class="foot">Top 20 segments shown; totals above include all segments.</p>':'')+'</details>';
  }
  const geo = x?.countries?.length ? '<details class="showall"><summary>Top countries · new computers in last 7 days</summary><div style="overflow:auto"><table><thead><tr><th>Country</th><th class="n">First opens</th><th class="n">Buy clicks</th></tr></thead><tbody>'+x.countries.map(r=>'<tr><td>'+esc(r.country)+'</td><td class="n">'+N(r.launches)+'</td><td class="n">'+N(r.buy)+'</td></tr>').join("")+'</tbody></table></div><p class="foot">Buy intent, not paid orders. Small samples and changing tracking coverage.</p></details>' : "";
  const tracked = !O ? '<p class="muted">Confirmed checkout outcome tracking is not available yet. No earlier outcomes can be inferred.</p>' :
    !O.firstTracked ? '<p class="muted">Waiting for the first tracked checkout request.</p>' :
    '<p class="foot">Tracking since '+esc(tsNice(O.firstTracked))+'. Checkouts are attempts, not orders or unique buyers.</p>'+period("recent","Last 24 hours · still maturing")+period("mature","7 preceding days · at least 24 hours old");
  return '<section class="box" id="checkout-funnel"><h2>Checkout funnel</h2><h3>New computers · last 24 hours</h3>'+stage+
    '<p class="foot">Distinct computers first opened in this period. Steps recorded by supported app versions; a Buy click does not prove a provider was selected.</p>'+geo+'<h3>Confirmed provider outcomes</h3>'+tracked+
    '<p class="foot">A created link does not prove the payment page loaded. No final result is not proof of abandonment; expiration and asynchronous failure require a signed provider event. Orders and revenue remain separate in Sales.</p></section>';
}
