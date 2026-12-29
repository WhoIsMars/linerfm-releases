import { test, expect } from "@playwright/test";
import { MS_STORE_URL, X_URL, INSTAGRAM_URL, TIKTOK_URL, YOUTUBE_URL } from "../src/config/links";

for (const locale of ["en", "it", "es", "fr", "de"]) {
  test(`${locale}: brand identity, visible FAQs, Store route and one-time offer stay aligned`, async ({ page }) => {
    await page.route("https://**/*", route => route.abort());
    await page.addInitScript(() => localStorage.setItem("linerfm.tt-consent", "denied"));
    await page.clock.setFixedTime(new Date("2026-12-29T13:00:00Z"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(locale === "en" ? "/" : `/${locale}/`);
    const data = async () => page.locator('script[type="application/ld+json"]').evaluateAll(nodes => nodes.map(n => JSON.parse(n.textContent || "{}")));
    await expect.poll(async () => (await data()).find(d => d["@type"] === "SoftwareApplication").offers.price).toBe("9.99");
    const ld = await data();
    const org = ld.find(d => d["@type"] === "Organization");
    const app = ld.find(d => d["@type"] === "SoftwareApplication");
    const faq = ld.find(d => d["@type"] === "FAQPage");
    expect(org.sameAs).toEqual([X_URL, INSTAGRAM_URL, TIKTOK_URL, YOUTUBE_URL]);
    expect(app.publisher["@id"]).toBe(org["@id"]);
    expect(faq.inLanguage).toBe(locale);
    expect(faq.mainEntity).toHaveLength(10);
    const questions = await page.locator("#faq details summary").allTextContents();
    for (const [i, q] of faq.mainEntity.entries()) expect(questions[i]).toContain(q.name);
    const warning = page.locator("#faq-warning-windows");
    await warning.locator("summary").click();
    const store = warning.locator("a[data-faq-store]");
    await expect(store).toBeVisible();
    await expect(store).toHaveAttribute("href", MS_STORE_URL);
    await expect(page.locator("#top a.purchase-cta")).toHaveClass(/btn-primary/);
  });
}
