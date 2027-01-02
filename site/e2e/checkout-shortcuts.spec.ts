import { test, expect } from "@playwright/test";
import { CHECKOUT_URL } from "../src/config/links";
import { weekOfferStart, weekOfferEnd } from "../src/lib/week-offer";
import { readFileSync } from "node:fs";
const locales = ["en","it","es","fr","de"] as const;
const messages = (locale: typeof locales[number]) => JSON.parse(readFileSync(new URL(`../src/i18n/${locale}.json`, import.meta.url), "utf8"));
const localizedPath = (base: string, locale: typeof locales[number]) => base + (locale === "en" ? "" : `${locale}/`);

for (const locale of locales) {
  test(`${locale} genuine countdown and checkout choices fit 320px and desktop`, async ({page}) => {
    await page.route("https://**/*", r => r.abort());
    await page.addInitScript(() => localStorage.setItem("linerfm.tt-consent", "denied"));
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.clock.setFixedTime(weekOfferStart - 1000);
    await page.setViewportSize({width:320,height:820});
    await page.route("**/api.github.com/**", r => r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({tag_name:"v2.3.2",assets:[{name:"LinerFM_2.3.2_aarch64.dmg",size:36400000,browser_download_url:"https://example.test/arm.dmg"},{name:"LinerFM_2.3.2_x64.dmg",size:38000000,browser_download_url:"https://example.test/intel.dmg"}]})}));
    await page.goto(localizedPath("/", locale));
    const banner = page.locator("#week-offer");
    const timer = banner.locator("[data-week-offer-countdown]");
    const navTimer=page.locator("[data-nav-countdown]");
    const shortcuts = page.locator("#top [data-checkout-shortcuts]");
    const card = page.locator("#top a.purchase-cta");
    const chooser = shortcuts.locator("[data-checkout-choice]");
    const paypal = shortcuts.locator("[href*='provider=lemon']");
    const buy = page.locator("#top a.purchase-cta");
    await expect(banner).toBeHidden();
    await expect(navTimer).toBeHidden();
    await expect(buy).toContainText(/13[.,]49/);
    await expect(card).toBeVisible();
    await expect(chooser).toBeVisible();
    await expect(paypal).toBeVisible();
    await expect(shortcuts).toHaveAttribute("aria-label", new RegExp(messages(locale).pricing.quickCheckout));
    for (const link of [card,paypal,chooser]) expect(new URL((await link.getAttribute("href"))!).searchParams.has("offer")).toBe(false);
    await page.clock.setFixedTime(weekOfferStart + 62_000);
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect(timer.locator("b")).toHaveText(["06","23","58","58"]);
    await expect(navTimer).toHaveText("06"+messages(locale).pricing.countdownDays+" 23"+messages(locale).pricing.countdownHours);
    await expect(timer).toHaveAttribute("aria-hidden", "true");
    await expect(banner.locator("time")).toHaveAttribute("datetime","2027-01-05T08:00:00.000Z");
    await expect(buy).toContainText(/9[.,]99/);
    for (const width of [320,375,390,1440]) {
      await page.setViewportSize({width,height:900});
      await expect(banner).toBeVisible();
      await expect(timer).toBeVisible();
      await expect(navTimer).toBeVisible();
      // Viewport changes can trigger browser scroll anchoring; verify the top-of-page gap at scroll 0.
      await page.evaluate(()=>scrollTo(0,0));
      await expect.poll(()=>page.evaluate(()=>{const n=document.querySelector(".nav-shell")!.getBoundingClientRect();const r=document.querySelector(".offer-ribbon")!.getBoundingClientRect();return n.y-r.bottom;})).toBeGreaterThanOrEqual(7.5);
      if(width<640)for(const selector of [".nav-purchase",".nav-home",".nav-discord",".nav-download","[data-language-switcher] summary"]){const r=await page.locator(selector).boundingBox();expect(r!.width).toBeGreaterThanOrEqual(43.5);expect(r!.height).toBeGreaterThanOrEqual(43.5);expect(r!.x+r!.width).toBeLessThanOrEqual(width+1);}

      for (const link of [card, paypal, chooser]) {
        expect(new URL((await link.getAttribute("href"))!).searchParams.get("offer")).toBe("week999");
        expect(await link.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1 && r.right<=innerWidth+1;})).toBe(true);
      }
      expect(await timer.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth;})).toBe(true);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
      await expect(card).toHaveAttribute("href",/provider=stripe/);
      expect(new URL((await chooser.getAttribute("href"))!).searchParams.has("provider")).toBe(false);
      if(locale === "en" && (width === 320 || width === 390 || width === 1440)) {
        if (width === 1440) await expect(page.locator("#top .hero-dl a[href='https://example.test/arm.dmg']")).toBeVisible();
        await page.screenshot({path:`/tmp/linerfm-real-countdown-${width}.png`,animations:"disabled"});
        await shortcuts.scrollIntoViewIfNeeded();
        await shortcuts.screenshot({path:`/tmp/linerfm-real-countdown-shortcuts-${width}.png`,animations:"disabled"});
        await page.locator("#pricing .price-card").scrollIntoViewIfNeeded();
        await page.locator("#pricing .price-card").screenshot({path:`/tmp/linerfm-real-countdown-card-${width}.png`,animations:"disabled"});
        await page.evaluate(()=>scrollTo(0,0));
      }
    }
    // Expiration in a tab that's already open restores price and removes offer marker atomically.
    await page.clock.setFixedTime(weekOfferEnd - 1);
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect(timer.locator("b")).toHaveText(["00","00","00","01"]);
    await expect(navTimer).toHaveText("00"+messages(locale).pricing.countdownMinutes+" 01"+messages(locale).pricing.countdownSeconds);
    await page.clock.setFixedTime(weekOfferEnd);
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect(banner).toBeHidden();
    await expect(navTimer).toBeHidden();
    await expect(buy).toContainText(/13[.,]49/);
    for (const link of [card,paypal,chooser]) expect(new URL((await link.getAttribute("href"))!).searchParams.has("offer")).toBe(false);
    // Explicit sunset: no stale Lemon shortcut after its documented retirement date.
    await page.clock.setFixedTime(Date.UTC(2027,2,25));
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect(paypal).toBeHidden();
    await expect(card).toBeVisible();
  });
}

for(const provider of ["stripe","lemon",null]) {
  for(const consent of ["denied","granted"]) {
    test(`${provider ?? "chooser fallback"}: correct route preserves attribution and ${consent} consent`,async({page})=>{
      await page.route("https://**/*", r => r.abort());
      await page.route(CHECKOUT_URL+"**", r => r.fulfill({contentType:"text/html",body:"<h1>Mock provider checkout</h1>"}));
      await page.addInitScript(value=>{
        localStorage.setItem("linerfm.tt-consent",value);
        localStorage.setItem("linerfm.ttclid","test-ad-id");
        sessionStorage.setItem("lfm_src","test-direct-buy");
        sessionStorage.setItem("lfm_sid","abc0123456789");
      }, consent);
      await page.emulateMedia({reducedMotion:"reduce"});
      await page.clock.setFixedTime(weekOfferStart+60000);
      await page.goto("/");
      const button=page.locator(provider=== "stripe" ? "#top a.purchase-cta" : provider=== "lemon" ? "#top [data-checkout-shortcuts] a[data-lemon-shortcut]" : "#top [data-checkout-choice]");
      await expect(button).toBeVisible();
      // Mock only: no Worker request, real payment session or payment action.
      await button.click();
      await expect(page.getByRole("heading",{name:"Mock provider checkout"})).toBeVisible();
      const url=new URL(page.url());
      expect(url.origin+url.pathname).toBe(CHECKOUT_URL);
      expect(url.searchParams.get("provider")).toBe(provider);
      expect(url.searchParams.get("offer")).toBe("week999");
      expect(url.searchParams.get("checkout[custom][src]")).toBe("test-direct-buy");
      expect(url.searchParams.get("checkout[custom][sid]")).toBe("abc0123456789");
      expect(url.searchParams.get("checkout[custom][tt_consent]")).toBe(consent === "granted" ? "1" : null);
      expect(url.searchParams.get("checkout[custom][ttclid]")).toBe(consent === "granted" ? "test-ad-id" : null);
    });
  }
}

test("countdown reaches zero and expires without reloading or a focus event",async({page})=>{
  await page.route("https://**/*", r => r.abort());
  await page.clock.install({time:weekOfferEnd-4_000});
  await page.goto("/");
  const banner = page.locator("#week-offer");
  await expect(banner).toBeVisible();
  await page.clock.fastForward(5_000);
  await expect(banner).toBeHidden();
  const buy=page.locator("#top a.purchase-cta");
  await expect(buy).toContainText("€13.49");
  expect(new URL((await buy.getAttribute("href"))!).searchParams.has("offer")).toBe(false);
});
