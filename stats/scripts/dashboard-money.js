// Display provider gross separately; a sale count is never used as a financial amount.
function salesSummary(s, overview = false) {
  const values = s.money?.lemonGross ?? null;
  const counts = s.byProvider || {};
  const amount = values === null ? "Not available" : !values.length ? "No paid orders"
    : values.map((entry) => eur(entry.cents, entry.currency)).join(" · ");
  const subtotalCaveat = values === null ? "The amount feed could not be read" : "Reported by Lemon Squeezy · before deductions";
  return `<section class="box money-summary" aria-label="Sales and revenue">
    <div class="money-heading"><div><p class="money-eyebrow">PAYMENTS · ALL TIME</p><h2>Sales and revenue</h2></div>${overview ? '<a href="#sales">Order details <span aria-hidden="true">→</span></a>' : ""}</div>
    <dl class="money-values">
      <div><dt>Paid orders</dt><dd class="${s.paid == null ? "missing" : ""}">${s.paid == null ? "Not available" : N(s.paid)}</dd>
        <span>Stripe ${counts.stripe == null ? "not read" : N(counts.stripe)} · Lemon Squeezy ${counts.lemon == null ? "not read" : N(counts.lemon)}</span></div>
      <div><dt>Lemon Squeezy gross</dt><dd class="${values?.length ? "" : "missing"}">${esc(amount)}</dd><span>${subtotalCaveat}</span></div>
    </dl>
    <p class="money-note"><b>Not available:</b> Stripe amounts, combined gross, and net payouts. The Stripe source verifies paid orders, not fees or money received.</p>
  </section>`;
}
