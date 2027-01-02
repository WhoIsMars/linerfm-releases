import { CHECKOUT_LINK_SELECTOR } from "../config/links";

// Lemon Squeezy closes on 2027-03-31. We stop selling there on the 25th, like the Worker,
// so the last keys can be copied before access ends.
export const lemonEnd = Date.UTC(2027, 2, 25) - 60_000;

// Match the checkout window. Only the server can set a payment amount.
export const weekOfferStart = Date.parse("2026-12-29T08:00:00Z");
export const yearEndOfferEnd = Date.parse("2026-12-31T23:00:00Z"); // Midnight in Rome
export const weekOfferEnd = weekOfferStart + 7 * 86400000;
export function isWeekOffer(now = Date.now()) {
  return now >= weekOfferStart && now < weekOfferEnd;
}

/** Countdown uses the same fixed UTC instant as checkout; ceil avoids displaying zero before expiry. */
export function weekOfferRemaining(now = Date.now()) {
  if (!isWeekOffer(now)) return null;
  const seconds = Math.ceil((weekOfferEnd - now) / 1000);
  return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0"));
}

/** Never set a price on the client. A shown sale uses this marker so the Worker
 * can send a stale visitor to its regular-price choice instead of creating a session. */
export function checkoutOfferHref(href: string, active: boolean) {
  const url = new URL(href);
  if (active) url.searchParams.set("offer", "week999");
  else url.searchParams.delete("offer");
  return url.toString();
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
  const seasonLabel = banner?.querySelector<HTMLElement>("#week-offer-label");
  const countdown = banner?.querySelectorAll<HTMLElement>("[data-week-offer-countdown] b");
  const navTimers = document.querySelectorAll<HTMLElement>("[data-nav-countdown]");
  const navDeadline = deadline ?? new Intl.DateTimeFormat(document.documentElement.lang || "en",{dateStyle:"medium",timeStyle:"short",timeZone:"UTC"}).format(new Date(weekOfferEnd)) + " UTC";

  const lemonShortcuts = document.querySelectorAll<HTMLElement>("[data-lemon-shortcut]");
  for (const detail of details) {
    const label = detail.querySelector("[data-week-offer-deadline]");
    if (label) label.textContent = deadline ?? "";
  }
  const restore: Array<() => void> = [];
  let timer: number | undefined;
  let wasActive: boolean | undefined;
  let wasLemonAvailable: boolean | undefined;
  const syncRibbonHeight = () => {
    if (!banner || banner.hidden) {
      document.documentElement.style.removeProperty("--offer-stack-height");
      return;
    }
    const value = banner.offsetHeight + "px";
    if (document.documentElement.style.getPropertyValue("--offer-stack-height") !== value)
      document.documentElement.style.setProperty("--offer-stack-height", value);
  };
  if(banner && "ResizeObserver" in window) new ResizeObserver(syncRibbonHeight).observe(banner);
  else if(banner) window.addEventListener("resize", syncRibbonHeight, {passive:true});
  function update() {
    window.clearTimeout(timer);
    const now = Date.now();
    const active = isWeekOffer(now);
    if (seasonLabel && active) {
      const label = now < yearEndOfferEnd ? seasonLabel.dataset.yearEnd : seasonLabel.dataset.newYear;
      if (label && label !== seasonLabel.textContent) seasonLabel.textContent = label;
    }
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
        if (!/13[.,]49/.test(before)) continue;
        el.textContent = discountWeekPrice(before);
        restore.push(() => { el.textContent = before; });
      }
    }
    if (active !== wasActive) {
      for (const detail of details) detail.hidden = !active || !deadline;
      for (const old of previous) {
        old.textContent = active ? old.dataset.offerRegular ?? "" : "";
        old.hidden = !active;
      }
      // All existing purchase surfaces keep their attribution/consent query parameters.
      // React's late-created hint owns its own sale label and URL.
      for (const link of document.querySelectorAll<HTMLAnchorElement>(CHECKOUT_LINK_SELECTOR)) {
        if (!link.closest("[data-offer-managed]")) link.href = checkoutOfferHref(link.href, active);
      }
    }
    const remaining = weekOfferRemaining(now);
    if (countdown && remaining) countdown.forEach((value, i) => {
      if (value.textContent !== remaining[i]) value.textContent = remaining[i];
    });
    for (const timer of navTimers) {
      const meta=timer.closest<HTMLElement>("[data-nav-promo-meta]");
      const access=meta?.parentElement?.querySelector<HTMLElement>("[data-nav-offer-deadline]");
      if(meta) meta.hidden=!active;
      if(access){access.hidden=!active;if(active)access.textContent=navDeadline;}
      if(active && remaining){
        const units=JSON.parse(timer.dataset.units || '["d","h","m","s"]') as string[];
        const first=Number(remaining[0])>0?0:Number(remaining[1])>0?1:2;
        const text=remaining.slice(first,first+2).map((value,index)=>value+units[first+index]).join(" ");
        if(timer.textContent!==text)timer.textContent=text;
        timer.title=navDeadline;
      }else if(timer.textContent)timer.textContent="";
    }
    if (banner && active !== wasActive) { banner.hidden = !active; syncRibbonHeight(); }
    wasActive = active;

    const lemonAvailable = now < lemonEnd;
    if (lemonAvailable !== wasLemonAvailable) {
      for (const link of lemonShortcuts) link.hidden = !lemonAvailable;
      wasLemonAvailable = lemonAvailable;
    }
    // Tick only while the banner is visible. No decorative animation or live region on the numbers.
    // Reconcile on visibility/pageshow as background tabs may throttle timers.
    const next = active ? Math.min(weekOfferEnd - now, (countdown || navTimers.length) ? 1000 - now % 1000 : weekOfferEnd - now)
      : now < weekOfferStart ? weekOfferStart - now : Infinity;
    const delay = Math.min(next, lemonShortcuts.length && lemonAvailable ? lemonEnd - now : Infinity);
    if (Number.isFinite(delay)) timer = window.setTimeout(update, Math.min(delay, 2_147_483_647));
  }
  window.addEventListener("pageshow", update);
  document.addEventListener("visibilitychange", update);
  update();
}
