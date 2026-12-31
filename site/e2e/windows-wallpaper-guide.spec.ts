import { test, expect } from "@playwright/test";

for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 667 }]) {
  test(`wallpaper canonical retains the practical Windows guide at ${viewport.width}px`, async ({ page }) => {
    await page.route("https://**/*", route => route.abort());
    await page.addInitScript(() => localStorage.setItem("linerfm.tt-consent", "denied"));
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/live-wallpaper/");
    await expect(page.locator("head link[rel=canonical]")).toHaveAttribute("href", "https://linerfm.xyz/live-wallpaper/");
    const guide = page.getByRole("region", { name: "How to make your Windows wallpaper follow music" });
    await expect(guide).toBeVisible();
    await expect(guide.getByRole("listitem")).toHaveCount(3);
    await expect(guide).toContainText("Desktop background");
    await expect(guide).toContainText("Show on this screen");
    await expect(guide.getByRole("link", { name: "Windows compatibility and installation guide" })).toHaveAttribute("href", "/windows/");
    await expect(guide.getByRole("link", { name: "LinerFM 2.3.4 walkthrough" })).toHaveAttribute("href", "https://youtu.be/Ynu_Lmq8njI");
    const description = await page.locator("head meta[name=description]").getAttribute("content");
    expect(description).not.toMatch(/€|9\.99|13\.49/);
    const ld = await page.locator("script[type=\"application/ld+json\"]").evaluateAll(nodes => nodes.map(n => JSON.parse(n.textContent || "{}")));
    const faq = ld.find(d => d["@type"] === "FAQPage");
    const price = faq.mainEntity.find((q: { name: string }) => q.name === "How much is it?");
    expect(price.acceptedAnswer.text).not.toMatch(/€|9\.99|13\.49/);
    await expect(page.getByText(price.acceptedAnswer.text, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  });
}
