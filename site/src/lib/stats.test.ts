import { describe, expect, it } from "vitest";
import { shouldCount, hitPayload, optOutFromSearch, checkoutAttribution, analyticsOptedOut, syncAnalyticsOptOut, privacyCheckoutHref } from "./stats";

describe("checkoutAttribution", () => {
  const LS = "https://linerfm.lemonsqueezy.com/checkout/buy/70b5030a?embed=1";
  const get = (href: string, k: string) => new URL(href).searchParams.get(`checkout[custom][${k}]`);

  it("passes the visit's source and session id to the order as custom data", () => {
    const href = checkoutAttribution(LS, { src: "reddit-macapps", sid: "0123456789abcdef" });
    expect(get(href, "src")).toBe("reddit-macapps");
    expect(get(href, "sid")).toBe("0123456789abcdef");
    expect(new URL(href).searchParams.get("embed")).toBe("1");
  });
  it("keeps the TikTok fields already on the link", () => {
    const href = checkoutAttribution(`${LS}&checkout%5Bcustom%5D%5Bttclid%5D=abc`, { src: "tiktok", sid: "" });
    expect(get(href, "ttclid")).toBe("abc");
    expect(get(href, "src")).toBe("tiktok");
  });
  it("says 'direct' when the visit has no source, and drops an empty session id", () => {
    const href = checkoutAttribution(`${LS}&checkout%5Bcustom%5D%5Bsid%5D=old`, { src: "", sid: "" });
    expect(get(href, "src")).toBe("direct");
    expect(get(href, "sid")).toBe(null);
  });
  it("cleans the source like the stats beacon does", () => {
    expect(get(checkoutAttribution(LS, { src: "IG<script>", sid: "" }), "src")).toBe("igscript");
  });
});

describe("hitPayload for a checkout open", () => {
  it("is its own kind and carries no architecture", () => {
    const p = hitPayload({ kind: "checkout", pathname: "/", referrer: "", search: "", ownHost: "linerfm.xyz", sid: "abc123def456", sessionSrc: "youtube", arch: "intel" });
    expect(p.k).toBe("checkout");
    expect(p.s).toBe("youtube");
    expect(p.a).toBe("");
  });
});

describe("shouldCount", () => {
  const ok = { hostname: "whoismars.github.io", webdriver: false, optedOut: false };
  it("counts a real visitor on the published site", () => {
    expect(shouldCount(ok)).toBe(true);
  });
  it("counts the custom domain, with and without www", () => {
    expect(shouldCount({ ...ok, hostname: "linerfm.xyz" })).toBe(true);
    expect(shouldCount({ ...ok, hostname: "www.linerfm.xyz" })).toBe(true);
  });
  it("skips localhost and previews", () => {
    expect(shouldCount({ ...ok, hostname: "localhost" })).toBe(false);
    expect(shouldCount({ ...ok, hostname: "127.0.0.1" })).toBe(false);
  });
  it("skips automated browsers (Playwright sets navigator.webdriver)", () => {
    expect(shouldCount({ ...ok, webdriver: true })).toBe(false);
  });
  it("skips browsers that opted out with ?notrack=1", () => {
    expect(shouldCount({ ...ok, optedOut: true })).toBe(false);
  });
});

describe("optOutFromSearch", () => {
  it("reads ?notrack=1 and ?notrack=0", () => {
    expect(optOutFromSearch("?notrack=1")).toBe("on");
    expect(optOutFromSearch("?a=b&notrack=0")).toBe("off");
    expect(optOutFromSearch("?src=tiktok")).toBe(null);
  });
});

describe("hitPayload", () => {
  const base = { kind: "view" as const, pathname: "/linerfm-releases/", referrer: "", search: "", ownHost: "whoismars.github.io", sid: "abc123def456", sessionSrc: "" };

  it("keeps only the referrer host, never the full URL", () => {
    const p = hitPayload({ ...base, referrer: "https://www.reddit.com/r/macapps/comments/xyz?utm=1" });
    expect(p.r).toBe("www.reddit.com");
  });
  it("drops internal navigation as referrer", () => {
    expect(hitPayload({ ...base, referrer: "https://whoismars.github.io/linerfm-releases/changelog" }).r).toBe("");
  });
  it("takes the source from ?src= or ?utm_source=, lowercased and cleaned", () => {
    expect(hitPayload({ ...base, search: "?src=TikTok" }).s).toBe("tiktok");
    expect(hitPayload({ ...base, search: "?utm_source=ig<script>" }).s).toBe("igscript");
  });
  it.each([
    ["https://www.google.com/search?q=private", "google"],
    ["https://www.google.it/search?q=private", "google"],
    ["https://com.google.android.googlequicksearchbox/", "google"],
    ["https://search.brave.com/search?q=private", "brave"],
    ["https://m.youtube.com/watch?v=secret", "youtube"],
    ["https://l.instagram.com/?u=private", "instagram"],
    ["https://t.co/secret", "x"],
    ["https://checkout.stripe.com/c/pay/secret", "payment-return"],
    ["https://linerfm.lemonsqueezy.com/checkout/secret", "payment-return"],
    ["https://www.paypal.com/checkoutnow?token=secret", "payment-return"],
    ["https://google.com.evil.example/search?q=private", "referral"],
    ["https://unknown.example/private?email=x", "referral"],
  ])("labels %s with coarse source %s only", (referrer, src) => {
    const p = hitPayload({ ...base, referrer });
    expect(p.s).toBe(src);
    expect(p.r).toBe(new URL(referrer).hostname);
    const url = checkoutAttribution("https://checkout.example/buy", { src: p.s, sid: p.i });
    expect(new URL(url).searchParams.get("checkout[custom][src]")).toBe(src);
    expect(url).not.toContain("private");
    expect(url).not.toContain("secret");
  });

  it("prefers explicit campaign, then stored source, over inferred referrer", () => {
    const referrer = "https://checkout.stripe.com/pay";
    expect(hitPayload({ ...base, referrer, sessionSrc: "google", search: "?src=youtube_launch_v4" }).s).toBe("youtube_launch_v4");
    expect(hitPayload({ ...base, referrer, sessionSrc: "youtube_launch_v4" }).s).toBe("youtube_launch_v4");
    expect(hitPayload({ ...base, referrer, sessionSrc: "google", search: "?utm_source=instagram" }).s).toBe("instagram");
    expect(hitPayload({ ...base, referrer, search: "?src=&utm_source=instagram" }).s).toBe("instagram");
    expect(hitPayload({ ...base, referrer: "https://www.google.com/", sessionSrc: "reddit_macapps" }).s).toBe("reddit_macapps");
  });

  it("does not mistake navigation from the site's alternate host for acquisition", () => {
    const p = hitPayload({ ...base, ownHost: "linerfm.xyz", referrer: "https://www.linerfm.xyz/" });
    expect(p.r).toBe("");
    expect(p.s).toBe("");
  });

  it("falls back to the source seen earlier in the same session", () => {
    expect(hitPayload({ ...base, sessionSrc: "youtube" }).s).toBe("youtube");
  });
  it("says whether the visit comes from a phone or tablet or from a computer, never the user agent", () => {
    expect(hitPayload({ ...base, mobile: true }).d).toBe("mobile");
    expect(hitPayload({ ...base, mobile: false }).d).toBe("desktop");
  });
  it("carries the architecture only on downloads", () => {
    expect(hitPayload({ ...base, kind: "download", arch: "intel" }).a).toBe("intel");
    expect(hitPayload({ ...base, arch: "intel" }).a).toBe("");
  });
  // Dove si fermano le persone che non scaricano: chi arriva al prezzo, quale domanda della FAQ apre.
  it("counts reaching the price as its own kind, with no detail", () => {
    const p = hitPayload({ ...base, kind: "pricing_view", arch: "intel" });
    expect(p.k).toBe("pricing_view");
    expect(p.a).toBe("");
  });
  it("says which FAQ question was opened, cleaned and within the worker's 20 characters", () => {
    expect(hitPayload({ ...base, kind: "faq_open", arch: "Is-it-SAFE?" }).a).toBe("is-it-safe");
    expect(hitPayload({ ...base, kind: "faq_open", arch: "a-very-long-question-id-indeed" }).a).toHaveLength(20);
    // 25/10: il clic su un invito Discord porta il punto della pagina, come la domanda delle FAQ
    expect(hitPayload({ ...base, kind: "discord", arch: "nav" }).a).toBe("nav");
  });
});

describe("track", () => {
  // Regression, 2026-10-09: on the live site Chrome's sendBeacon got HTTP 503 from
  // workers.dev on every call, while fetch with keepalive and no credentials got 204.
  it("sends with fetch keepalive and no credentials, never sendBeacon", async () => {
    const { vi } = await import("vitest");
    const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
    const fetchSpy = vi.fn(async () => new Response(null, { status: 204 }));
    const beacon = vi.fn(() => true);
    vi.stubGlobal("location", { hostname: "whoismars.github.io", pathname: "/linerfm-releases/", search: "?src=tiktok" });
    vi.stubGlobal("navigator", { webdriver: false, sendBeacon: beacon });
    vi.stubGlobal("document", { referrer: "", documentElement: { classList: { contains: (c: string) => c === "ua-mobile" } } });
    vi.stubGlobal("localStorage", mem());
    vi.stubGlobal("sessionStorage", mem());
    vi.stubGlobal("fetch", fetchSpy);
    const { track } = await import("./stats");
    track("download", "intel");
    expect(beacon).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(init).toMatchObject({ method: "POST", keepalive: true, credentials: "omit" });
    expect(JSON.parse(await (init.body as Blob).text())).toMatchObject({ k: "download", a: "intel", s: "tiktok", d: "mobile" });
    vi.unstubAllGlobals();
  });
});


describe("browser analytics privacy opt-out", () => {
  const throwing = { getItem: () => { throw Error("storage denied"); }, setItem: () => { throw Error("storage denied"); }, removeItem: () => { throw Error("storage denied"); } };
  const memory = (initial: Record<string,string> = {}) => ({ getItem: (k:string) => initial[k] ?? null, setItem: (k:string,v:string) => { initial[k]=v; }, removeItem: (k:string) => { delete initial[k]; } });
  it("honors the explicit opt-out this page with blocked or missing storage", () => {
    expect(syncAnalyticsOptOut("?notrack=1", null, null)).toBe(true);
    expect(syncAnalyticsOptOut("?notrack=1", throwing, throwing)).toBe(true);
    expect(analyticsOptedOut("", throwing)).toBe(true);
  });
  it("persists choice and removes stale session metadata; explicit opt-in resumes without stale identifiers", () => {
    const local=memory(), tab=memory({lfm_sid:"old",lfm_src:"youtube"});
    expect(syncAnalyticsOptOut("?notrack=1",local,tab)).toBe(true);
    expect(analyticsOptedOut("",local)).toBe(true);
    expect(tab.getItem("lfm_sid")).toBeNull(); expect(tab.getItem("lfm_src")).toBeNull();
    expect(syncAnalyticsOptOut("?notrack=0",local,tab)).toBe(false);
  });
  it("strips marketing identifiers, not provider or price guard; only tags the first-party Worker", () => {
    const worker="https://linerfm-license.piccoletto.workers.dev/buy?provider=stripe&offer=week999&src=google&checkout%5Bcustom%5D%5Bsid%5D=old&checkout%5Bcustom%5D%5Btt_consent%5D=1";
    const q=new URL(checkoutAttribution(worker,{src:"youtube",sid:"old",optedOut:true})).searchParams;
    expect([...q.entries()].sort()).toEqual([["notrack","1"],["offer","week999"],["provider","stripe"]]);
    expect(new URL(privacyCheckoutHref("https://other.example/buy?src=google",true)).searchParams.size).toBe(0);
    expect(new URL(privacyCheckoutHref(worker,false)).searchParams.get("src")).toBe("google");
  });
});
