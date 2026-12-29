import { test, expect } from "@playwright/test";
import { weekOfferStart, weekOfferEnd } from "../src/lib/week-offer";
import { MS_STORE_URL, X_URL, INSTAGRAM_URL, TIKTOK_URL, YOUTUBE_URL } from "../src/config/links";

for (const locale of ["en", "it", "es", "fr", "de"]) {
  test(`${locale}: brand identity, visible FAQs, Store route and one-time offer stay aligned`, async ({ page }) => {
    await page.route("https://**/*", route => route.abort());
    await page.addInitScript(() => localStorage.setItem("linerfm.tt-consent", "denied"));
    await page.clock.setFixedTime(weekOfferStart + 60000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(locale === "en" ? "/" : `/${locale}/`);
    const data = async () => page.locator('script[type="application/ld+json"]').evaluateAll(nodes => nodes.map(n => JSON.parse(n.textContent || "{}")));
    await expect.poll(async () => (await data()).find(d => d["@type"] === "SoftwareApplication").offers.price).toBe("9.99");
    const ld = await data();
    for (const type of ["Organization", "SoftwareApplication", "FAQPage"]) expect(ld.filter(d=>d["@type"]===type)).toHaveLength(1);
    const org = ld.find(d => d["@type"] === "Organization");
    const app = ld.find(d => d["@type"] === "SoftwareApplication");
    const faq = ld.find(d => d["@type"] === "FAQPage");
    expect(org.sameAs).toEqual([X_URL, INSTAGRAM_URL, TIKTOK_URL, YOUTUBE_URL]);
    expect(org.logo).toBe("https://linerfm.xyz/icon-512.png");
    for(const url of org.sameAs) expect(await page.locator(`a[href="${url}"]`).count()).toBeGreaterThan(0);
    expect(app.publisher["@id"]).toBe(org["@id"]);
    expect(faq.inLanguage).toBe(locale);
    expect(faq.mainEntity).toHaveLength(10);
    const questions = await page.locator("#faq details summary").allTextContents();
    const answers = await page.locator("#faq details > p").allTextContents();
    for (const [i, q] of faq.mainEntity.entries()) {
      expect(questions[i]).toContain(q.name);
      expect(answers[i]).toContain(q.acceptedAnswer.text);
    }
    const trial = faq.mainEntity.find((q:{acceptedAnswer:{text:string}})=>/9[.,]99/.test(q.acceptedAnswer.text));
    expect(trial).toBeTruthy();
    const warning = page.locator("#faq-warning-windows");
    await warning.locator("summary").click();
    const store = warning.locator("a[data-faq-store]");
    await expect(store).toBeVisible();
    await expect(store).toHaveAttribute("href", MS_STORE_URL);
    await expect(page.locator("#top a.purchase-cta")).toHaveClass(/btn-primary/);
    await expect(page.locator("#top a.purchase-cta")).toContainText(/9[.,]99/);
    await page.clock.setFixedTime(weekOfferEnd);
    await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
    const regular = await data();
    expect(regular.find(d=>d["@type"] === "SoftwareApplication").offers.price).toBe("13.49");
    const regularFaq = regular.find(d=>d["@type"] === "FAQPage");
    expect(regularFaq.mainEntity.some((q:{acceptedAnswer:{text:string}})=>/13[.,]49/.test(q.acceptedAnswer.text))).toBe(true);
    expect(regularFaq.mainEntity.every((q:{acceptedAnswer:{text:string}})=>!/9[.,]99/.test(q.acceptedAnswer.text))).toBe(true);
    await expect(page.locator("#top a.purchase-cta s")).toBeHidden();
  });
}

for(const path of ["/windows/","/it/windows/","/vs/rainmeter/","/lyrics/"]) {
  test(`${path}: product schema and relevant FAQs are unique`,async({page})=>{
    await page.route("https://**/*",route=>route.abort());
    await page.clock.setFixedTime(weekOfferStart+60000);
    await page.goto(path);
    const data=await page.locator('script[type="application/ld+json"]').evaluateAll(nodes=>nodes.map(n=>JSON.parse(n.textContent||"{}")));
    expect(data.filter(d=>d["@type"]==="Organization")).toHaveLength(1);
    expect(data.filter(d=>d["@type"]==="SoftwareApplication")).toHaveLength(1);
    expect(data.filter(d=>d["@type"]==="FAQPage").length).toBeLessThanOrEqual(1);
    await expect.poll(async()=>await page.locator('script[type="application/ld+json"]').evaluateAll(nodes=>nodes.map(n=>JSON.parse(n.textContent||"{}"))).then(all=>all.find(d=>d['@type']==='SoftwareApplication').offers.price)).toBe('9.99');
  });
}
for(const path of ["/privacy/","/eula/","/changelog/","/thanks/"]) {
  test(`${path}: brand identity without misleading product-price schema`,async({page})=>{
    await page.route("https://**/*",route=>route.abort());
    await page.clock.setFixedTime(weekOfferStart+60000);
    await page.goto(path);
    const data=await page.locator('script[type="application/ld+json"]').evaluateAll(nodes=>nodes.map(n=>JSON.parse(n.textContent||"{}")));
    expect(data.filter(d=>d['@type']==='SoftwareApplication')).toHaveLength(0);
    expect(data.filter(d=>d['@type']==='Organization')).toHaveLength(1);
    await expect(page.locator('a.nav-purchase')).toContainText('€9.99');
  });
}
