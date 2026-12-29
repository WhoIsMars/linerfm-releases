import {test,expect} from "@playwright/test";
import {weekOfferStart,weekOfferEnd,yearEndOfferEnd} from "../src/lib/week-offer";
import {feedbackCopy} from "../src/lib/feedback-copy";
import type {Locale} from "../src/i18n";
const BOARD="https://linerfm-site-stats.piccoletto.workers.dev/feedback/board";
const locales:Locale[]=["en","it","es","fr","de"];
const assertStack=async(page:import("@playwright/test").Page)=>{
 await expect.poll(()=>page.evaluate(()=>{
  const a=document.querySelector("#week-offer .offer-ribbon")!.getBoundingClientRect();
  const b=document.querySelector(".nav-shell")!.getBoundingClientRect();
  return {top:a.top>=0&&a.top<=6, gap:b.top-a.bottom>=7.5&&b.top-a.bottom<=11, fit:a.left>=0&&a.right<=innerWidth+1&&b.left>=0&&b.right<=innerWidth+1};
 })).toEqual({top:true,gap:true,fit:true});
};
for(const locale of locales)test("sticky offer, feedback links and expiry "+locale,async({browser})=>{
 const prefix=locale==="en"?"/":"/"+locale+"/";
 for(const width of [320,390,1440]){
  const context=await browser.newContext({viewport:{width,height:width<500?812:900},reducedMotion:"reduce",hasTouch:width<500,isMobile:width<500});
  const page=await context.newPage();await page.route("https://**/*",route=>route.request().url().startsWith(BOARD+"?")?route.fulfill({status:200,json:{items:[],more:false}}):route.abort());
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
  await page.clock.setFixedTime(weekOfferStart+60000);
  await page.goto(prefix);
  await assertStack(page);
  await expect(page.locator("#week-offer .offer-badge")).toHaveText("−26%");
  const yearEndText=await page.locator("#week-offer-label").textContent();
  await expect(page.locator("[data-nav-countdown]")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  const oldNavTop=await page.locator(".nav-shell").evaluate(e=>e.getBoundingClientRect().top);
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight/2));
  await assertStack(page);
  expect(await page.locator(".nav-shell").evaluate(e=>e.getBoundingClientRect().top)).toBeCloseTo(oldNavTop,0);
  if(locale==="en")await page.screenshot({path:"/tmp/linerfm-sticky-middle-"+width+".png",animations:"disabled"});
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  await assertStack(page);
  const footer=page.locator("footer a[href='"+prefix+"feedback/']");
  await expect(footer).toHaveText(feedbackCopy[locale].link);
  await expect(page.locator("#feedback a")).toContainText(feedbackCopy[locale].link);
  // Anchor target remains below both fixed-height rows and fully visible.
  await page.evaluate(()=>document.querySelector("#pricing")!.scrollIntoView({block:"start",behavior:"instant"}));
  await assertStack(page);
  expect(await page.evaluate(()=>document.querySelector("#pricing")!.getBoundingClientRect().top-document.querySelector(".nav-shell")!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(7);
  if(locale==="en")await page.screenshot({path:"/tmp/linerfm-sticky-anchor-"+width+".png",animations:"disabled"});
  await page.clock.setFixedTime(yearEndOfferEnd+1000);await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
  await expect(page.locator("#week-offer-label")).not.toHaveText(yearEndText!);await assertStack(page);
  await page.clock.setFixedTime(weekOfferEnd);await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
  await expect(page.locator("#week-offer")).toBeHidden();await expect(page.locator("[data-nav-countdown]")).toBeHidden();
  await expect(page.locator("a.nav-purchase")).toContainText(/13[.,]49/);
  expect(await page.evaluate(()=>document.documentElement.style.getPropertyValue("--offer-stack-height"))).toBe("");
  await expect.poll(()=>page.locator(".nav-shell").evaluate(e=>e.getBoundingClientRect().top)).toBeCloseTo(12,0);
  await page.goto(prefix+"feedback/");
  await expect(page.locator(".feedback-eyebrow").first()).toHaveText(feedbackCopy[locale].eyebrow);
  await expect(page.locator("#week-offer")).toHaveCount(0);await expect(page.locator("input[name=publish]")).not.toBeChecked();
  await expect(page.locator("#community-feedback .previous-community blockquote")).toHaveCount(3);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await context.close();
 }
});
test("Lenis desktop anchor scroll leaves sticky offer and nav clear of target",async({page})=>{
 await page.route("https://**/*",r=>r.abort());await page.clock.setFixedTime(weekOfferStart+60000);
 await page.goto("/");
 await expect(page.locator("#week-offer")).toBeVisible();
 await page.locator("header nav a[href$='#pricing']").click();
 await expect.poll(()=>page.evaluate(()=>{
  const gap=document.querySelector("#pricing")!.getBoundingClientRect().top-document.querySelector(".nav-shell")!.getBoundingClientRect().bottom;
  return gap>=7&&gap<110;
 }),{timeout:10000}).toBe(true);
 await assertStack(page);
});

test("initial ribbon reserves real height before module scripts and never flashes zero countdown",async({page})=>{
 await page.route("https://**/*",r=>r.abort());
 await page.route("**/_astro/*.js",r=>r.abort());
 await page.clock.setFixedTime(weekOfferStart+60000);
 await page.goto("/");
 await expect(page.locator("#week-offer")).toBeVisible();
 await expect(page.locator("#week-offer [data-week-offer-countdown] b").first()).toHaveText("06");
 await assertStack(page);
 expect(await page.evaluate(()=>parseFloat(document.documentElement.style.getPropertyValue("--offer-stack-height")))).toBe(await page.locator("#week-offer").evaluate(e=>(e as HTMLElement).offsetHeight));
});
