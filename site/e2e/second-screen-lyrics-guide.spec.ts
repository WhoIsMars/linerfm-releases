import { test, expect } from "@playwright/test";

for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 667 }]) {
  test(`lyrics canonical has a source-accurate multi-display guide at ${viewport.width}px`, async ({ page }) => {
    await page.route("https://**/*", route => route.abort());
    await page.addInitScript(() => localStorage.setItem("linerfm.tt-consent", "denied"));
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/lyrics/");
    await expect(page.locator("head link[rel=canonical]")).toHaveAttribute("href", "https://linerfm.xyz/lyrics/");
    const guide = page.getByRole("region", { name: "How to show lyrics on a second monitor" });
    await expect(guide).toBeVisible();
    await expect(guide.getByRole("listitem")).toHaveCount(3);
    await expect(guide).toContainText("Appearance → Desktop");
    await expect(guide).toContainText("Show on this screen");
    await expect(guide).toContainText("Lyrics style, position and color");
    await expect(guide).toContainText("behind your app windows");
    await expect(guide.getByRole("link", { name: "Windows compatibility guide" })).toHaveAttribute("href", "/windows/");
    await expect(guide.getByRole("link", { name: "live wallpaper setup guide" })).toHaveAttribute("href", "/live-wallpaper/");
    await expect(guide.getByRole("link", { name: "2.3.4 walkthrough" })).toHaveAttribute("href", "https://youtu.be/Ynu_Lmq8njI");
    expect(await page.locator("meta[name=description]").getAttribute("content")).not.toMatch(/€|9\.99|13\.49/);
    const ld = await page.locator('script[type="application/ld+json"]').evaluateAll(nodes => nodes.map(n => JSON.parse(n.textContent || "{}")));
    const faq = ld.find(d => d["@type"] === "FAQPage");
    const display = faq.mainEntity.find((q: { name: string }) => q.name === "Can I show Spotify lyrics on a second monitor?");
    await expect(page.getByText(display.acceptedAnswer.text, { exact: true })).toBeVisible();
    const price = faq.mainEntity.find((q: { name: string }) => q.name === "How much is it?");
    expect(price.acceptedAnswer.text).not.toMatch(/€|9\.99|13\.49/);
    await expect(page.getByText(price.acceptedAnswer.text, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  });
}
