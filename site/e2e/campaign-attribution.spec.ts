import { expect, test } from "@playwright/test";

// Run the actual site in an isolated browser context with a production-origin
// proxy to the local Astro server. Every external request is intercepted:
// no analytics event, payment request or external tracker leaves the test.
test.use({ serviceWorkers: "block" });
for (const [label, referrer, search, expected] of [
  ["organic Google", "https://www.google.com/search?q=private", "", "google"],
  ["film campaign", "https://www.google.com/", "?src=youtube_launch_v4", "youtube_launch_v4"],
  ["explicit UTM", "https://www.reddit.com/", "?utm_source=instagram", "instagram"],
  ["provider return", "https://checkout.stripe.com/pay/secret", "", "payment-return"],
  ["unknown referral", "https://unknown.example/private?email=x", "", "referral"],
  ["direct", "", "", "direct"],
] as const) {
  test(label + " attributes the actual Buy href without a live checkout", async ({ page, baseURL }) => {
    const hits: { k: string; s: string; r: string; i: string }[] = [];
    await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.hostname === "linerfm-site-stats.piccoletto.workers.dev") {
        if (route.request().method() === "POST") hits.push(route.request().postDataJSON());
        return route.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
      }
      if (url.hostname === "linerfm.xyz") {
        if (["image", "media", "font"].includes(route.request().resourceType())) return route.abort();
        const response = await route.fetch({ url: new URL(url.pathname + url.search, baseURL).href, headers: { ...route.request().headers(), host: new URL(baseURL!).host } });
        return route.fulfill({ status: response.status(), headers: response.headers(), body: await response.body() });
      }
      if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return route.continue();
      return route.abort();
    });
    await page.goto("https://linerfm.xyz/" + search, { referer: referrer || undefined, waitUntil: "domcontentloaded" });
    const buy = page.locator("a[data-direct-checkout]").first();
    await expect.poll(async () => new URL((await buy.getAttribute("href"))!).searchParams.get("checkout[custom][src]")).toBe(expected);
    await expect.poll(() => hits.find(h => h.k === "view")?.s).toBe(expected === "direct" ? "" : expected);
    const first = hits.find(h => h.k === "view")!;
    expect(first.r).not.toContain("private");
    // Internal page navigation keeps the same original tab source and id.
    await page.goto("https://linerfm.xyz/windows", { referer: "https://linerfm.xyz/", waitUntil: "domcontentloaded" });
    const nextBuy = page.locator("a[data-direct-checkout]").first();
    await expect.poll(async () => {
      const href = new URL((await nextBuy.getAttribute("href"))!);
      return [href.searchParams.get("checkout[custom][src]"), href.searchParams.get("checkout[custom][sid]")];
    }).toEqual([expected, first.i]);
    if (expected !== "direct") {
      // A processor return in the same tab cannot replace the acquisition label.
      await page.goto("https://linerfm.xyz/", { referer: "https://checkout.stripe.com/pay/secret", waitUntil: "domcontentloaded" });
      await expect.poll(async () => new URL((await page.locator("a[data-direct-checkout]").first().getAttribute("href"))!).searchParams.get("checkout[custom][src]")).toBe(expected);
    }
    await page.waitForLoadState("networkidle");
  });
}
