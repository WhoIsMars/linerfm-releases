import { test, expect } from "@playwright/test";

for (const width of [320, 390, 1280]) {
  test("price and buy links at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.clock.setFixedTime(new Date("2026-12-28T12:00:00Z")); // Regular price before the offer.
    await page.goto("/");
    const card = page.locator(".price-card");
    await card.scrollIntoViewIfNeeded();
    await expect(card).toContainText("€13.49");
    const links = page.locator('a[href*="linerfm-license.piccoletto.workers.dev/buy"]');
    expect(await links.count()).toBeGreaterThanOrEqual(5);
    for (const link of await links.all()) {
      const url = new URL((await link.getAttribute("href"))!);
      expect(url.origin + url.pathname).toBe("https://linerfm-license.piccoletto.workers.dev/buy");
      expect(url.searchParams.has("provider")).toBe(false);
    }
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}
