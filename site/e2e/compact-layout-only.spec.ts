import {test, expect} from "@playwright/test";
import {weekOfferStart} from "../src/lib/week-offer";
for(const locale of ["en","it","es","fr","de"] as const) test(`${locale}: compact layout preserves existing checkout`,async({page})=>{
 await page.route("https://**/*",r=>r.abort());await page.route(/\.(mp4|webm)(?:\?|$)/,r=>r.abort());
 await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
 await page.emulateMedia({reducedMotion:"reduce"});await page.clock.setFixedTime(weekOfferStart+60_000);
 const prefix=locale==="en"?"/":`/${locale}/`;
 for(const [width,height] of [[320,667],[390,844],[414,896],[1280,720],[1440,720],[1440,900]]){
  await page.setViewportSize({width,height});await page.goto(prefix);
  const hero=page.locator("#top"), video=hero.locator(".hero-preview"), header=page.locator("header.site-nav"), title=page.locator("#hero-title");
  const t=(await title.boundingBox())!,h=(await header.boundingBox())!;
  if(width<768)expect((await video.boundingBox())!.y).toBeLessThan(t.y);else expect(t.y-h.y-h.height).toBeLessThan(42);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.goto(prefix+"#pricing");
  const card=page.locator("#pricing .price-card"),buy=card.locator("a.lemonsqueezy-button"),handoff=card.locator("[data-phone-checkout]");
  await expect(buy).toContainText(/9[.,]99/);await expect(buy).toHaveClass(/btn-primary/);
  await expect(card.locator("[data-direct-checkout]").first()).toBeVisible();
  expect(await handoff.isVisible()).toBe(width>=768);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  const b=(await buy.boundingBox())!;expect(b.y+b.height).toBeLessThan(height+20);
  if(width>=768){
   const r=(await card.boundingBox())!;expect(r.y+r.height).toBeLessThanOrEqual(height);
   await expect(handoff.locator("img")).toBeInViewport({ratio:1});
   await expect(handoff.locator("a")).toHaveAttribute("href","https://linerfm.xyz/#pricing");
   if(locale==="en")await page.screenshot({path:`/tmp/liner-compact-layout-only-${width}x${height}.png`,animations:"disabled"});
  }
 }
});
