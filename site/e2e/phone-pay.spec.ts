import {test,expect} from "@playwright/test";
import {CHECKOUT_URL,STRIPE_CHECKOUT_URL} from "../src/config/links";
import {weekOfferStart,weekOfferEnd} from "../src/lib/week-offer";

// Every external request is intercepted. No live redirect chain or payment is created.
// The separately executed Worker mocked tests verify the actual 303 to Stripe.
for(const now of [weekOfferStart+60000,weekOfferEnd+60000])test(`phone QR directly opens intercepted checkout entry at ${now}`,async({page})=>{
 const calls:string[]=[];
 await page.route("https://**/*",async r=>{
  const url=r.request().url();calls.push(url);
  if(url===STRIPE_CHECKOUT_URL)return r.fulfill({body:"Mock direct checkout entry",contentType:"text/html"});
  return r.abort();
 });
 await page.clock.setFixedTime(now);await page.goto("/pay/");
 await expect(page).toHaveURL(STRIPE_CHECKOUT_URL);await expect(page.locator("body")).toHaveText("Mock direct checkout entry");
 expect(calls).toEqual([STRIPE_CHECKOUT_URL]);
});

test("prerender does not create checkout and the first visible activation opens exactly once",async({page})=>{
 const calls:string[]=[];await page.route("https://**/*",async r=>{calls.push(r.request().url());return r.fulfill({body:"Mock checkout"})});
 await page.addInitScript(()=>{Object.defineProperty(document,"prerendering",{configurable:true,value:true})});
 await page.goto("/pay/");await expect(page.locator("[data-phone-stripe]")).toBeVisible();expect(calls).toEqual([]);
 await page.evaluate(()=>{Object.defineProperty(document,"prerendering",{configurable:true,value:false});document.dispatchEvent(new Event("prerenderingchange"));document.dispatchEvent(new Event("visibilitychange"))});
 await expect(page).toHaveURL(STRIPE_CHECKOUT_URL);expect(calls).toEqual([STRIPE_CHECKOUT_URL]);
});

test("no-script fallback retains payment alternatives without firing sessions",async({browser})=>{
 const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844},isMobile:true});
 const page=await ctx.newPage();const calls:string[]=[];
 await page.route("https://**/*",async r=>{calls.push(r.request().url());return r.fulfill({body:"Mock payment"})});
 await page.goto("/pay/");await expect(page.locator("[data-phone-stripe]")).toHaveAttribute("href",STRIPE_CHECKOUT_URL);
 await expect(page.locator("[data-phone-paypal]")).toHaveAttribute("href",`${CHECKOUT_URL}?provider=lemon`);
 expect(calls).toEqual([]);await page.locator("[data-phone-paypal]").click();await expect(page).toHaveURL(`${CHECKOUT_URL}?provider=lemon`);await ctx.close();
});

test("localized fallback shows localized current price without identifiers",async({browser})=>{
 const ctx=await browser.newContext({locale:"it-IT",viewport:{width:390,height:844}});const page=await ctx.newPage();
 await page.addInitScript(()=>Object.defineProperty(document,"prerendering",{configurable:true,value:true}));
 await page.route("https://**/*",r=>r.abort());await page.clock.setFixedTime(weekOfferStart+60000);await page.goto("/pay/");
 await expect(page.locator("[data-phone-title]")).toHaveText("Apertura del checkout sicuro…");await expect(page.locator("[data-phone-price]")).toHaveText(/9,99/);
 await expect(page.locator("[data-phone-back]")).toHaveAttribute("href",/\/it\/#pricing$/);await ctx.close();
});
