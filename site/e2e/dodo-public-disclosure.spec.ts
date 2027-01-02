import { test, expect } from "@playwright/test";
import { CHECKOUT_URL } from "../src/config/links";
import { readFileSync } from "node:fs";
const locales = ["en", "it", "es", "fr", "de"] as const;
const messages = (locale: typeof locales[number]) => JSON.parse(readFileSync(new URL(`../src/i18n/${locale}.json`, import.meta.url), "utf8"));
const withdrawalEnabled = process.env.PUBLIC_DODO_IT_WITHDRAWAL_ENABLED === "1";
const advertised = withdrawalEnabled && process.env.PUBLIC_DODO_CHECKOUT_ADVERTISED === "1";
for (const locale of locales) {
  test(`${locale}: static Dodo labels and withdrawal link are independently gated`, async ({ page }) => {
    await page.route(/https:\/\//, route => route.abort());
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 820 });
    await page.goto(locale === "en" ? "/" : `/${locale}/`);
    const labels = messages(locale);
    const footer = page.locator("footer");
    const withdraw = footer.locator("a[href$='/v1/dodo/withdrawal']");
    const support = footer.locator("a[href='mailto:support@dodopayments.com']");
    const chooser = page.locator("#top [data-checkout-choice]");
    if (withdrawalEnabled) {
      await expect(withdraw).toHaveText(labels.footer.dodoWithdraw);
      await expect(support).toHaveText(labels.footer.dodoSupport);
    } else {
      await expect(withdraw).toHaveCount(0);
      await expect(support).toHaveCount(0);
    }
    await expect(chooser).toContainText(labels.pricing.quickOther);
    await expect(chooser.locator("small")).toHaveText(advertised ? labels.pricing.quickDodo : labels.pricing.quickChoose);
    const href = new URL((await chooser.getAttribute("href"))!);
    expect(href.origin + href.pathname).toBe(CHECKOUT_URL);
    expect(href.searchParams.has("provider")).toBe(false);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(chooser).toBeVisible();
      expect(await chooser.evaluate(el => { const r = el.getBoundingClientRect();return r.left >= -1 && r.right <= innerWidth+1; })).toBe(true);
    }
  });
}
