import {test, expect, type Page} from "@playwright/test";
const key="linerfm.heycatch-consent-v1";
const repo="https://github.com/WhoIsMars/linerfm-releases/releases/download/v2.3.3/";
const release={tag_name:"v2.3.3",html_url:repo,assets:[
 {name:"LinerFM_2.3.3_aarch64.dmg",size:30e6,browser_download_url:repo+"LinerFM_2.3.3_aarch64.dmg"},
 {name:"LinerFM_2.3.3_x64.dmg",size:30e6,browser_download_url:repo+"LinerFM_2.3.3_x64.dmg"},
 {name:"LinerFM_2.3.3_x64-setup.exe",size:30e6,browser_download_url:repo+"LinerFM_2.3.3_x64-setup.exe"},
]};
const mockModule=`
 window.__hcCalls=[];
 export const analytics={
 init(){window.__hcInits=(window.__hcInits||0)+1;},
 optInCapturing(){}, optOutCapturing(){}, trackEvent(name,properties){window.__hcCalls.push({name,properties});}
 };
`;
type Capture={name:string;properties:Record<string,unknown>};
async function setup(page:Page,grant:boolean,now:string) {
 await page.clock.setFixedTime(new Date(now));
 await page.emulateMedia({reducedMotion:"reduce"});
 await page.addInitScript(({key,grant})=>{
   localStorage.setItem("linerfm.tt-consent","denied");
   localStorage.setItem(key,grant?"granted":"denied");
   // Stop every actual external navigation. User-intent click still executes
   // site's first-party handlers and SDK's capture listener, but no network.
   document.addEventListener("click",event=>{
     if ((event.target as Element)?.closest("a[href^='https:']")) event.preventDefault();
   });
 },{key,grant});
 await page.route(/\/node_modules\/.*@heycatch(?:_sdk|\/sdk).*\.js(?:\?|$)/,r=>r.fulfill({contentType:"application/javascript",body:mockModule}));
 await page.route("https://**/*",route=>route.request().url().startsWith("https://api.github.com/")?route.fulfill({json:release}):route.abort());
}
const captured=(page:Page)=>page.evaluate(()=>((window as unknown as {__hcCalls?:Capture[]}).__hcCalls??[]));
const ready=async(page:Page)=>expect.poll(()=>page.evaluate(()=>((window as unknown as {__hcInits?:number}).__hcInits??0))).toBe(1);
test("trusted clicks report real regular price and selected installers, not page navigation",async({page})=>{
 await setup(page,true,"2026-12-28T15:00:00Z");
 await page.goto("/?src=reddit&utm_campaign=heycatch&utm_content=r&sid=secret&email=private%40example.test");
 await ready(page);
 const buy=page.locator("#top a.purchase-cta");
 await expect(buy).toContainText("13.49");
 expect(await captured(page)).toEqual([]);
 await buy.evaluate(a=>(a as HTMLElement).click()); // artificial click must not count
 expect(await captured(page)).toEqual([]);
 await buy.click();
 await page.locator("header a.nav-purchase").click();
 await page.locator("#top a[data-direct-checkout][href*='provider=stripe']").click();
 await page.locator("#top a[data-heycatch-download='apple-silicon']").click();
 await page.locator("#top a[data-heycatch-download='intel']").click();
 await page.locator("#top a[data-heycatch-download='windows']").click();
 await page.locator("#top a[data-heycatch-download='windows-store']").click();
 const events=await captured(page);
 expect(events).toEqual([
  {name:"buy_clicked",properties:{placement:"hero",provider:"choice",price_shown:13.49,currency:"EUR"}},
  {name:"buy_clicked",properties:{placement:"nav",provider:"choice",price_shown:13.49,currency:"EUR"}},
  {name:"buy_clicked",properties:{placement:"hero",provider:"stripe",price_shown:13.49,currency:"EUR"}},
  {name:"download_clicked",properties:{platform:"macos_apple_silicon",destination:"github_installer"}},
  {name:"download_clicked",properties:{platform:"macos_intel",destination:"github_installer"}},
  {name:"download_clicked",properties:{platform:"windows",destination:"github_installer"}},
  {name:"download_clicked",properties:{platform:"windows",destination:"microsoft_store"}},
 ]);
 expect(JSON.stringify(events)).not.toMatch(/secret|https:|example.test|sid|reddit/);
});
test("discount price reflects actual localized UI and old struck-out price is ignored",async({page})=>{
 await setup(page,true,"2026-12-29T12:00:00Z");
 await page.goto("/it/");
 await ready(page);
 const buy=page.locator("#top a.purchase-cta");
 await expect(buy.locator(".purchase-amount span")).toHaveText("9,99 €");
 await buy.click();
 await page.locator("#pricing a.lemonsqueezy-button").click();
 await page.locator("#pricing a[data-direct-checkout][href*='provider=lemon']").click();
 expect(await captured(page)).toEqual([
  {name:"buy_clicked",properties:{placement:"hero",provider:"choice",price_shown:9.99,currency:"EUR"}},
  {name:"buy_clicked",properties:{placement:"pricing",provider:"choice",price_shown:9.99,currency:"EUR"}},
  {name:"buy_clicked",properties:{placement:"pricing",provider:"lemon",price_shown:9.99,currency:"EUR"}},
 ]);
});
test("consent denial, withdrawal, notrack and noindex pages cannot emit named events",async({page})=>{
 await setup(page,false,"2026-12-29T12:00:00Z");
 await page.goto("/"); await ready(page);
 const buy=page.locator("#top a.purchase-cta");
 await buy.click(); expect(await captured(page)).toEqual([]);
 await page.evaluate(key=>{ localStorage.setItem(key,"granted"); window.dispatchEvent(new Event("linerfm:heycatch-consent")); },key);
 await buy.click(); expect(await captured(page)).toHaveLength(1);
 await page.evaluate(key=>{ localStorage.setItem(key,"denied"); window.dispatchEvent(new Event("linerfm:heycatch-consent")); },key);
 await buy.click(); expect(await captured(page)).toHaveLength(1);
 await page.evaluate(key=>localStorage.setItem(key,"granted"),key);
 await page.goto("/?notrack=1"); await ready(page);
 await page.locator("#top a.purchase-cta").click(); expect(await captured(page)).toEqual([]);
 await page.goto("/thanks/"); expect(await captured(page)).toEqual([]);
 expect(await page.evaluate(()=>("__hcInits" in window))).toBe(false);
});
test("generic fallback, phone jump and preview playback are not actual downloads or app demos",async({page})=>{
 await setup(page,true,"2026-12-29T12:00:00Z");
 await page.route("https://api.github.com/**",r=>r.abort());
 await page.goto("/"); await ready(page);
 await page.locator("#top a[href*='/releases/latest']").click();
 await page.locator("header a.nav-download").click();
 await page.locator("#top [data-video-toggle]").first().click();
 expect(await captured(page)).toEqual([]);
});
