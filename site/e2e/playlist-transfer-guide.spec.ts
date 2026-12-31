import { test, expect } from "@playwright/test";

for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 667 }]) {
  test(`playlist transfer guide is useful and truthful at ${viewport.width}px`, async ({ page }) => {
    await page.route("https://**/*", route => route.abort());
    await page.addInitScript(() => localStorage.setItem("linerfm.tt-consent", "denied"));
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/playlist-transfer/");
    await expect(page.locator("head link[rel=canonical]")).toHaveAttribute("href", "https://linerfm.xyz/playlist-transfer/");
    const guide = page.getByRole("region", { name: "How to transfer a playlist to another music service" });
    await expect(guide).toBeVisible();
    await expect(guide.getByRole("listitem")).toHaveCount(4);
    await expect(guide).toContainText("13 of 13 songs found, 13 added");
    await expect(guide).toContainText("one actual test");
    await expect(guide).toContainText("not continuous background sync");
    await expect(guide.getByRole("link", { name: "Windows compatibility and installation" })).toHaveAttribute("href", "/windows/");
    await expect(page.locator("video[src='/video/clip-playlist-transfer.mp4']")).toHaveAttribute("width", "1140");
    await expect(page.locator("video[src='/video/clip-playlist-transfer.mp4']")).toHaveAttribute("height", "840");
    const faq = (await page.locator("script[type='application/ld+json']").evaluateAll(nodes => nodes.map(n => JSON.parse(n.textContent || "{}")))).find(d => d["@type"] === "FAQPage");
    expect(faq.mainEntity).toHaveLength(7);
    for (const q of faq.mainEntity) await expect(page.getByText(q.acceptedAnswer.text, { exact: true })).toBeVisible();
    expect(await page.locator("head meta[name=description]").getAttribute("content")).not.toMatch(/€|9\.99|13\.49/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    await page.goto("/");
    await expect(page.locator("footer a[href='/playlist-transfer/']")).toBeVisible();
    await expect(page.locator("#ai-playlists a[href='/playlist-transfer/']")).toHaveCount(1);
  });
}
