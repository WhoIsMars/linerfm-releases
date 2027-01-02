import {test, expect} from "@playwright/test";
import {CHECKOUT_URL} from "../src/config/links";
import {weekOfferStart,weekOfferEnd} from "../src/lib/week-offer";
const langs=["en","it","fr","es","de"];
for(const lang of langs)test(`${lang}: primary Buy takes one fewer click, payment choice remains accessible`,async({page})=>{
 await page.route("https://**/*",r=>r.abort());await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied")});
 await page.emulateMedia({reducedMotion:"reduce"});await page.clock.setFixedTime(weekOfferStart+60000);
 await page.goto(lang==="en"?"/":"/"+lang+"/");
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:900});
  for(const section of ["#top","#pricing","#download"]){
   const area=page.locator(section), buy=area.locator("a.lemonsqueezy-button.btn-primary").first(),other=area.locator("a[data-checkout-choice]"),paypal=area.locator("a[data-lemon-shortcut]");
   for(const [link,provider] of [[buy,"stripe"],[other,null],[paypal,"lemon"]] as const){
    await expect(link).toBeVisible();const url=new URL((await link.getAttribute("href"))!);expect(url.origin+url.pathname).toBe(CHECKOUT_URL);expect(url.searchParams.get("provider")).toBe(provider);expect(url.searchParams.get("offer")).toBe("week999");
    await link.scrollIntoViewIfNeeded();const r=await link.boundingBox();expect(r!.x).toBeGreaterThanOrEqual(-1);expect(r!.x+r!.width).toBeLessThanOrEqual(width+1);expect(r!.height).toBeGreaterThanOrEqual(43.5);
   }
   await expect(buy).toContainText(/9[.,]99/);
  }
  // Direct Buy in the existing sticky nav; do not shrink/remove the other targets. Alternatives are on the pricing surface.
  const nav=page.locator("header a.nav-purchase");expect(new URL((await nav.getAttribute("href"))!).searchParams.get("provider")).toBe("stripe");expect(new URL((await nav.getAttribute("href"))!).searchParams.get("offer")).toBe("week999");
  for(const name of [".nav-home",".nav-discord",".nav-purchase",".nav-download","[data-language-switcher] summary"]){const r=await page.locator(name).boundingBox();if(width<640){expect(r!.width).toBeGreaterThanOrEqual(43.5);expect(r!.height).toBeGreaterThanOrEqual(43.5);}expect(r!.x+r!.width).toBeLessThanOrEqual(width+1);}
  const works=page.locator("#works-with a.lemonsqueezy-button"),worksChoice=page.locator("#works-with a[data-checkout-choice]");await expect(worksChoice).toBeVisible();expect(new URL((await works.getAttribute("href"))!).searchParams.get("provider")).toBe("stripe");expect(new URL((await worksChoice.getAttribute("href"))!).searchParams.has("provider")).toBe(false);
  await expect(page.locator(".nav-discord")).toBeVisible();await expect(page.locator(".nav-download")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
 }
 await page.clock.setFixedTime(weekOfferEnd);await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
 for(const link of await page.locator("a[data-checkout-choice],a[data-lemon-shortcut],a.purchase-cta,a.nav-purchase,#pricing a.lemonsqueezy-button,#works-with a.lemonsqueezy-button").all()) expect(new URL((await link.getAttribute("href"))!).searchParams.has("offer")).toBe(false);
 await expect(page.locator("#top .purchase-cta")).toContainText(/13[.,]49/);
 await expect(page.locator(".nav-purchase")).toContainText(/13[.,]49/);
 await page.clock.setFixedTime(Date.UTC(2027,2,25));await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
 await expect(page.locator("#top [data-lemon-shortcut]")).toBeHidden();await expect(page.locator("#top [data-checkout-choice]")).toBeVisible();
});
