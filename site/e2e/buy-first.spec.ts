import { test, expect } from "@playwright/test";
import { CHECKOUT_URL } from "../src/config/links";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const languages = [
  ["","€13.49","ONE-TIME PAYMENT"],["it/","13,49 €","PAGAMENTO UNA TANTUM"],["es/","13,49 €","PAGO ÚNICO"],["fr/","13,49 €","PAIEMENT UNIQUE"],["de/","13,49 €","EINMALZAHLUNG"],
] as const;
test.beforeEach(async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");sessionStorage.setItem("lfm_src","deploycheck-buy-first");});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.route("https://**/*",route=>route.abort());
});
for (const [locale,price,once] of languages) {
  test("one-time price and first Buy on desktop and phone "+locale, async({browser})=>{
    for(const viewport of [{width:1440,height:900},{width:390,height:844}]) {
      const mobile=viewport.width<500;
      const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,userAgent:mobile?PHONE:undefined});
      const page=await ctx.newPage();
      await page.clock.setFixedTime(new Date("2026-12-28T12:00:00Z")); // Regular price before the offer.
      await page.addInitScript(()=>localStorage.setItem("linerfm.tt-consent","denied"));
      await page.emulateMedia({reducedMotion:"reduce"});
      await page.route("https://**/*",route=>route.abort());
      await page.goto("/"+locale);
      const hero=page.locator("#top");
      const buy=hero.locator("a.purchase-cta");
      if (mobile) {
        await expect(page.locator("header a.nav-purchase")).toBeInViewport({ratio:1});
        await expect(buy).toBeVisible();
      } else await expect(buy).toBeInViewport({ratio:1});
      await expect(buy).toHaveClass(/btn-primary/);
      await expect(buy).toContainText(price);
      await expect(buy).toContainText(once);
      const controls=hero.locator(".hero-cta");
      await expect(controls.locator("a.btn-ghost:visible").first()).toBeVisible();
      expect(await buy.evaluate(e=>e.getBoundingClientRect().right)).toBeLessThanOrEqual(viewport.width+1);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
      const bundle=hero.locator("[data-license-value]");
      await expect(bundle.locator(".license-counts b")).toHaveText(["34","10","16","10"]);
      await expect(bundle.locator(".license-groups img")).toHaveCount(4);
      if(!mobile) await expect(bundle.getByRole("heading")).toBeInViewport();
      await expect(hero.locator("video")).toHaveCount(1);
      if(locale==="") await page.screenshot({path:"/tmp/linerfm-buy-first-"+(mobile?"mobile":"desktop")+".png",animations:"disabled"});
      await ctx.close();
    }
  });
  test("Windows landing retains Store while making payment explicit "+locale,async({page})=>{
    await page.goto("/"+locale+"windows/");
    const hero=page.locator("main section").first();
    await expect(hero.locator("a.purchase-cta")).toContainText(once);
    await expect(hero.locator("a[href*='apps.microsoft.com']")).toBeVisible();
    await expect(page.locator("main [data-license-value] .license-counts b")).toHaveText(["34","10","16","10"]);
  });
}
test("every search landing has primary purchase, secondary downloads and value proof",async({page})=>{
 for(const path of ["lyrics","now-playing-widget","live-wallpaper","screensaver","notch","aesthetic-desktop-setup","vs/rainmeter","vs/ibaila","vs/notchnook"]) {
   await page.goto("/"+path+"/");
   const hero=page.locator("main section").first();
   await expect(hero.locator("a.purchase-cta")).toContainText("ONE-TIME PAYMENT");
   await expect(hero.locator("[data-license-value]")).toContainText("AI playlists & scenes");
   await expect(hero.locator("video")).toHaveCount(1);
 }
});
test("Buy click preserves checkout URL and campaign attribution, before payment",async({page})=>{
 await page.route(CHECKOUT_URL+"**",route=>route.fulfill({contentType:"text/html",body:"<h1>Checkout choice (test)</h1>"}));
 await page.goto("/");
 const buy=page.locator("#top a.purchase-cta");
 await expect(buy).toHaveAttribute("href",/checkout/);
 await buy.click();
 await expect(page.getByRole("heading",{name:"Checkout choice (test)"})).toBeVisible();
 const u=new URL(page.url());
 expect(u.origin+u.pathname).toBe(CHECKOUT_URL);
 expect(u.searchParams.get("checkout[custom][src]")).toBe("deploycheck-buy-first");
 expect(u.searchParams.get("provider")).toBe("stripe");
});
test("real media feature links reveal corresponding interactive demo",async({page})=>{
 await page.goto("/");
 const link=page.locator("#top [data-license-value] a[href='#ai-playlists']");
 await link.click();
 await expect(page.locator("#ai-playlists")).toBeVisible();
 await expect(page.locator("#ai-playlists video")).toBeInViewport({ratio:.1});
});
