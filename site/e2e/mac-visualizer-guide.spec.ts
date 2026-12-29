import { test, expect } from "@playwright/test";
import { CHECKOUT_URL } from "../src/config/links";
import { weekOfferStart, weekOfferEnd } from "../src/lib/week-offer";
const path = "/music-visualizer-mac/";

test.beforeEach(async ({page}) => {
  await page.route("https://**/*", route => route.abort());
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.clock.setFixedTime(weekOfferStart + 60000);
  await page.addInitScript(() => {
    localStorage.setItem("linerfm.tt-consent", "denied");
    sessionStorage.setItem("lfm_src", "hc28_blog_visualizer");
    sessionStorage.setItem("lfm_sid", "testguide0000001");
  });
});

test("Mac guide serves an evergreen, indexable article with responsive real images", async ({page}) => {
  for (const width of [320,390,1440]) {
    await page.setViewportSize({width,height:900});
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang","en");
    await expect(page.locator("main h1")).toHaveCount(1);
    const title = await page.title();
    expect(title).toMatch(/Music Visualizer for Mac/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href",`https://linerfm.xyz${path}`);
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    expect(await page.locator('meta[name="description"]').getAttribute("content")).not.toMatch(/9\.99|13\.49/);
    const schema = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(schema.map(s=>JSON.parse(s)).find(s=>s['@type']==='Article').mainEntityOfPage).toBe(`https://linerfm.xyz${path}`);
    await expect(page.locator('main a[href*="support.apple.com"]')).toHaveCount(2);
    for (const image of await page.locator('main img').all()) {
      await image.scrollIntoViewIfNeeded();
      await expect.poll(()=>image.evaluate((el:HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    if (width!==320) { await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({path:`/tmp/linerfm-mac-guide-${width}.png`,animations:"disabled",fullPage:true}); }
  }
  const buy = page.locator("main a.purchase-cta");
  await expect(buy).toContainText("€9.99");
  const href = new URL((await buy.getAttribute("href"))!);
  expect(href.origin+href.pathname).toBe(CHECKOUT_URL);
  expect(href.searchParams.get("checkout[custom][src]")).toBe("hc28_blog_visualizer");
  expect(href.searchParams.get("checkout[custom][sid]")).toBe("testguide0000001");
  expect(href.searchParams.has("provider")).toBe(false);
  await expect(page.getByRole("link",{name:"Try the 3-minute demo"})).toHaveAttribute("href","/#download");
  await page.clock.setFixedTime(weekOfferEnd);
  await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
  await expect(buy).toContainText("€13.49");
  await expect(buy).not.toContainText("€9.99");
});

test("The guide is discoverable in relevant product guides and localized footer", async ({page}) => {
  for(const entry of ["/live-wallpaper/","/aesthetic-desktop-setup/"]) {
    await page.goto(entry);
    await page.locator(`main a[href="${path}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
  await page.goto("/it/");
  await expect(page.locator(`footer a[href="${path}"]`)).toHaveAttribute("hreflang","en");
});
