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
    const detail = page.locator("[data-week-offer-detail]");
    if (path === "/" || /^\/(fr|de|it|es)\/$/.test(path)) {
      await expect(detail).toBeVisible();
      await expect(detail.locator("s")).toHaveText(/13[.,]49/);
      await expect(detail.locator("[data-week-offer-deadline]")).toHaveText((await banner.locator("[data-week-offer-source]").textContent())!.trim());
      await expect(page.locator("#pricing a.lemonsqueezy-button")).toContainText(/9[.,]99/);
    }
    const mainWithoutAnchor = await page.locator("main").evaluate(el => {
      const clone = el.cloneNode(true) as HTMLElement;
      clone.querySelectorAll("[data-week-offer-detail],[data-offer-regular]").forEach(detail => detail.remove());
      return clone.textContent;
    });
    expect(mainWithoutAnchor).not.toMatch(/13[.,]49|about \$15/);
    const oldPrices = page.locator("[data-offer-regular]");
    expect(await oldPrices.count()).toBeGreaterThanOrEqual(2);
    for (const old of await oldPrices.all()) {
      await expect(old).toBeVisible();
      await expect(old).toHaveText(/13[.,]49/);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const ld = page.locator('script[type="application/ld+json"]').first();
    expect(JSON.parse((await ld.textContent())!).offers.price).toBe("9.99");
    await page.clock.setFixedTime(end);
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect(banner).toBeHidden();
    if (await detail.count()) await expect(detail).toBeHidden();
    for (const old of await oldPrices.all()) { await expect(old).toBeHidden(); await expect(old).toHaveText(""); }
    await expect(page.locator("main")).toContainText(/13[.,]49/);
    await expect(page.locator("main")).not.toContainText(/€9\.99|9,99 €/);
  });
}
