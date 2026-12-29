import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import type {Locale} from "../src/i18n";
const messages=(locale:Locale)=>JSON.parse(readFileSync(new URL("../src/i18n/"+locale+".json",import.meta.url),"utf8"));
import {weekOfferStart} from "../src/lib/week-offer";
const PHONE="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const locales:Locale[]=["en","it","es","fr","de"];
for(const locale of locales)test("mobile email link is secondary and goes directly to existing form "+locale,async({browser,browserName})=>{
 const prefix=locale==="en"?"/":"/"+locale+"/",copy=messages(locale);
 for(const width of [320,390,414,1440]){
  const phone=width<500;
  const ctx=await browser.newContext({viewport:{width,height:width<500?812:900},isMobile:phone,hasTouch:phone,userAgent:phone?PHONE:undefined,reducedMotion:"reduce"});
  const page=await ctx.newPage();const leads:string[]=[];
  await page.addInitScript(()=>{
    localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");
    // WebKit Playwright interception does not expose Blob upload bytes in postData().
    // Inspect the native Request clone before the intercepted fetch, never production.
    const real=window.fetch.bind(window);
    (window as any).__localLeadBodies=[];
    window.fetch=async (input,init)=>{
      if(String(input).endsWith("/lead")) (window as any).__localLeadBodies.push(await new Request(input,init).text());
      return real(input,init);
    };
  });
  await page.route("https://**/*",route=>{
   if(route.request().url().includes("/lead")){expect(route.request().method()).toBe("POST");expect(route.request().headers()["content-type"]).toContain("text/plain");leads.push(route.request().postData()??"");return route.fulfill({status:204,headers:{"Access-Control-Allow-Origin":"*"}});}
   return route.abort();
  });
  await page.clock.setFixedTime(weekOfferStart+60000);
  await page.goto(prefix+"?src=synthetic-test");
  const hero=page.locator("#top"),link=hero.locator("[data-mobile-email-link]"),form=page.locator("#lead-download-panel"),buy=hero.locator("a.purchase-cta");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await expect(buy).toHaveClass(/btn-primary/);await expect(buy).toContainText(/9[.,]99/);
  if(!phone){await expect(link).toBeHidden();await expect(form).toBeHidden();await ctx.close();continue;}
  await expect(link).toBeVisible();await expect(link).toHaveClass(/btn-ghost/);await expect(link).toHaveAccessibleName(copy.lead.cta+" · "+copy.lead.toComputer);
  expect(await page.locator("form[data-lead]").count()).toBe(1);
  await expect(hero.locator("form[data-lead]")).toHaveCount(0);
  expect(await hero.locator(".hero-preview").evaluate(e=>e.getBoundingClientRect().bottom)).toBeLessThan(await hero.locator("[data-hero-copy]").evaluate(e=>e.getBoundingClientRect().top));
  expect(await link.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth;})).toBe(true);
  if(locale==="en"){await page.screenshot({path:"/tmp/linerfm-mobile-email-hero-"+width+".png",animations:"disabled",fullPage:false});await link.scrollIntoViewIfNeeded();await page.screenshot({path:"/tmp/linerfm-mobile-email-cta-"+width+".png",animations:"disabled"});}
  const primary=await buy.boundingBox(), secondary=await link.boundingBox();
  expect(Math.abs(primary!.width-secondary!.width)).toBeLessThan(1);
  expect(Math.abs(primary!.x-secondary!.x)).toBeLessThan(1);
  expect(Math.abs(primary!.height-secondary!.height)).toBeLessThan(3);
  expect(secondary!.y).toBeGreaterThanOrEqual(primary!.y+primary!.height+6);
  expect(await link.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await link.click();
  await expect.poll(()=>new URL(page.url()).hash).toBe("#lead-download-panel");
  await expect(form.locator("h3")).toHaveText(copy.lead.panelTitle);
  await expect(form).toBeFocused();
  await expect(form.locator("input")).not.toBeFocused(); // no unsolicited software keyboard
  await expect.poll(()=>page.evaluate(()=>{
   const r=document.querySelector("#lead-download-panel").getBoundingClientRect();
   const n=document.querySelector(".nav-shell").getBoundingClientRect();
   return r.top>=n.bottom+6&&r.top<innerHeight-100;
  })).toBe(true);
  await expect(form.locator("input[type=email]")).toBeInViewport();
  await expect(form.getByText(copy.lead.privacy)).toBeVisible();
  expect(leads).toHaveLength(0); // the anchor alone never sends an email
  if(locale==="en")await page.screenshot({path:"/tmp/linerfm-mobile-email-target-"+width+".png",animations:"disabled"});
  await form.locator("input").fill("synthetic@example.test");
  await form.locator("button").click();
  await expect(form.locator("[data-lead-done]")).toHaveText(copy.lead.ok);
  expect(leads).toHaveLength(1);
  const bodies=await page.evaluate(()=>(window as any).__localLeadBodies);
  expect(bodies).toHaveLength(1);
  expect(JSON.parse(bodies[0])).toEqual({e:"synthetic@example.test",s:"synthetic-test"});
  if(browserName!=="webkit") expect(JSON.parse(leads[0])).toEqual({e:"synthetic@example.test",s:"synthetic-test"});
  expect(page.url()).not.toContain("synthetic@example.test");
  await ctx.close();
 }
});
