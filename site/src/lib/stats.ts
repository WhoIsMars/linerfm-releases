// Visit and download counting for the published site, without cookies.
// Sends one small beacon per page view and per DMG click to the stats worker
// (`stats/` in this repo). Stored server side: path, referrer host, ?src= tag,
// architecture, phone/tablet or computer, a random per-tab id, country. No IP, no user agent, no cookie.
import { CHECKOUT_URL, STATS_URL } from "../config/links";

// The custom domain, plus the old GitHub Pages host (it redirects here, but the stats worker still accepts it).
const PUBLISHED_HOSTS = new Set(["linerfm.xyz", "www.linerfm.xyz", "whoismars.github.io"]);
const OPT_OUT_KEY = "lfm_notrack";
const SID_KEY = "lfm_sid";
const SRC_KEY = "lfm_src";

/** Only real visitors on the published site: not localhost, not Playwright, not the owner. */
export function shouldCount(o: { hostname: string; webdriver: boolean; optedOut: boolean }): boolean {
  return PUBLISHED_HOSTS.has(o.hostname) && !o.webdriver && !o.optedOut;
}

/** `?notrack=1` excludes this browser for good, `?notrack=0` counts it again. */
export function optOutFromSearch(search: string): "on" | "off" | null {
  const v = new URLSearchParams(search).get("notrack");
  return v === "1" ? "on" : v === "0" ? "off" : null;
}

// A query opt-out applies to this page even if the browser blocks storage.
// This is a privacy choice, not proof of an authenticated owner/test identity.
type LocalChoice = Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
export function analyticsOptedOut(search: string, storage: Pick<Storage, "getItem"> | null): boolean {
  const opt = optOutFromSearch(search);
  if (opt !== null) return opt === "on";
  try { return storage?.getItem(OPT_OUT_KEY) === "1"; }
  catch { return true; }
}

export function syncAnalyticsOptOut(search: string, local: LocalChoice, session: LocalChoice): boolean {
  const opt = optOutFromSearch(search);
  try {
    if (opt === "on") local?.setItem(OPT_OUT_KEY, "1");
    if (opt === "off") local?.removeItem(OPT_OUT_KEY);
  } catch { /* the explicit choice still applies on this page */ }
  const excluded = analyticsOptedOut(search, local);
  if (excluded) {
    try { session?.removeItem(SID_KEY); session?.removeItem(SRC_KEY); } catch { /* never expose stale values */ }
  }
  return excluded;
}

export function browserAnalyticsOptOut(): boolean {
  return syncAnalyticsOptOut(location.search, store("local"), store("session"));
}

// Only the first-party license Worker needs the opt-out signal. Never add it
// to a third-party hosted checkout. Preserve price/provider/offer parameters.
export function privacyCheckoutHref(href: string, optedOut: boolean): string {
  const u = new URL(href);
  const worker = new URL(CHECKOUT_URL);
  if (!optedOut) {
    if (u.origin === worker.origin && u.pathname === worker.pathname) u.searchParams.delete("notrack");
    return u.toString();
  }
  for (const k of ["src", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "sid", "ttclid", "ttp", "tt_consent"]) {
    u.searchParams.delete(k);
    u.searchParams.delete(`checkout[custom][${k}]`);
  }
  if (u.origin === worker.origin && u.pathname === worker.pathname) u.searchParams.set("notrack", "1");
  return u.toString();
}

export const clean = (s: string | null) => (s ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);

// Existing referrer host -> coarse campaign label. Never copy a path/query or
// arbitrary host into checkout metadata. Exact hosts prevent suffix spoofing.
const REFERRAL_CHANNELS: Record<string, string> = {
  "google.com": "google", "google.it": "google", "google.co.uk": "google",
  "google.de": "google", "google.fr": "google", "google.es": "google",
  "google.ca": "google", "google.com.au": "google", "google.co.in": "google",
  "com.google.android.googlequicksearchbox": "google",
  "bing.com": "bing", "duckduckgo.com": "duckduckgo", "search.brave.com": "brave",
  "youtube.com": "youtube", "m.youtube.com": "youtube", "youtu.be": "youtube",
  "instagram.com": "instagram", "l.instagram.com": "instagram",
  "tiktok.com": "tiktok", "vm.tiktok.com": "tiktok",
  "facebook.com": "facebook", "m.facebook.com": "facebook", "l.facebook.com": "facebook", "lm.facebook.com": "facebook",
  "reddit.com": "reddit", "old.reddit.com": "reddit", "out.reddit.com": "reddit",
  "x.com": "x", "twitter.com": "x", "t.co": "x",
  "discord.com": "discord", "discord.gg": "discord", "github.com": "github",
  "alternativeto.net": "alternativeto", "producthunt.com": "producthunt",
  "news.ycombinator.com": "hn",
};
const PAYMENT_HOSTS = new Set([
  "checkout.stripe.com", "buy.stripe.com", "pay.stripe.com",
  "linerfm.lemonsqueezy.com", "checkout.lemonsqueezy.com", "paypal.com",
  "linerfm-license.piccoletto.workers.dev",
]);

function referrerHost(referrer: string, ownHost: string): string {
  try {
    const h = new URL(referrer).hostname.toLowerCase();
    return h === ownHost || PUBLISHED_HOSTS.has(h) ? "" : h;
  } catch { return ""; }
}

export function referralChannel(host: string): string {
  const h = host.replace(/^www\./, "");
  if (!h) return "";
  if (PAYMENT_HOSTS.has(h)) return "payment-return";
  return Object.hasOwn(REFERRAL_CHANNELS, h) ? REFERRAL_CHANNELS[h] : "referral";
}


// pricing_view: #pricing came into view; faq_open: a FAQ question was opened. Where people stop before downloading.
// discord: a Discord invite was opened, with its place on the page (data-discord).
export type HitKind = "view" | "download" | "checkout" | "pricing_view" | "faq_open" | "discord";

/**
 * The Buy link with the visit's ?src= tag and tab id as Lemon Squeezy custom data, so an order says which
 * channel it came from (the 15/10 sale was attributed to YouTube only by its timestamp). Same data the
 * beacon already sends: no cookie, nothing personal. Other params (embed, TikTok fields) are kept.
 */
export function checkoutAttribution(href: string, o: { src: string; sid: string; optedOut?: boolean }): string {
  if (o.optedOut) return privacyCheckoutHref(href, true);
  const u = new URL(privacyCheckoutHref(href, false));
  u.searchParams.set("checkout[custom][src]", clean(o.src) || "direct");
  if (o.sid) u.searchParams.set("checkout[custom][sid]", o.sid);
  else u.searchParams.delete("checkout[custom][sid]");
  return u.toString();
}

export function hitPayload(o: {
  kind: HitKind; pathname: string; referrer: string; search: string;
  ownHost: string; sid: string; sessionSrc: string; arch?: string; mobile?: boolean;
}) {
  const r = referrerHost(o.referrer, o.ownHost);
  const q = new URLSearchParams(o.search);
  return {
    k: o.kind,
    p: o.pathname.slice(0, 200),
    r: r.slice(0, 100),
    s: clean(q.get("src")) || clean(q.get("utm_source")) || o.sessionSrc || referralChannel(r),
    // the architecture of a download, which FAQ question was opened, or where the Discord link was (the worker keeps 20 characters)
    a: o.kind === "download" || o.kind === "faq_open" || o.kind === "discord" ? clean(o.arch ?? "").slice(0, 20) : "",
    i: o.sid,
    d: o.mobile ? "mobile" : "desktop",
  };
}

function store(kind: "local" | "session"): Storage | null {
  try { return kind === "local" ? localStorage : sessionStorage; } catch { return null; }
}

/** The explicit or coarse referral source remembered for this tab by track(), '' when none. */
export function rememberedSrc(): string {
  if (browserAnalyticsOptOut()) return "";
  try { return store("session")?.getItem(SRC_KEY) ?? ""; } catch { return ""; }
}

/** The random tab id set by track(), '' when this visit is not counted (localhost, ?notrack=1). */
export function rememberedSid(): string {
  if (browserAnalyticsOptOut()) return "";
  try { return store("session")?.getItem(SID_KEY) ?? ""; } catch { return ""; }
}

/**
 * Fire-and-forget hit. text/plain keeps it a simple request (no CORS preflight);
 * keepalive lets a DMG click survive the navigation to GitHub. Not sendBeacon:
 * on the live site Chrome's beacons got HTTP 503 from workers.dev every time
 * (2026-10-09), while this same fetch got 204.
 */
export function track(kind: HitKind, arch?: string): void {
  const local = store("local");
  const session = store("session");
  if (!shouldCount({ hostname: location.hostname, webdriver: navigator.webdriver, optedOut: syncAnalyticsOptOut(location.search, local, session) })) return;

  let sid = session?.getItem(SID_KEY) ?? "";
  if (!sid) { sid = crypto.randomUUID().replace(/-/g, "").slice(0, 16); session?.setItem(SID_KEY, sid); }
  const p = hitPayload({
    kind, pathname: location.pathname, referrer: document.referrer, search: location.search,
    ownHost: location.hostname, sid, sessionSrc: session?.getItem(SRC_KEY) ?? "", arch,
    // html.ua-mobile is set by BaseLayout from isMobileUA: phones and tablets, iPads included
    mobile: document.documentElement.classList.contains("ua-mobile"),
  });
  if (p.s) session?.setItem(SRC_KEY, p.s);
  const body = new Blob([JSON.stringify(p)], { type: "text/plain" });
  fetch(STATS_URL, { method: "POST", body, keepalive: true, credentials: "omit" }).catch(() => {});
}
