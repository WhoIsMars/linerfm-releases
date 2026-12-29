import {test, expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {weekOfferStart} from "../src/lib/week-offer";
for(const lang of ["en","it","es","fr","de"]){
 test(`${lang}: Windows definition describes what LinerFM is and preserves purchase paths`,async({page})=>{
  await page.route("https://**/*",r=>r.abort());await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied")});
  await page.clock.setFixedTime(weekOfferStart+60000);await page.setViewportSize({width:320,height:667});
  await page.goto((lang==="en"?"/":"/"+lang+"/")+"windows/");
  const msg=JSON.parse(readFileSync(new URL(`../src/i18n/${lang}.json`,import.meta.url),"utf8"));
  expect(msg.windows.lead).toMatch(/^LinerFM .+Windows 10 .+ 11\./);
  await expect(page.locator("main section").first().locator("p").filter({hasText:msg.windows.lead})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
  await expect(page.locator("main section").first().locator("a.purchase-cta")).toContainText(/9[.,]99/);
 });
}
