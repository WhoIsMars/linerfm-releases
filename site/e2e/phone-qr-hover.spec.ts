import {test,expect} from "@playwright/test";
import {weekOfferStart} from "../src/lib/week-offer";
const prefix=(lang:string)=>lang==="en"?"/":`/${lang}/`;
for(const lang of ["en","it","es","fr","de"])test(`${lang}: owner's QR expands without checkout and closes on leaving`,async({page})=>{
 const requests:string[]=[];
 await page.route("https://**/*",r=>{if(/linerfm-license|checkout\.stripe|lemonsqueezy|heycatch/.test(r.request().url()))requests.push(r.request().url());return r.abort()});
 await page.route(/\.(mp4|webm)(?:\?|$)/,r=>r.abort());
 await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
 await page.emulateMedia({reducedMotion:"reduce"});await page.clock.setFixedTime(weekOfferStart+60000);
 await page.setViewportSize({width:1280,height:720});await page.goto(prefix(lang)+"#pricing");
 const trigger=page.locator("[data-qr-expand]"), overlay=page.locator("[data-qr-overlay]"), panel=overlay.locator("[data-qr-panel]"), enlarged=panel.locator("img");
 await expect(trigger).toBeEnabled();await expect(trigger).toBeInViewport({ratio:1});await expect(overlay).toBeHidden();
 await expect(page.locator("[data-phone-checkout] a")).toHaveAttribute("href","https://linerfm.xyz/#pricing");
 await expect(trigger.locator("img")).toHaveAttribute("src","/checkout-phone-record-thumb.png");
 if(lang==="en"){await trigger.locator("img").screenshot({path:"/tmp/liner-owner-qr-thumb-browser.png",animations:"disabled"});}
 const triggerBox=(await trigger.boundingBox())!;
 await page.mouse.move(triggerBox.x+triggerBox.width/2,triggerBox.y+triggerBox.height/2);await expect(overlay).toBeVisible();await expect(trigger).toHaveAttribute("aria-expanded","true");
 await expect(enlarged).toHaveAttribute("src","/checkout-phone-record-original.jpeg");
 await expect.poll(()=>enlarged.evaluate(e=>(e as HTMLImageElement).complete&&(e as HTMLImageElement).naturalWidth)).toBe(1024);
 const box=(await enlarged.boundingBox())!;expect(box.width).toBeGreaterThanOrEqual(400);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThan(720);
 await expect(panel).toBeInViewport({ratio:1});
 await enlarged.hover();await page.waitForTimeout(500);await expect(overlay).toBeVisible();
 if(lang==="en"){await enlarged.screenshot({path:"/tmp/liner-owner-qr-overlay-browser.png",animations:"disabled"});await page.screenshot({path:"/tmp/liner-owner-qr-full-viewport.png",animations:"disabled"});}
 await page.mouse.move(1,1);await expect(overlay).toBeHidden();
 // Keyboard focus is a preview; Enter pins it, focus goes to Close, Escape restores trigger.
 await page.keyboard.press("Tab");await trigger.focus();await expect(overlay).toBeVisible();
 await trigger.press("Enter");await expect(overlay).toHaveAttribute("data-pinned","true");await expect(overlay.locator("[data-qr-close]")).toBeFocused();
 await page.keyboard.press("Escape");await expect(overlay).toBeHidden();await expect(trigger).toBeFocused();await expect(trigger).toHaveAttribute("aria-expanded","false");
 await trigger.press("Space");await expect(overlay).toBeVisible();await overlay.locator("[data-qr-close]").click();await expect(overlay).toBeHidden();
 await page.setViewportSize({width:390,height:844});await expect(trigger).toBeHidden();await expect(overlay).toBeHidden();
 expect(requests).toEqual([]);
});
test("no JS retains static scannable thumbnail and text link",async({browser})=>{
 const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:1280,height:720}});try{
 const page=await ctx.newPage();await page.route("https://**/*",r=>r.abort());await page.goto("/#pricing");
 await expect(page.locator("[data-phone-checkout] img")).toBeVisible();await expect(page.locator("[data-phone-checkout] a")).toHaveAttribute("href","https://linerfm.xyz/#pricing");
 await expect(page.locator("[data-qr-overlay]")).toBeHidden();
 }finally{await ctx.close();}
});

test("touch-capable desktop can tap to pin the QR without hover",async({browser})=>{
 const ctx=await browser.newContext({hasTouch:true,viewport:{width:1280,height:720},userAgent:"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36"});
 try{
  const page=await ctx.newPage();let outbound=0;await page.route("https://**/*",r=>{if(/linerfm-license|checkout\.stripe|lemonsqueezy|heycatch/.test(r.request().url()))outbound++;return r.abort()});
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
  await page.clock.setFixedTime(weekOfferStart+60000);await page.goto("/#pricing");
  const trigger=page.locator("[data-qr-expand]"), overlay=page.locator("[data-qr-overlay]");
  await expect(trigger).toBeEnabled();await expect(trigger).toBeVisible();await trigger.tap();
  await expect(overlay).toBeVisible();await expect(overlay).toHaveAttribute("data-pinned","true");
  await overlay.locator("[data-qr-close]").tap();await expect(overlay).toBeHidden();expect(outbound).toBe(0);
 }finally{await ctx.close();}
});
