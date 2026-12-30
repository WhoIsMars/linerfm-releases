import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const locales = ["en", "it", "es", "fr", "de"] as const;
import { weekOfferStart } from "../src/lib/week-offer";

for (const locale of locales) {
  test(`${locale}: optional payment help is accessible beside alternatives`, async ({ page }) => {
    await page.route("https://**/*", route => route.abort());
    await page.route(/\.(mp4|webm)(?:\?|$)/, route => route.abort());
    await page.addInitScript(() => {
      localStorage.setItem("linerfm.tt-consent", "denied");
      localStorage.setItem("linerfm.heycatch-consent-v1", "denied");
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.setFixedTime(weekOfferStart + 60000);
    const copy = JSON.parse(readFileSync(new URL(`../src/i18n/${locale}.json`, import.meta.url), "utf8")).pricing;
    await page.goto(locale === "en" ? "/" : `/${locale}/`);
    const groups = page.locator("[data-checkout-shortcuts]");
    expect(await groups.count()).toBeGreaterThanOrEqual(2);
    for (const width of [320, 375, 390, 1440]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      for (const group of await groups.all()) {
        const help = group.getByRole("link", { name: copy.quickPaymentHelp });
        const other = group.locator("[data-checkout-choice]");
        await expect(help).toBeVisible();
        await expect(other).toBeVisible();
        const href = new URL((await help.getAttribute("href"))!);
        expect(href.protocol).toBe("mailto:");
        expect(href.pathname).toBe("hello@linerfm.xyz");
        expect(href.searchParams.get("subject")).toBe(copy.quickPaymentHelpSubject);
        expect(href.searchParams.get("body")).toBe(copy.quickPaymentHelpBody);
        expect(await help.getAttribute("data-direct-checkout")).toBeNull();
        await help.scrollIntoViewIfNeeded();
        const r = (await help.boundingBox())!;
        const previous = (await other.boundingBox())!;
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x + r.width).toBeLessThanOrEqual(width + 1);
        expect(r.height).toBeGreaterThanOrEqual(31.5);
        expect(r.y).toBeGreaterThanOrEqual(previous.y + previous.height - 1);
        expect(r.y - previous.y - previous.height).toBeLessThan(42);
        await help.focus();
        await expect(help).toBeFocused();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await expect(page.locator("#top a.purchase-cta")).toBeVisible();
      await expect(page.locator("header a.nav-purchase")).toBeVisible();
    }
  });
}
