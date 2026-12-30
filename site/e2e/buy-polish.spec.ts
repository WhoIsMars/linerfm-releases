import {test, expect} from "@playwright/test";
const PHONE="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
test.beforeEach(async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
  await page.route("https://**/*",route=>route.abort());
});
for(const width of [320,390,414]) {
  test("mobile video first and readable toolbar at "+width,async({browser})=>{
    const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,userAgent:PHONE});
    const page=await ctx.newPage();
    await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.route("https://**/*",route=>route.abort());
    for(const loc of ["","it/","de/","es/","fr/"]) {
      await page.goto("/"+loc);
      const vid=page.locator("#top .hero-preview");
      const copy=page.locator("#top [data-hero-copy]");
      expect((await vid.boundingBox())!.y).toBeLessThan((await copy.boundingBox())!.y);
      expect((await vid.boundingBox())!.width).toBeGreaterThanOrEqual(width*.78);
      expect((await vid.boundingBox())!.width).toBeLessThanOrEqual(width*.90);
      await expect(page.locator("header a.nav-purchase")).toBeInViewport({ratio:1});
      await expect(page.locator("#top a.purchase-cta")).toBeVisible();
      await expect(page.locator("header a[data-discord='nav']")).toBeInViewport({ratio:1});
      expect((await page.locator("header a[data-discord='nav']").boundingBox())!.width).toBeGreaterThanOrEqual(44);
      const buyBox=(await page.locator("#top a.purchase-cta").boundingBox())!;
      expect(buyBox.y).toBeLessThan(width*2.7); // immediately after video & compact copy; sticky Buy is always accessible.

      const heroDownload=page.locator("#top .hero-cta a.phone-only");
      const alignment=await heroDownload.evaluate(e=>{ const cs=getComputedStyle(e); return [cs.display,cs.alignItems,cs.justifyContent,cs.textAlign]; });
      expect(alignment).toEqual(["flex","center","center","center"]); // flex items are blockified by the browser
      const centerDelta=await heroDownload.evaluate(e=>{ const r=document.createRange(); r.selectNodeContents(e); const a=r.getBoundingClientRect(), b=e.getBoundingClientRect(); return [Math.abs(a.x+a.width/2-b.x-b.width/2),Math.abs(a.y+a.height/2-b.y-b.height/2)]; });
      expect(centerDelta[0]).toBeLessThan(2);
      expect(centerDelta[1]).toBeLessThan(2);
      const navBuy=page.locator("header a.nav-purchase");
      const inlinePadding=await navBuy.evaluate(e=>parseFloat(getComputedStyle(e).paddingInlineStart));
      expect(inlinePadding).toBeGreaterThan(width>=380?12:9);
      const dl=page.locator(".nav-download");
      expect((await dl.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect((await dl.boundingBox())!.x+(await dl.boundingBox())!.width).toBeLessThanOrEqual(width);
      await page.locator("[data-language-switcher] summary").click();
      const menu=page.locator(".language-menu");
      await expect(menu).toBeVisible();
      expect(await menu.evaluate(e=>getComputedStyle(e).backgroundColor)).toBe("rgb(21, 21, 21)");
      expect((await menu.boundingBox())!.x).toBeGreaterThanOrEqual(0);
      expect((await menu.boundingBox())!.x+(await menu.boundingBox())!.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
      await page.locator("[data-language-switcher] summary").click();
      if(loc==="") await page.screenshot({path:"/tmp/linerfm-mobile-cta-"+width+".png",animations:"disabled"});
    }
    await ctx.close();
  });
}
test("desktop opacity, keyboard and scroll return",async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  const summary=page.locator("[data-language-switcher] summary");
  await summary.focus(); await page.keyboard.press("Enter");
  await expect(page.locator(".language-menu")).toBeVisible();
  expect(await page.locator(".language-menu").evaluate(e=>getComputedStyle(e).backgroundColor)).toBe("rgb(21, 21, 21)");
  await page.screenshot({path:"/tmp/linerfm-polish-dropdown.png",animations:"disabled"});
  await page.keyboard.press("Tab");
  await expect(page.locator(".language-menu a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(summary).toBeFocused();
  await expect(page.locator(".language-menu")).not.toBeVisible();
  await expect(page.locator("#tt-consent")).not.toBeVisible();
  const back=page.locator("[data-back-to-top]");
  await expect(back).not.toBeVisible();
  await page.evaluate(()=>window.scrollTo(0,1200));
  await expect(back).toBeVisible();
  await back.click();
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
  await expect(back).not.toBeVisible();
  await expect(page.locator("#top [data-license-value]")).toContainText("1,000+ desktop combinations");
  await page.screenshot({path:"/tmp/linerfm-polish-desktop.png",animations:"disabled"});
});
test("hover animates one-time label without hiding or changing CTA bounds",async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/");
  const buy=page.locator("#top a.purchase-cta");
  const once=buy.locator(".purchase-once");
  await expect(buy).toBeVisible();
  await page.waitForTimeout(1400);
  const initial=await buy.boundingBox();
  await buy.hover();
  await expect(once).toBeVisible();
  expect(await once.evaluate(e=>getComputedStyle(e).animationName)).toContain("once-emphasis");
  expect(await buy.boundingBox()).toEqual(initial);
  await page.emulateMedia({reducedMotion:"reduce"});
  expect(await once.evaluate(e=>getComputedStyle(e).animationName)).toBe("none");
});
