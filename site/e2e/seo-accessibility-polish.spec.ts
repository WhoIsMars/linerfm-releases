import {test, expect} from "@playwright/test";
import {weekOfferStart, weekOfferEnd, yearEndOfferEnd} from "../src/lib/week-offer";
const labels=[ ["", "Year-end offer", "New Year offer"], ["it/", "Offerta di fine anno", "Offerta di Capodanno"], ["es/", "Oferta de fin de año", "Oferta de Año Nuevo"], ["fr/", "Offre de fin d’année", "Offre du Nouvel An"], ["de/", "Jahresendangebot", "Neujahrsangebot"] ];
for(const [locale, old, next] of labels){
 test(`${locale||"en"}: readable promo and accurate year transition, localized screenshots`,async({page})=>{
  await page.route("https://**/*",r=>r.abort());await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied")});
  await page.setViewportSize({width:320,height:667});await page.emulateMedia({reducedMotion:"reduce"});
  await page.clock.setFixedTime(weekOfferStart+60000);await page.goto("/"+locale);
  const ribbon=page.locator("#week-offer"), label=ribbon.locator("#week-offer-label");
  await expect(label).toHaveText(old);await expect(ribbon.locator(".offer-badge")).toHaveText("−26%");
  expect(await ribbon.locator(".offer-kicker").evaluate(el=>{const r=el.getBoundingClientRect();const a=el.querySelector(".offer-badge")!.getBoundingClientRect();return a.right<=r.right+1})).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.clock.setFixedTime(yearEndOfferEnd);await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));await expect(label).toHaveText(next);await expect(ribbon).toBeVisible();
  await page.clock.setFixedTime(weekOfferEnd);await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));await expect(ribbon).toBeHidden();
  await page.locator("#setup-guide > summary").click();
  const images=page.locator('#first-launch-mac picture img');await expect(images).toHaveCount(3);
  for(const image of await images.all()){
    await image.scrollIntoViewIfNeeded();await expect(image).toHaveAttribute('alt',/.{20,}/);
    await expect.poll(()=>image.evaluate(el=>(el as HTMLImageElement).currentSrc)).toMatch(/gatekeeper-[123]\.webp$/);
    await expect.poll(()=>image.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
 });
}
test('specific guides retain descriptive metadata and contextual links',async({page})=>{
 await page.route("https://**/*",r=>r.abort());await page.clock.setFixedTime(weekOfferStart-1);
 for(const [path,related] of [["lyrics/","now-playing-widget/"],["notch/","vs/notchnook/"],["vs/notchnook/","notch/"],["vs/rainmeter/","windows/"],["screensaver/","live-wallpaper/"]]){
  await page.goto('/'+path);expect((await page.title()).length).toBeLessThanOrEqual(60);
  const desc=await page.locator('meta[name=description]').getAttribute('content');expect(desc!.length).toBeGreaterThanOrEqual(110);expect(desc!.length).toBeLessThanOrEqual(160);
  await expect(page.locator(`main a[href="/${related}"]`).first()).toBeVisible();
 }
});
