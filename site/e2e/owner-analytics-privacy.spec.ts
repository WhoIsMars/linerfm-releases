import {test,expect} from "@playwright/test";
import {STRIPE_CHECKOUT_URL,CHECKOUT_URL} from "../src/config/links";
// Every external URL is intercepted. No actual metrics, provider requests or orders.
test.use({serviceWorkers:"block"});
for(const blocked of [false,true])test(`explicit privacy choice, storage blocked=${blocked}`,async({page,baseURL})=>{
 const calls:string[]=[];
 await page.addInitScript((blocked)=>{
  Object.defineProperty(navigator,"webdriver",{get:()=>false});
  if(blocked){Object.defineProperty(window,"localStorage",{get(){throw Error("blocked")}});Object.defineProperty(window,"sessionStorage",{get(){throw Error("blocked")}})}
  else{localStorage.setItem("linerfm.tt-consent","granted");localStorage.setItem("linerfm.heycatch-consent-v1","granted");sessionStorage.setItem("lfm_sid","0123456789abcdef");sessionStorage.setItem("lfm_src","youtube");}
 },blocked);
 await page.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==="linerfm.xyz"){
   if(["image","media","font"].includes(route.request().resourceType()))return route.abort();
   const response=await route.fetch({url:new URL(u.pathname+u.search,baseURL).href,headers:{...route.request().headers(),host:new URL(baseURL!).host}});
   return route.fulfill({status:response.status(),headers:response.headers(),body:await response.body()});
  }
  if(u.hostname==="localhost"||u.hostname==="127.0.0.1")return route.continue();
  calls.push(u.href);return route.abort();
 });
 await page.goto("https://linerfm.xyz/?notrack=1",{waitUntil:"domcontentloaded"});
 const buy=page.locator("a[data-direct-checkout]").first();
 await expect.poll(async()=>new URL((await buy.getAttribute("href"))!).searchParams.get("notrack")).toBe("1");
 const q=new URL((await buy.getAttribute("href"))!).searchParams;
 expect(q.has("checkout[custom][src]")).toBe(false);expect(q.has("checkout[custom][sid]")).toBe(false);expect(q.has("checkout[custom][tt_consent]")).toBe(false);
 await page.waitForLoadState("networkidle");
 expect(calls.filter(u=>/\/hit$|analytics\.tiktok\.com|heycatch\.ai/.test(u))).toEqual([]);
 if(!blocked){expect(await page.evaluate(()=>[localStorage.getItem("lfm_notrack"),sessionStorage.getItem("lfm_sid"),sessionStorage.getItem("lfm_src")])).toEqual(["1",null,null]);}
});
test("phone checkout honors the privacy choice without carrying stale tab identifiers",async({page})=>{
 const calls:string[]=[];
 await page.addInitScript(()=>{sessionStorage.setItem("lfm_sid","old");sessionStorage.setItem("lfm_src","youtube")});
 await page.route("https://**/*",async route=>{calls.push(route.request().url());return route.fulfill({body:"Mock payment entry"})});
 await page.goto("/pay/?notrack=1");await expect(page).toHaveURL(`${STRIPE_CHECKOUT_URL}&notrack=1`);
 expect(calls).toEqual([`${STRIPE_CHECKOUT_URL}&notrack=1`]);
});
test("hidden phone fallback retains both payment options and no checkout until activated",async({page})=>{
 const calls:string[]=[];
 await page.addInitScript(()=>{Object.defineProperty(document,"prerendering",{configurable:true,value:true})});
 await page.route("https://**/*",async route=>{calls.push(route.request().url());return route.fulfill({body:"Mock payment entry"})});
 await page.goto("/pay/?notrack=1");
 await expect(page.locator("[data-phone-stripe]")).toHaveAttribute("href",`${STRIPE_CHECKOUT_URL}&notrack=1`);
 await expect(page.locator("[data-phone-paypal]")).toHaveAttribute("href",`${CHECKOUT_URL}?provider=lemon&notrack=1`);
 expect(calls).toEqual([]);
 await page.locator("[data-phone-paypal]").click();await expect(page).toHaveURL(`${CHECKOUT_URL}?provider=lemon&notrack=1`);
});

test("post-download purchase hint is private even before a click on its new links",async({page,context})=>{
 await context.route("https://**/*",route=>route.abort());
 await page.goto("/windows/?notrack=1");
 const store=page.locator("a[data-heycatch-download='windows-store']").first();
 await expect(store).toBeVisible();
 await store.click();
 const hint=page.locator("[data-offer-managed]").filter({has:page.locator("a[data-checkout-choice]")}).first();
 await expect(hint).toBeVisible();
 for(const a of await hint.locator("a.lemonsqueezy-button, a[data-direct-checkout]").all()){
  const q=new URL((await a.getAttribute("href"))!).searchParams;
  expect(q.get("notrack")).toBe("1");expect(q.has("checkout[custom][sid]")).toBe(false);expect(q.has("checkout[custom][src]")).toBe(false);
 }
});
