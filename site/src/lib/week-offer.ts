// Match the checkout window. Only the server can set a payment amount.
export const weekOfferStart = Date.parse("2026-12-29T08:00:00Z");
export const weekOfferEnd = weekOfferStart + 7 * 86400000;
export function isWeekOffer(now = Date.now()) {
  return now >= weekOfferStart && now < weekOfferEnd;
}

export function discountWeekPrice(value: string) {
  return value.replace(/13([.,])49/g, (_, separator) => "9" + separator + "99").replace(" (about $15)", "");
}

export function mountWeekOffer() {
  const banner = document.getElementById("week-offer");
  const details = document.querySelectorAll<HTMLElement>("[data-week-offer-detail]");
  // Reuse the localized deadline already in the global offer. No separate date or price to drift.
  const deadline = banner?.querySelector("[data-week-offer-source]")?.textContent?.trim();
  const previous = document.querySelectorAll<HTMLElement>("[data-offer-regular]");
  for (const detail of details) {
    const label = detail.querySelector("[data-week-offer-deadline]");
    if (label) label.textContent = deadline ?? "";
  }
  const restore: Array<() => void> = [];
  let timer: number | undefined;
  let wasActive = false;
  function update() {
    window.clearTimeout(timer);
    const now = Date.now();
    const active = isWeekOffer(now);
    if (!active) {
      for (const reset of restore.splice(0)) reset();
    } else if (!wasActive) {
      // Only touch rendered price labels, never inputs, executable scripts or consent data.
      // Commercial pages include the banner and can update price copy. On pages that
      // deliberately omit it (privacy, changelog, thanks), update only Buy controls.
      const roots = banner ? [document.body] : Array.from(previous, old => old.closest("a.lemonsqueezy-button")).filter((a): a is HTMLAnchorElement => a instanceof HTMLAnchorElement);
      for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode as Text;
          const before = node.data;
          if (!/13[.,]49/.test(before) || node.parentElement?.closest("#week-offer,[data-week-offer-detail],[data-offer-regular],[data-offer-managed],script,style,textarea,noscript")) continue;
          node.data = discountWeekPrice(before);
          restore.push(() => { node.data = before; });
        }
      }
      for (const el of document.querySelectorAll(banner ? "[aria-label],meta[name=description],meta[property='og:description'],meta[name='twitter:description']" : "a.lemonsqueezy-button[aria-label]")) {
        const key = el.hasAttribute("aria-label") ? "aria-label" : "content";
        const before = el.getAttribute(key);
        if (!before || !/13[.,]49/.test(before)) continue;
        el.setAttribute(key, discountWeekPrice(before));
        restore.push(() => el.setAttribute(key, before));
      }
      for (const el of banner ? document.querySelectorAll('script[type="application/ld+json"]') : []) {
        const before = el.textContent || "";
        if (!before.includes("13.49")) continue;
        el.textContent = discountWeekPrice(before);
        restore.push(() => { el.textContent = before; });
      }
    }
    wasActive = active;
    if (banner) banner.hidden = !active;
    for (const detail of details) detail.hidden = !active || !deadline;
    for (const old of previous) {
      old.textContent = active ? old.dataset.offerRegular ?? "" : "";
      old.hidden = !active;
    }
    if (now < weekOfferEnd) timer = window.setTimeout(update, (now < weekOfferStart ? weekOfferStart : weekOfferEnd) - now);
  }
  window.addEventListener("pageshow", update);
  document.addEventListener("visibilitychange", update);
  update();
}
