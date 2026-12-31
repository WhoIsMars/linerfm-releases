import { test, expect } from "@playwright/test";
import { weekOfferStart, weekOfferEnd } from "../src/lib/week-offer";
import { MS_STORE_URL } from "../src/config/links";

const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const RELEASE = {tag_name:"v2.3.2",assets:[
  {name:"LinerFM_2.3.2_aarch64.dmg",size:36400000,browser_download_url:"https://example.test/arm.dmg"},
  {name:"LinerFM_2.3.2_x64.dmg",size:38000000,browser_download_url:"https://example.test/intel.dmg"},
  {name:"LinerFM_2.3.2_x64-setup.exe",size:32000000,browser_download_url:"https://example.test/setup.exe"}
]};
for(const lang of ["", "it/", "de/", "fr/", "es/"]) {
  test("promo fits on phones and desktop " + lang, async ({browser}) => {
    for(const width of [320,375,390,1440]) {
      const phone = width < 500;
      const context = await browser.newContext({viewport:{width,height:phone?812:900},isMobile:phone,hasTouch:phone,userAgent:phone?PHONE:undefined,reducedMotion:"reduce"});
      const page = await context.newPage();
      await page.addInitScript(()=>localStorage.setItem("linerfm.tt-consent","denied"));
      await page.route("https://**/*", route=>route.abort());
      await page.route("**/api.github.com/**", r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify(RELEASE)}));
      await page.clock.setFixedTime(weekOfferStart+60000);
      await page.goto("/"+lang);
      await expect(page.locator("#week-offer")).toBeVisible();
      await expect(page.locator("#week-offer strong")).toContainText(/9[.,]99/);
      await expect(page.locator("#week-offer .offer-badge")).toHaveText("−26%");
      const nav = page.locator("a.nav-purchase");
      const current = page.locator("#top a.purchase-cta");
      await expect(nav).toContainText(/9[.,]99/);
      await expect(nav.locator("s")).toBeVisible();
      await expect(nav.locator("s")).toHaveCSS("text-decoration-line","line-through");
      await expect(nav).toBeInViewport({ratio:1});
      await expect(current).toContainText(/9[.,]99/);
      for(const locator of [page.locator("#week-offer .offer-ribbon"),page.locator("header nav"),nav,current]) {
        expect(await locator.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1;}),lang+" "+width).toBe(true);
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
      // Reduced motion is respected even with the opening promotional ribbon visible.
      await expect(page.locator("#week-offer .offer-ribbon")).toHaveCSS("animation-name","none");
      if(!lang&&(width===375||width===1440)) {
        if(!phone) await expect(page.locator("#top .hero-dl a[href='https://example.test/arm.dmg']")).toBeVisible();
        await page.screenshot({path:`/tmp/linerfm-promo-${width}.png`,animations:"disabled"});
        await page.locator("#pricing .price-card").scrollIntoViewIfNeeded();
        await page.locator("#pricing .price-card").screenshot({path:`/tmp/linerfm-promo-card-${width}.png`,animations:"disabled"});
      }
      await page.clock.setFixedTime(weekOfferEnd);
      await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
      await expect(nav.locator("s")).toBeHidden();
      await expect(nav).toContainText(/13[.,]49/);
      await expect(page.locator("#week-offer")).toBeHidden();
      await context.close();
    }
  });
}

test("late download hint shows actual promotional price and restores after expiry",async({browser})=>{
  const context = await browser.newContext({viewport:{width:1280,height:800},userAgent:WIN});
  const page=await context.newPage();
  await page.route("https://**/*", r=>r.abort());
  await page.route("**/api.github.com/**", r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify(RELEASE)}));
  await context.route(MS_STORE_URL,r=>r.fulfill({status:200,body:""}));
  await page.clock.setFixedTime(weekOfferStart+60000);
  await page.goto("/windows/");
  // Wait for the React island to hydrate and click its Store download link. No real purchase request.
  const store=page.locator("main section").first().getByRole("link",{name:/Try the 3-minute demo · Windows/});
  await store.click();
  const hint=page.locator("main [data-offer-managed] a.lemonsqueezy-button");
  await expect(hint).toContainText("€9.99");
  expect(new URL((await hint.getAttribute("href"))!).searchParams.get("provider")).toBe("stripe");
  const hintChoice=page.locator("main [data-offer-managed] a[data-checkout-choice]");await expect(hintChoice).toBeVisible();expect(new URL((await hintChoice.getAttribute("href"))!).searchParams.has("provider")).toBe(false);expect(new URL((await hintChoice.getAttribute("href"))!).searchParams.get("offer")).toBe("week999");
  await expect(hint.locator("s")).toHaveText("€13.49");
  await page.clock.setFixedTime(weekOfferEnd);
  await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
  await expect(hint).toHaveText("Buy LinerFM · €13.49");
  await expect(hint.locator("s")).toHaveCount(0);
  expect(new URL((await hintChoice.getAttribute("href"))!).searchParams.has("offer")).toBe(false);
  await context.close();
});

test("opening motion is finite and only applies during promotion",async({page})=>{
  await page.route("https://**/*",r=>r.abort());
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.clock.setFixedTime(weekOfferStart+60000);
  await page.goto("/");
  const ribbon=page.locator("#week-offer .offer-ribbon");
  await expect(ribbon).toHaveCSS("animation-name","offer-enter");
  await expect(ribbon).toHaveCSS("animation-iteration-count","1");
  await expect(ribbon).toHaveCSS("animation-duration","0.48s");
});

for(const path of ["/privacy/","/changelog/","/thanks/"]) {
  test("secondary pages show current Buy price without intrusive banner " + path,async({page})=>{
    await page.route("https://**/*",r=>r.abort());
    await page.clock.setFixedTime(weekOfferStart+60000);
    await page.goto(path);
    await expect(page.locator("#week-offer")).toHaveCount(0);
    const nav=page.locator("a.nav-purchase");
    await expect(nav).toContainText("€9.99");
    await expect(nav.locator("s")).toBeVisible();
    await page.clock.setFixedTime(weekOfferEnd);
    await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
    await expect(nav).toContainText("€13.49");
    await expect(nav.locator("s")).toBeHidden();
  });
}
