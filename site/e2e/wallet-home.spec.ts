import {test,expect} from "@playwright/test";
import {weekOfferStart,weekOfferEnd} from "../src/lib/week-offer";
for(const locale of ["en","it","es","fr","de"])test(`${locale}: homepage wallet controls, click only QR and mobile navigation`,async({page},testInfo)=>{
  const external:string[]=[];
  await page.route("https://**/*",r=>{const url=r.request().url();if(/linerfm-license|checkout\.stripe|dodopayments/.test(url))external.push(url);if(url.startsWith("https://linerfm-license.piccoletto.workers.dev/v1/dodo/wallet/apple"))return r.fulfill({contentType:"text/html",body:"<h1>Mock wallet checkout</h1>"});return r.abort();});
  await page.route(/\.(mp4|webm)(?:\?|$)/,r=>r.abort());
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
  await page.emulateMedia({reducedMotion:"reduce"});await page.clock.setFixedTime(weekOfferStart+60000);
  await page.setViewportSize({width:1280,height:850});await page.goto(locale==="en"?"/":`/${locale}/`);
  const overlay=page.locator("[data-wallet-overlay]");
  await expect(overlay).toBeHidden();
  const cta=page.locator("#top .hero-cta");
  for(const width of [1920,1280,390,320]){
    await page.setViewportSize({width,height:width===1920?1080:850});
    await expect(cta).toBeVisible();
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const [main,wallet,other]=await Promise.all([cta.boundingBox(),page.locator("#top [data-wallet-checkout]").boundingBox(),page.locator("#top [data-checkout-shortcuts]").boundingBox()]);
    for(const row of [wallet!,other!]){expect(Math.abs(main!.x+main!.width/2-row.x-row.width/2)).toBeLessThan(2);expect(row.x).toBeGreaterThanOrEqual(-1);expect(row.x+row.width).toBeLessThanOrEqual(width+1);}
    if(locale==="en"&&width===1920)await page.screenshot({path:testInfo.outputPath("wallet-centered-desktop.png"),animations:"disabled"});
  }
  await page.setViewportSize({width:1280,height:850});
  for(const [wallet,name] of [["apple","Apple Pay"],["google","Google Pay"]]){
    const trigger=page.locator(`[data-wallet-trigger=${wallet}]`);
    await expect(trigger).toBeVisible();await expect(trigger).toHaveAttribute("href",wallet==="apple"?`https://linerfm-license.piccoletto.workers.dev/v1/dodo/wallet/apple?lang=${locale}`:`/pay/google/?lang=${locale}`);
    await trigger.scrollIntoViewIfNeeded();const box=(await trigger.boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await expect(overlay).toBeHidden();await trigger.focus();await expect(overlay).toBeHidden();await expect(trigger).toHaveAttribute("aria-controls","wallet-qr-overlay");
    await expect(trigger).toHaveAttribute("data-wallet-qr",`/checkout-${wallet}-qr.svg`);
    await trigger.click();await expect(overlay).toBeVisible();await expect(overlay.locator(".wallet-rings")).toHaveCount(0);await expect(overlay.locator("[data-wallet-title]")).toHaveText(name);
    await expect(overlay.locator("[data-wallet-art]")).toHaveAttribute("data-kind",wallet);
    await expect(overlay.locator("[data-wallet-code]")).toHaveAttribute("src",`/checkout-${wallet}-qr.svg`);
    await expect.poll(()=>overlay.locator("[data-wallet-code]").evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
    await expect(overlay.locator("[data-wallet-open]")).toHaveAttribute("href",wallet==="apple"?`https://linerfm-license.piccoletto.workers.dev/v1/dodo/wallet/apple?lang=${locale}`:`http://localhost:${process.env.E2E_PORT??5276}/pay/google/?lang=${locale}`);
    const [frame,qr]=await Promise.all([overlay.locator("[data-wallet-art]").boundingBox(),overlay.locator("[data-wallet-code]").boundingBox()]);
    expect(qr!.width).toBeGreaterThan(200);expect(Math.abs(qr!.width-qr!.height)).toBeLessThan(1);
    expect(Math.abs(frame!.x+frame!.width/2-qr!.x-qr!.width/2)).toBeLessThan(1);
    if(locale==="en"){await overlay.locator("[data-wallet-art]").screenshot({path:testInfo.outputPath(`${wallet}-art.png`),animations:"disabled"});await page.screenshot({path:testInfo.outputPath(`${wallet}-modal.png`),animations:"disabled"});}
    await page.mouse.move(1,1);await expect(overlay).toBeVisible();await page.keyboard.press("Escape");await expect(overlay).toBeHidden();
    await trigger.focus();await trigger.press("Enter");await expect(overlay).toHaveAttribute("data-pinned","true");
    await expect(overlay.locator("[data-wallet-close]")).toBeFocused();
    await page.keyboard.press("Escape");await expect(overlay).toBeHidden();await expect(trigger).toBeFocused();
  }
  await page.setViewportSize({width:320,height:820});
  for(const wallet of ["apple","google"]){
    const link=page.locator(`[data-wallet-trigger=${wallet}]`);await expect(link).toBeVisible();
    expect(await link.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=43&&r.left>=0&&r.right<=innerWidth;})).toBe(true);
  }
  expect(external).toEqual([]);
  await page.locator("[data-wallet-trigger=apple]").click();await expect(page).toHaveURL(/linerfm-license.*wallet\/apple\?lang=/);await expect(page.locator("h1")).toHaveText("Mock wallet checkout");
  expect(external).toEqual([`https://linerfm-license.piccoletto.workers.dev/v1/dodo/wallet/apple?lang=${locale}`]);
});
for(const wallet of ["apple","google"])test(`${wallet}: visible navigation routes by wallet; hidden/prerender waits; offer expiry respected`,async({page})=>{
  const outgoing:string[]=[];
  await page.route("https://**/*",r=>{outgoing.push(r.request().url());return r.fulfill({contentType:"text/html",body:"<h1>Mock wallet checkout</h1>"});});
  await page.addInitScript(()=>{Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>((window as any).__walletVisible?"visible":"hidden")});Object.defineProperty(document,"prerendering",{configurable:true,get:()=>!((window as any).__walletReady)});});
  await page.clock.setFixedTime(weekOfferStart+60000);await page.goto(`/pay/${wallet}/`);
  await expect(page.locator("[data-wallet-continue]")).toHaveAttribute("href",new RegExp(wallet+"[?]lang=en&offer=week999$"));
  expect(outgoing).toEqual([]);
  await page.evaluate(()=>{(window as any).__walletVisible=true;window.dispatchEvent(new Event("pageshow"));});
  await expect(page.locator("h1")).toHaveText(wallet==="apple"?"Apple Pay":"Google Pay");
  expect(outgoing).toEqual([]);
  await page.clock.setFixedTime(weekOfferEnd+100);
  await page.evaluate(()=>{(window as any).__walletReady=true;document.dispatchEvent(new Event("prerenderingchange"));});
  await expect(page).toHaveURL(new RegExp("linerfm-license.*wallet/"+wallet+"[?]lang=en$"));
  expect(outgoing).toEqual(["https://linerfm-license.piccoletto.workers.dev/v1/dodo/wallet/"+wallet+"?lang=en"]);
});

test("desktop Apple Pay QR offers direct wallet checkout without an intermediary choice",async({page})=>{
  await page.route("https://**/*",route=>route.request().isNavigationRequest()?route.fulfill({body:"Wallet fixture"}):route.abort());
  await page.route(/\.(mp4|webm)(?:\?|$)/,r=>r.abort());
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
  await page.setViewportSize({width:1280,height:800});
  await page.goto("/");
  await page.locator("[data-wallet-trigger=apple]").click();
  await expect(page.locator("[data-wallet-overlay]")).toBeVisible();
  await page.locator("[data-wallet-open]").click();
  await expect(page).toHaveURL(/^https:\/\/linerfm-license.piccoletto.workers.dev\/v1\/dodo\/wallet\/apple(\?|$)/);
});
test("French Google Pay handoff retains the site language on an English browser",async({page})=>{
  await page.route("https://**/*",route=>route.request().isNavigationRequest()?route.fulfill({body:"Wallet fixture"}):route.abort());
  await page.goto("/pay/google/?lang=fr");
  await expect(page).toHaveURL(/wallet\/google[?]lang=fr(&|$)/);
});

for(const wallet of ["apple","google"])test(`mobile ${wallet}: direct wallet preference, no QR modal, no actual checkout`,async({page})=>{
  const outgoing:string[]=[];
  await page.route("https://**/*",r=>{if(r.request().isNavigationRequest()){outgoing.push(r.request().url());return r.fulfill({contentType:"text/html",body:"<h1>Mock wallet checkout</h1>"});}return r.abort();});
  await page.route(/\.(mp4|webm)(?:\?|$)/,r=>r.abort());
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
  await page.setViewportSize({width:390,height:844});
  await page.goto("/it/");
  await expect(page.locator("[data-wallet-overlay]")).toBeHidden();
  await page.locator(`[data-wallet-trigger=${wallet}]`).click();
  await expect(page).toHaveURL(new RegExp(`/v1/dodo/wallet/${wallet}\\?lang=it(?:&offer=week999)?$`));
  await expect(page.locator("h1")).toHaveText("Mock wallet checkout");
  expect(outgoing).toHaveLength(1);
});
