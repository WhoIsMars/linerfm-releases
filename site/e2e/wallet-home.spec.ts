import {test,expect} from "@playwright/test";
import {weekOfferStart,weekOfferEnd} from "../src/lib/week-offer";
const dodo = process.env.PUBLIC_DODO_IT_WITHDRAWAL_ENABLED==="1" && process.env.PUBLIC_DODO_CHECKOUT_ADVERTISED==="1";
for(const locale of ["en","it","es","fr","de"])test(`${locale}: homepage wallet controls, hover + click QR and mobile navigation`,async({page})=>{
  const external:string[]=[];
  await page.route("https://**/*",r=>{if(/linerfm-license|checkout\.stripe|dodopayments/.test(r.request().url()))external.push(r.request().url());return r.abort();});
  await page.route(/\.(mp4|webm)(?:\?|$)/,r=>r.abort());
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
  await page.emulateMedia({reducedMotion:"reduce"});await page.clock.setFixedTime(weekOfferStart+60000);
  await page.setViewportSize({width:1280,height:850});await page.goto(locale==="en"?"/":`/${locale}/`);
  const overlay=page.locator("[data-wallet-overlay]");
  await expect(overlay).toBeHidden();
  for(const [wallet,name] of [["apple","Apple Pay"],["google","Google Pay"]]){
    const trigger=page.locator(`[data-wallet-trigger=${wallet}]`);
    await expect(trigger).toBeVisible();await expect(trigger).toHaveAttribute("href",`/pay/${wallet}/`);
    await trigger.scrollIntoViewIfNeeded();const box=(await trigger.boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await expect(overlay).toBeVisible();await expect(overlay.locator("[data-wallet-title]")).toHaveText(name);
    await expect(overlay.locator("[data-wallet-art]")).toHaveAttribute("data-kind",wallet);
    await expect(overlay.locator("[data-wallet-code]")).toHaveAttribute("src",`/checkout-${wallet}-qr.svg`);
    await expect.poll(()=>overlay.locator("[data-wallet-code]").evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
    await expect(overlay.locator("[data-wallet-open]")).toHaveAttribute("href",new RegExp(`/pay/${wallet}/$`));
    if(locale==="en"){await overlay.locator("[data-wallet-art]").screenshot({path:`/tmp/liner-wallet-${wallet}-art.png`,animations:"disabled"});await page.screenshot({path:`/tmp/liner-wallet-${wallet}-modal.png`,animations:"disabled"});}
    await page.mouse.move(1,1);await expect(overlay).toBeHidden();
    await trigger.focus();await trigger.press("Enter");await expect(overlay).toHaveAttribute("data-pinned","true");
    await expect(overlay.locator("[data-wallet-close]")).toBeFocused();
    await page.keyboard.press("Escape");await expect(overlay).toBeHidden();await expect(trigger).toBeFocused();
  }
  await page.setViewportSize({width:320,height:820});
  for(const wallet of ["apple","google"]){
    const link=page.locator(`[data-wallet-trigger=${wallet}]`);await expect(link).toBeVisible();
    expect(await link.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=43&&r.left>=0&&r.right<=innerWidth;})).toBe(true);
  }
  await page.locator("[data-wallet-trigger=apple]").click();await expect(page).toHaveURL(/\/pay\/apple\/$/);await expect(page.locator("h1")).toHaveText("Apple Pay");
  expect(external).toEqual([]);
});
for(const [wallet,hint] of [["apple","apple_pay"],["google","google_pay"]])test(`${wallet}: wallet page respects market gate and expiry without payment requests`,async({page})=>{
  const outgoing:string[]=[];
  await page.route("https://**/*",r=>{outgoing.push(r.request().url());return r.abort()});
  await page.clock.setFixedTime(weekOfferStart+60000);await page.goto(`/pay/${wallet}/`);
  const stripe=page.locator("[data-wallet-stripe]"),link=page.locator("[data-wallet-dodo]");
  await expect(stripe).toHaveAttribute("href",/provider=stripe&offer=week999/);
  if(dodo){await expect(link).toHaveAttribute("href",new RegExp(`start\\?wallet=${hint}&price=999$`));}
  else await expect(link).toHaveCount(0);
  await page.clock.setFixedTime(weekOfferEnd+100);
  await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
  await expect(stripe).toHaveAttribute("href",/provider=stripe$/);
  if(dodo)await expect(link).toHaveAttribute("href",new RegExp(`start\\?wallet=${hint}&price=1349$`));
  expect(outgoing).toEqual([]);
});
