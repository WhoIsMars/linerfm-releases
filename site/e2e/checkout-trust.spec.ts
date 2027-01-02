import { heroProofCopy } from "../src/lib/hero-proof-copy";
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const locales = ["en", "it", "es", "fr", "de"] as const;
type Locale = typeof locales[number];
const messages = (locale: Locale) => JSON.parse(readFileSync(new URL(`../src/i18n/${locale}.json`, import.meta.url), "utf8"));
const localizedPath = (base: string, locale: Locale, page = "") => base + (locale === "en" ? "" : `${locale}/`) + page;
import { CHECKOUT_URL } from "../src/config/links";
import { weekOfferStart, weekOfferEnd } from "../src/lib/week-offer";

test.beforeEach(async ({ page }) => {
  await page.route("https://**/*", route => route.abort());
  await page.addInitScript(() => localStorage.setItem("linerfm.tt-consent", "denied"));
  await page.clock.setFixedTime(weekOfferStart + 60000);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

for (const locale of locales) {
  test(`${locale}: purchase clarity, email delivery, offer and narrow mobile layout`, async ({ page }) => {
    const copy = messages(locale);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(localizedPath("/", locale));
      const hero = page.locator("#top");
      await expect(hero.locator(".t-lead")).toContainText(heroProofCopy[locale].lead);
      await expect(hero.locator(".t-lead")).toContainText(/Mac.*Windows/);
      const note = hero.locator("[data-checkout-trust]");
      await expect(note).toBeVisible();
      await expect(note).toHaveText(copy.hero.checkoutTrust);
      await expect(hero).not.toContainText(/Stripe|Lemon Squeezy|Dodo/);
      const card = page.locator("#pricing .price-card");
      await expect(card.locator("[data-checkout-trust-detail]")).toHaveText(copy.pricing.checkout);
      await expect(card.locator("[data-checkout-trust-detail]")).toContainText(/PayPal/);
      // Delivery disclosure has been below the primary purchase card since #85.
      const delivery = page.locator("#pricing [data-license-delivery]");
      await expect(delivery).toBeVisible();
      await expect(delivery).toHaveText(copy.pricing.gift);
      await expect(hero.locator("a.purchase-cta")).toContainText(/9[.,]99/);
      await expect(card.locator("[data-week-offer-detail]")).toBeVisible();
      await expect(card.locator("[data-week-offer-detail] s")).toHaveText(/13[.,]49/);
      // A regular-price snippet must not imply a promotion price outside its dates.
      // Keep indexing and social preview copy evergreen; the actual price remains explicit in Buy.
      const desc = page.locator('meta[name="description"]');
      await expect(desc).toHaveAttribute("content", copy.meta.description);
      expect(copy.meta.description).toMatch(/Mac.*Windows/);
      expect(copy.meta.description).not.toMatch(/3.?[ -]?[Mm]|demo/i);
      expect(copy.meta.description).toContain({en:"Pay once",it:"Pagamento una tantum",es:"Pago único",fr:"Paiement unique",de:"Einmalzahlung"}[locale]);
      expect(copy.meta.description).not.toMatch(/(?:13[.,]49|9[.,]99)/);
      expect(copy.meta.description.length).toBeLessThanOrEqual(165);
      await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", copy.meta.description);
      if (locale === "en") {
        const conciseTitle = "LinerFM: Spotify widget and live lyrics for Mac and Windows";
        await expect(page).toHaveTitle(conciseTitle);
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", conciseTitle);
        await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute("content", conciseTitle);
      }
      const buy = new URL((await hero.locator("a.purchase-cta").getAttribute("href"))!);
      expect(buy.origin + buy.pathname).toBe(CHECKOUT_URL);
      expect(buy.searchParams.get("provider")).toBe("stripe");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await expect(page.locator("#download [data-checkout-trust]")).toHaveText(copy.hero.checkoutTrust);
      if (width === 390 && locale === "en") {
        await page.locator("#pricing .price-card").scrollIntoViewIfNeeded();
        await card.screenshot({path:"/tmp/linerfm-checkout-trust-card-390.png",animations:"disabled"});
        await hero.scrollIntoViewIfNeeded();
        await page.screenshot({path:"/tmp/linerfm-checkout-trust-home-390.png",animations:"disabled"});
      }
    }
    await page.goto(localizedPath("/", locale, "windows/"));
    await expect(page.locator("[data-checkout-trust]")).toHaveText(copy.hero.checkoutTrust);
    await expect(page.locator("main a.purchase-cta").first()).toContainText(/9[.,]99/);
    await page.clock.setFixedTime(weekOfferEnd);
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect(page.locator("main a.purchase-cta").first()).toContainText(/13[.,]49/);
    await expect(page.locator("[data-checkout-trust]")).toHaveText(copy.hero.checkoutTrust);
  });
}
for (const path of ["/lyrics/","/live-wallpaper/","/vs/rainmeter/"]) {
  test(`${path}: direct card checkout preserves a visible payment-method choice`, async ({page}) => {
    await page.setViewportSize({width:390,height:844});
    await page.goto(path);
    await expect(page.locator("[data-checkout-trust]")).toHaveText(messages("en").hero.checkoutTrust);
    const buy = new URL((await page.locator("main a.purchase-cta").first().getAttribute("href"))!);
    expect(buy.origin + buy.pathname).toBe(CHECKOUT_URL);
    expect(buy.searchParams.get("provider")).toBe("stripe");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    // The feature/comparison line intentionally includes the price; the existing
    // promotion script must replace both 13.49 and the regular-dollar estimate.
    const pricedNote = page.getByText(/^Mac & Windows · No account · No subscription ·/);
    await expect(pricedNote).toHaveText("Mac & Windows · No account · No subscription · €9.99 once");
    await expect(page.locator("main a.purchase-cta").first()).toContainText("€9.99");
    await page.clock.setFixedTime(weekOfferEnd);
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect(pricedNote).toHaveText("Mac & Windows · No account · No subscription · €13.49 once (about $15)");
    await expect(page.locator("main a.purchase-cta").first()).toContainText("€13.49");
  });
}
