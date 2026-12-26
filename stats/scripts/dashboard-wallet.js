// Money and goal in the Overview. The node outlives the periodic redraw, so a figure being typed is never lost.
const WALLET = document.createElement("section");
WALLET.className = "wallet";
WALLET.setAttribute("aria-label", "Money and goal");

function walletDates(live, today) {
  const rows = [], s = live.stripe, l = live.lemon;
  for (const u of s?.unlocks || []) rows.push({ day: u.day, cents: u.cents, what: "Unlocks on Stripe",
    note: u.bank ? `In your bank around ${todayDate(u.bank)}` : u.payout ? `Sent to your bank around ${todayDate(u.payout)}` : "" });
  for (const p of s?.payouts || []) if (p.status !== "paid" && p.currency === "EUR") rows.push({ day: p.day, cents: p.cents,
    what: "Stripe payout reaches your bank", note: "Date given by Stripe" });
  for (const p of l?.payouts || []) if (p.day > today) rows.push({ day: p.day, cents: p.cents, about: true,
    what: "Lemon Squeezy sends the payout", note: "In your bank 1 to 5 days later" });
  if (l?.nextDay) rows.push({ day: l.nextDay, cents: l.waiting, about: true,
    what: "Lemon Squeezy sends the payout", note: "In your bank 1 to 5 days later" });
  return rows.sort((a, b) => a.day.localeCompare(b.day));
}

function walletHtml({ own, live, total, today }) {
  const s = live?.stripe, l = live?.lemon, about = (cents) => "≈ " + todayMoney(cents);
  const sent = (s?.payouts || []).filter((p) => p.status !== "paid" && p.currency === "EUR").reduce((n, p) => n + p.cents, 0);
  const lemonSent = (l?.payouts || []).filter((p) => p.day > today).reduce((n, p) => n + p.cents, 0);
  const row = (label, value, note = "") => `<div><dt>${label}</dt><dd>${esc(value)}</dd>${note ? `<small>${esc(note)}</small>` : ""}</div>`;
  const share = (cents) => Math.max(0, Math.min(100, cents / own.goal * 100));
  const goal = !total ? `<h2>Goal</h2><p>Enter the money you already have and your goal to see how much is missing.</p>`
    : `<h2>Goal</h2><p class="wallet-total"><strong>${total.partial ? "At least " : ""}${esc(todayMoney(total.total))}</strong> of ${esc(todayMoney(own.goal))}</p>
      <div class="wallet-bar" role="img" aria-label="${Math.floor(share(total.total))}% of the goal">
        <i data-part="mine" style="width:${share(total.mine + total.arrived)}%"></i><i data-part="stripe" style="width:${share(total.stripe || 0)}%"></i><i data-part="lemon" style="width:${share(total.lemon || 0)}%"></i></div>
      <p class="wallet-missing">${total.missing ? `<b>${esc(todayMoney(total.missing))} to go</b> <span>about ${N(Math.ceil(total.missing / 1000))} more sales at €10 net each</span>` : "<b>Goal reached</b>"}</p>
      ${total.partial ? '<p class="wallet-warn">Stripe or Lemon Squeezy could not be read, so part of the money is missing here.</p>' : ""}`;
  const manual = s?.schedule?.interval === "manual";
  const last = (s?.payouts || []).filter((p) => p.status === "paid" && p.currency === "EUR").at(-1);
  const bankNote = !s ? "" : manual ? "Stripe payouts are manual on this account: money reaches the bank only after you send it from Stripe."
    : !s.schedule ? "Stripe's payout schedule cannot be read with the current key, so bank dates appear once Stripe creates a payout."
    : "Bank dates are estimates until Stripe creates the payout.";
  const dates = live ? walletDates(live, today) : [];
  return `<div class="wallet-goal">${goal}
      <details class="wallet-edit"${own ? "" : " open"}><summary>${own ? "Edit my figures" : "Enter my figures"}</summary>
        <form><label>Money I have now (€)<input name="mine" inputmode="decimal" autocomplete="off" required value="${own ? (own.mine / 100).toFixed(2) : ""}"></label>
          <label>Goal (€)<input name="goal" inputmode="decimal" autocomplete="off" required value="${own ? (own.goal / 100).toFixed(2) : ""}"></label>
          <button class="btn" type="submit">Save</button><p role="alert"></p></form>
        <p>Leave out what is still on Stripe or Lemon Squeezy: it is added by itself.</p></details></div>
    <div class="wallet-where"><h2>Where the money is</h2><dl>
      ${own ? row("With me", todayMoney(own.mine), `Your figure from ${todayDate(own.day)}`) : ""}
      ${total?.arrived ? row("Paid out since then", todayMoney(total.arrived), "Update your figure once you see it in the bank") : ""}
      ${s ? row("Stripe, available", todayMoney(s.available), s.available < 0 ? "Taken from the next money that unlocks" : "") + row("Stripe, pending", todayMoney(s.pending)) + (sent ? row("Stripe, on its way to the bank", todayMoney(sent)) : "")
        : row("Stripe", "Unavailable")}
      ${l ? (lemonSent ? row("Lemon Squeezy, next payout", about(lemonSent)) : "") + row("Lemon Squeezy, waiting", about(l.waiting),
        l.missingUsd ? `No date yet: payouts start at $50, about $${(l.missingUsd / 100).toFixed(2)} missing` : "") : row("Lemon Squeezy", "Unavailable")}
    </dl></div>
    <div class="wallet-when"><h2>When it arrives</h2>${dates.length ? `<ol>${dates.map((d) =>
      `<li><time datetime="${d.day}">${esc(todayDate(d.day))}</time><b>${esc(d.about ? about(d.cents) : todayMoney(d.cents))}</b><span>${esc(d.what)}${d.note ? `<small>${esc(d.note)}</small>` : ""}</span></li>`).join("")}</ol>`
      : "<p>No dated money right now.</p>"}
      ${s && !s.unlocksComplete ? '<p class="wallet-warn">These dates do not cover the whole pending balance.</p>' : ""}
      <p>${esc(bankNote)}${last ? ` Last Stripe payout: ${esc(todayMoney(last.cents))}, bank date ${esc(todayDate(last.day))}.` : ""}</p>
      <p>Lemon Squeezy does not share its balance, so its amounts are estimated from the orders.${s?.otherCurrencies ? " Stripe money in other currencies is not included." : ""}
        <a href="https://dashboard.stripe.com/balance/overview" target="_blank" rel="noopener noreferrer">Stripe ↗</a>
        <a href="https://app.lemonsqueezy.com/settings/payouts" target="_blank" rel="noopener noreferrer">Lemon Squeezy ↗</a></p></div>`;
}

// "1.234,50", "1,234.50" and "250" are all valid; anything unclear is null.
function walletCents(text) {
  let t = text.replace(/[€\s]/g, "");
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, "");
  else if (/[.,]\d{1,2}$/.test(t)) { const i = Math.max(t.lastIndexOf("."), t.lastIndexOf(",")); t = t.slice(0, i).replace(/[.,]/g, "") + "." + t.slice(i + 1); }
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}

async function renderWallet(refresh = false, saved = false) {
  if (!saved && WALLET.contains(document.activeElement)) return;
  try {
    const data = await api("/api/wallet" + (refresh ? "?refresh=1" : ""));
    if (!saved && WALLET.contains(document.activeElement)) return;
    WALLET.innerHTML = walletHtml(data);
  } catch (error) {
    if (error.message !== LEFT_VIEW && !WALLET.innerHTML) WALLET.innerHTML = '<p class="wallet-warn">Balances are unavailable.</p>';
  }
}

WALLET.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target, alert = $('[role="alert"]', form), button = $("button", form);
  const mine = walletCents(form.mine.value), goal = walletCents(form.goal.value);
  if (mine == null || !goal) { alert.textContent = "Write amounts like 250 or 250.50, with a goal above zero."; return; }
  button.disabled = true; alert.textContent = "";
  try { await api("/api/wallet", { mine, goal }); toast("Figures saved"); await renderWallet(false, true); }
  catch (error) { alert.textContent = "Not saved: " + error.message; }
  finally { button.disabled = false; }
});

/** Puts the living node back in the freshly drawn Overview, with the focus where it was. */
function mountWallet(view, draw) {
  const focus = WALLET.contains(document.activeElement) ? document.activeElement : null;
  draw();
  $(".wallet-slot", view)?.replaceWith(WALLET);
  focus?.focus({ preventScroll: true });
}
