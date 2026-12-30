import {test, expect} from "@playwright/test";
import {weekOfferStart} from "../src/lib/week-offer";
for(const locale of ["en","it","es","fr","de"] as const)test(`${locale} balanced premium pricing preserves checkout and all proof`,async({page})=>{
 await page.route("https://**/*",r=>r.abort());await page.route(/\.(mp4|webm)(?:\?|$)/,r=>r.abort());
 await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
 await page.emulateMedia({reducedMotion:"reduce"});await page.clock.setFixedTime(weekOfferStart+60000);
 const prefix=locale==="en"?"/":`/${locale}/`;
 for(const [width,height] of [[320,667],[390,844],[1280,720],[1440,900],[2048,1152]]){
  await page.setViewportSize({width,height});await page.goto(prefix);await page.goto(prefix+"#pricing");
  await page.evaluate(()=>document.querySelector("#pricing")!.scrollIntoView({block:"start",behavior:"instant"}));
  const card=page.locator("#pricing .price-card"),buy=card.locator("a.lemonsqueezy-button"),handoff=card.locator("[data-phone-checkout]"),details=page.locator("#pricing .pricing-reassurance"),benefits=page.locator("#pricing .pricing-benefits");
  await expect(buy).toContainText(/9[.,]99/);await expect(buy).toHaveAttribute("href",/provider=stripe/);await expect(buy).toHaveClass(/btn-primary/);
  await expect(card.locator("[data-direct-checkout]").first()).toBeVisible();await expect(card.locator("[data-checkout-choice]")).toBeVisible();
  await expect(page.locator("#pricing [data-license-delivery]")).toBeVisible();await expect(page.locator("#pricing [data-support-proof]")).toBeVisible();
  await expect(page.locator("#pricing [data-community-proof] blockquote")).toHaveCount(3);await expect(page.locator("#pricing .pricing-feature-links a").first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  const identity=(await card.locator(".pricing-identity").boundingBox())!,price=(await card.locator(".pricing-amount").boundingBox())!;
  expect(price.y).toBeGreaterThanOrEqual(identity.y+identity.height-1);
  const c=(await card.boundingBox())!,b=(await buy.boundingBox())!,d=(await details.boundingBox())!;
  expect(b.y+b.height).toBeLessThan(height+20);
  expect(await page.evaluate(()=>document.querySelector("#pricing")!.getBoundingClientRect().top-document.querySelector(".nav-shell")!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(7);
  if(width>=1024){
   expect(c.y+c.height).toBeLessThanOrEqual(height);await expect(handoff.locator("img")).toBeInViewport({ratio:1});
   await expect(handoff.locator("a")).toHaveAttribute("href","https://linerfm.xyz/#pricing");
   const panels=details.locator(".pricing-details-panel"),left=(await panels.nth(0).boundingBox())!,right=(await panels.nth(1).boundingBox())!;
   expect(d.y).toBeGreaterThanOrEqual(c.y+c.height);expect(Math.abs(left.y-right.y)).toBeLessThan(2);expect(right.x).toBeGreaterThan(left.x+left.width);
   expect(left.width).toBeGreaterThan(d.width*.43);expect(right.width).toBeGreaterThan(d.width*.43);
   expect(Math.abs(left.height-right.height)).toBeLessThan(2);
   if(locale==="en"||locale==="it")await page.screenshot({path:`/tmp/liner-pricing-balance-${locale}-${width}x${height}-card.png`,animations:"disabled"});
   await page.evaluate(()=>{const target=document.querySelector(".pricing-reassurance")!.getBoundingClientRect(),nav=document.querySelector(".nav-shell")!.getBoundingClientRect();scrollTo(0,scrollY+target.top-nav.bottom-16);});
   await expect(panels.nth(0)).toBeInViewport({ratio:.8});await expect(panels.nth(1)).toBeInViewport({ratio:.8});
   if(locale==="en"||locale==="it")await page.screenshot({path:`/tmp/liner-pricing-balance-${locale}-${width}x${height}-details.png`,animations:"disabled"});
  }else{
   await expect(handoff).toBeHidden();
   const title=page.locator("#pricing-title");
   expect(await title.evaluate(e=>{const spans=[...e.querySelectorAll(".pricing-title-line")];return spans.length===2&&spans.every(s=>{const range=document.createRange();range.selectNodeContents(s);const boxes=range.getClientRects();return boxes.length===1&&boxes[0].left>=0&&boxes[0].right<=innerWidth})&&Math.abs(spans[0].getBoundingClientRect().bottom-spans[1].getBoundingClientRect().top)<2})).toBe(true);
   expect((await benefits.boundingBox())!.y).toBeGreaterThan(c.y+c.height);expect(d.y).toBeGreaterThan((await benefits.boundingBox())!.y);
   if(locale==="en"||locale==="it")await page.screenshot({path:`/tmp/liner-pricing-balance-${locale}-${width}x${height}-card.png`,animations:"disabled"});
  }
 }
});
