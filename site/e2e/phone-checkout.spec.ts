import {test,expect} from "@playwright/test";
import {weekOfferStart,weekOfferEnd} from "../src/lib/week-offer";
const URL="https://linerfm.xyz/#pricing";
const phone="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
for(const locale of ["en","it","es","fr","de"])test("static desktop checkout phone QR "+locale,async({browser})=>{
 const prefix=locale==="en"?"/":"/"+locale+"/";
 for(const width of [320,390,768,1024,1440]){
  const mobile=width<500;
  const ctx=await browser.newContext({viewport:{width,height:900},isMobile:mobile,hasTouch:mobile,userAgent:mobile?phone:undefined,reducedMotion:"reduce"});
  const page=await ctx.newPage();const calls:string[]=[];
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
  await page.route("https://**/*",route=>{if(route.request().url().includes("linerfm-license"))calls.push(route.request().url());return route.abort()});
  await page.clock.setFixedTime(weekOfferStart+60000);
  await page.goto(prefix+"#pricing");
  const card=page.locator("#pricing .price-card"),handoff=card.locator("[data-phone-checkout]"),buy=card.locator("a.lemonsqueezy-button");
  await expect(buy).toContainText(/9[.,]99/);
  await expect(buy).toHaveClass(/btn-primary/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await expect(card.locator("[data-direct-checkout]").first()).toBeVisible();
  expect(await handoff.isVisible()).toBe(!mobile);
  await expect(handoff.locator("a")).toHaveAttribute("href",URL);
  await expect(handoff.locator("img")).toHaveAttribute("src","/checkout-phone-record-thumb.png");
  await expect(handoff.locator("img")).toHaveAttribute("alt",/.+/);
  if(!mobile){
   await handoff.scrollIntoViewIfNeeded();
   await expect(handoff.locator("img")).toBeVisible();
   await expect.poll(()=>handoff.locator("img").evaluate(e=>(e as HTMLImageElement).complete&&(e as HTMLImageElement).naturalWidth)).toBe(224);
   expect(await handoff.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})).toBe(true);
   expect(await buy.evaluate(e=>e.getBoundingClientRect().bottom)).toBeLessThan(await handoff.evaluate(e=>e.getBoundingClientRect().top));
   if(locale==="en"&&width===1440){
     await handoff.screenshot({path:"/tmp/linerfm-phone-checkout-qr-row.png",animations:"disabled"});
     await handoff.locator("img").screenshot({path:"/tmp/linerfm-phone-checkout-qr-rendered.png",animations:"disabled"});
     await card.screenshot({path:"/tmp/linerfm-phone-checkout-card.png",animations:"disabled"});
   }
  }
  expect(calls).toEqual([]); // a static QR never creates a checkout/session or follows a provider
  await page.clock.setFixedTime(weekOfferEnd);await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
  await expect(buy).toContainText(/13[.,]49/);
  await expect(handoff.locator("a")).toHaveAttribute("href",URL);
  await ctx.close();
 }
});
test("iPad landscape hides desktop QR instead of asking the user to scan their own phone",async({page})=>{
 await page.setViewportSize({width:1180,height:820});
 await page.addInitScript(()=>Object.defineProperty(Navigator.prototype,"maxTouchPoints",{get:()=>5}));
 await page.route("https://**/*",r=>r.abort());
 await page.goto("/#pricing");
 await expect(page.locator("[data-phone-checkout]")).toBeHidden();
});
