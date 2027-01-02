import { test, expect } from "@playwright/test";

test("Windows activation instructions and FAQ match in all five languages", async ({ page }) => {
  await page.route("https://**", r => r.abort());
  for (const prefix of ["", "/it", "/fr", "/es", "/de"]) {
    await page.setViewportSize({ width: prefix ? 375 : 1280, height: 800 });
    await page.goto(prefix + "/windows/", { waitUntil: "domcontentloaded" });
    const main = page.locator("main");
    expect(await main.locator("section").first().innerText()).not.toMatch(/3.min/i);
    const steps = main.locator("ol li");
    expect(await steps.count()).toBe(3);
    expect(await steps.nth(1).innerText()).toMatch(/licen[csz]|lizenz/i);
    expect(await main.innerText()).toContain("Miniplayer");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const faq = await page.locator('script[type="application/ld+json"]').evaluateAll(nodes =>
      nodes.map(n => JSON.parse(n.textContent!)).find(d => d["@type"] === "FAQPage"));
    expect(faq.mainEntity.map((q: any) => q.acceptedAnswer.text)).toEqual(await main.locator("dd").allTextContents());
    expect(await main.locator("dl").innerText()).not.toMatch(/3.min/i);
  }
});
