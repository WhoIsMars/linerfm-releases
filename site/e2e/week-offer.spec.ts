import { test, expect } from "@playwright/test";

const start = Date.parse("2026-12-29T08:00:00Z");
const end = start + 7 * 86400000;
for (const path of ["/", "/fr/", "/de/", "/it/", "/es/", "/windows/", "/lyrics/", "/vs/rainmeter/"]) {
  test("weekly price and expiry on " + path, async ({page}) => {
    await page.route("https://**/*", route => route.abort());
    await page.setViewportSize({width: 390, height: 844});
    await page.clock.setFixedTime(start);
    await page.goto(path);
    const banner = page.locator("#week-offer");
    await expect(banner.locator("s")).toHaveText(/13[.,]49/);
    await expect(banner).toContainText(/9[.,]99/);
    await expect(page.locator("main")).toContainText(/9[.,]99/);
    await expect(page.locator("main")).not.toContainText(/13[.,]49|about \$15/);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const ld = page.locator('script[type="application/ld+json"]').first();
    expect(JSON.parse((await ld.textContent())!).offers.price).toBe("9.99");
    await page.clock.setFixedTime(end);
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect(banner).toBeHidden();
    await expect(page.locator("main")).toContainText(/13[.,]49/);
    await expect(page.locator("main")).not.toContainText(/€9\.99|9,99 €/);
  });
}
