import {test, expect} from "@playwright/test";
const hcKey="linerfm.heycatch-consent-v1";
const ingest="in.heycatch.ai";
async function recordOnly(page:import('@playwright/test').Page) {
  const requests:{method:string;url:string;body:string}[]=[];
  const init:string[]=[];
  page.on("console",message=>{if(message.text().includes("[HeyCatch] SDK"))init.push(message.text())});
  await page.route("https://**/*",async r=>{
    const u=new URL(r.request().url());
    if(u.hostname===ingest){requests.push({method:r.request().method(),url:u.pathname,body:r.request().postData()??""});return r.fulfill({status:200,contentType:"application/json",headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS"},body:"{}"});}
    if(u.hostname.endsWith("workers.dev") && u.pathname==="/newsletter/subscribe")return r.fulfill({status:200,body:"{}"});
    return r.abort();
  });
  await page.emulateMedia({reducedMotion:"reduce"});
  return {requests,init};
}

test("SDK prod entry, no HeyCatch network or identifiers before separate consent",async({page})=>{
  const {requests,init}=await recordOnly(page);
  await page.addInitScript(()=>localStorage.setItem("linerfm.tt-consent","granted"));
  await page.goto("/?utm_source=reddit&utm_campaign=heycatch&utm_content=r");
  await expect(page.locator("#tt-consent")).toBeVisible();
  await expect.poll(()=>init.length).toBe(1);
  expect(init[0]).toMatch(/SDK v0\.8\.6 \(prod\)/);
  expect(requests).toHaveLength(0);
  expect(await page.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)].filter(k=>k.startsWith("ph_")||k.includes("posthog")))).toEqual([]);
  await page.locator("[data-consent-customize]").click();
  await expect(page.locator("[data-tiktok-choice]")).toBeChecked();
  await expect(page.locator("[data-heycatch-choice]")).not.toBeChecked();
  await page.locator("[data-consent-save]").click();
  await expect(page.locator("#tt-consent")).toBeHidden();
  expect(await page.evaluate(key=>localStorage.getItem(key),hcKey)).toBe("denied");
  expect(requests).toHaveLength(0);
});

test("only HeyCatch consent creates SDK identifiers, and withdrawing stops capture",async({page})=>{
  const {requests,init}=await recordOnly(page);
  await page.goto("/?utm_source=reddit&utm_campaign=heycatch&utm_content=r&ttclid=secret-test-value");
  await expect(page.locator("#tt-consent")).toBeVisible();
  await expect.poll(()=>init.length).toBe(1);
  await page.locator("[data-consent-customize]").click();
  await page.locator("[data-heycatch-choice]").check();
  await expect(page.locator("[data-tiktok-choice]")).not.toBeChecked();
  await page.locator("[data-consent-save]").click();
  await expect(page.locator("#tt-consent")).toBeHidden();
  expect(await page.evaluate(key=>localStorage.getItem(key),hcKey)).toBe("granted");
  expect(await page.evaluate(()=>localStorage.getItem("linerfm.tt-consent"))).toBe("denied");
  // The SDK filters automated browser traffic; test real SDK persistence, not fake ingestion.
  await expect.poll(()=>page.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith("ph_")))).toBe(true);
  await page.goto("/privacy/");
  await expect.poll(()=>init.length).toBe(2);
  await page.locator("[data-cookie-settings]").click();
  await expect(page.locator("[data-heycatch-choice]")).toBeChecked();
  await page.locator("[data-heycatch-choice]").uncheck();
  await page.locator("[data-consent-save]").click();
  expect(await page.evaluate(key=>localStorage.getItem(key),hcKey)).toBe("denied");
  await page.goto("/lyrics/");
  await expect.poll(()=>init.length).toBe(3);
  expect(await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith("ph_")))).toEqual([]);
  const count=requests.length;
  await page.getByRole("heading",{level:1}).click();
  expect(requests.length).toBe(count);
});

for (const path of ["/bye/","/thanks/","/newsletter/confirm/","/newsletter/unsubscribe/"]) {
  test(`${path} deliberately excludes the SDK`,async({page})=>{
    const {requests,init}=await recordOnly(page);
    await page.addInitScript(key=>{localStorage.setItem(key,"granted");localStorage.setItem("linerfm.tt-consent","denied")},hcKey);
    await page.goto(path);
    await expect(page.locator("[data-heycatch-choice]")).toHaveCount(0);
    expect(init).toHaveLength(0);expect(requests).toHaveLength(0);
  });
}

test("owner no-track overrides previously granted consent",async({page})=>{
 const {requests,init}=await recordOnly(page);
 await page.addInitScript(key=>{localStorage.setItem(key,"granted");localStorage.setItem("linerfm.tt-consent","denied")},hcKey);
 await page.goto("/?notrack=1");await expect.poll(()=>init.length).toBe(1);await expect(page.locator("#tt-consent")).toBeHidden();expect(requests).toHaveLength(0);
});

test("all localized consent choices fit mobile",async({page})=>{
 await recordOnly(page);for(const locale of ["","it/","es/","fr/","de/"]){await page.setViewportSize({width:320,height:667});await page.goto("/"+locale);await expect(page.locator("#tt-consent")).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await page.locator("[data-consent-customize]").click();await expect(page.locator("[data-heycatch-choice]")).toBeVisible();expect(await page.evaluate(()=>{const r=document.querySelector("#tt-consent")!.getBoundingClientRect();return r.top>=0&&r.right<=innerWidth+1})).toBe(true);if(locale==="it/")await page.screenshot({path:"/tmp/linerfm-heycatch-consent-it-320.png",animations:"disabled"});}
});

test("actual short routes forward attribution with no consent event, preserve /tt",async({page})=>{
 const {requests}=await recordOnly(page);
 for(const [code,platform] of [["x","x"],["i","instagram"],["t","tiktok"],["9",null]]){await page.goto("/"+code);await expect.poll(()=>new URL(page.url()).searchParams.get("utm_content")).toBe(code);const url=new URL(page.url());expect(url.pathname).toBe("/");expect(url.searchParams.get("utm_campaign")).toBe("heycatch");expect(url.searchParams.get("utm_source")).toBe(platform);}
 await page.goto("/tt");await expect.poll(()=>new URL(page.url()).searchParams.get("src")).toBe("tiktok");expect(requests).toHaveLength(0);
});
