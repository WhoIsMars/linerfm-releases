// Match the checkout window. Only the server can set a payment amount.
const start = Date.parse("2026-12-29T08:00:00Z");
const end = start + 7 * 86400000;
export function isWeekOffer(now = Date.now()) {
  return now >= start && now < end;
}

export function mountWeekOffer() {
  const banner = document.getElementById("week-offer");
  if (!banner) return;
  const restore: Array<() => void> = [];
  let timer: number | undefined;
  const discounted = (value: string) => value
    .replace(/13([.,])49/g, (_, separator) => "9" + separator + "99")
    .replace(" (about $15)", "");
  function update() {
    window.clearTimeout(timer);
    const now = Date.now();
    const active = isWeekOffer(now);
    if (!active) {
      for (const reset of restore.splice(0)) reset();
    } else if (banner!.hidden) {
      // Only touch rendered price labels, never inputs, executable scripts or consent data.
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        const before = node.data;
        if (!/13[.,]49/.test(before) || node.parentElement?.closest("#week-offer,script,style,textarea,noscript")) continue;
        node.data = discounted(before);
        restore.push(() => { node.data = before; });
      }
      for (const el of document.querySelectorAll("[aria-label],meta[name=description],meta[property='og:description'],meta[name='twitter:description']")) {
        const key = el.hasAttribute("aria-label") ? "aria-label" : "content";
        const before = el.getAttribute(key);
        if (!before || !/13[.,]49/.test(before)) continue;
        el.setAttribute(key, discounted(before));
        restore.push(() => el.setAttribute(key, before));
      }
      for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
        const before = el.textContent || "";
        if (!before.includes("13.49")) continue;
        el.textContent = discounted(before);
        restore.push(() => { el.textContent = before; });
      }
    }
    banner!.hidden = !active;
    if (now < end) timer = window.setTimeout(update, (now < start ? start : end) - now);
  }
  window.addEventListener("pageshow", update);
  document.addEventListener("visibilitychange", update);
  update();
}
