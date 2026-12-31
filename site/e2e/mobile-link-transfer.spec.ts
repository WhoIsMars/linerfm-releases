import { test, expect } from "@playwright/test";
const phone="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const locales=["en","it","es","fr","de"];
test.use({viewport:{width:390,height:812},isMobile:true,hasTouch:true,userAgent:phone,reducedMotion:"reduce"});
for(const locale of locales)test("mobile link transfer without email or checkout: "+locale,async({page})=>{
  const external:string[]=[];
  await page.route("https://**/*",route=>{external.push(route.request().url());return route.abort()});
  await page.addInitScript(()=>{
    (window as any).copied=[];(window as any).shares=[];
    Object.defineProperty(navigator,"clipboard",{value:{writeText:async(value:string)=>{(window as any).copied.push(value)}},configurable:true});
    Object.defineProperty(navigator,"canShare",{value:()=>true,configurable:true});
    Object.defineProperty(navigator,"share",{value:async(data:ShareData)=>{(window as any).shares.push(data)},configurable:true});
    localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");
  });
  const prefix=locale==="en"?"/":"/"+locale+"/";
  await page.goto(prefix+"?src=synthetic-test&sid=never-transfer#lead-download-panel");
  const section=page.locator("[data-desktop-transfer]");
  const url="https://linerfm.xyz"+prefix+"#download";
  await expect(section.locator("[data-transfer-share]")).toBeVisible();
  await expect(section.locator("[data-transfer-copy]")).toBeVisible();
  await expect(section.locator("[data-transfer-manual]")).toBeHidden();
  await section.locator("[data-transfer-share]").click();
  expect(await page.evaluate(()=>(window as any).shares.map((s:ShareData)=>s.url))).toEqual([url]);
  await section.locator("[data-transfer-copy]").click();
  await expect(section.locator("[data-transfer-status]")).toBeVisible();
  expect(await page.evaluate(()=>(window as any).copied)).toEqual([url]);
  await expect(page.locator("form[data-lead] input[type=email]")).toBeVisible();
  expect(external.some(u=>u.includes("/lead")||u.includes("/buy?"))).toBe(false);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});
test("working manual fallback when browser share and clipboard are unsupported",async({page})=>{
  await page.route("https://**/*",r=>r.abort());
  await page.addInitScript(()=>{
    for(const key of ["share","canShare","clipboard"])Object.defineProperty(navigator,key,{value:undefined,configurable:true});
  });
  await page.goto("/#lead-download-panel");
  const section=page.locator("[data-desktop-transfer]");
  await expect(section.locator("[data-transfer-share]")).toBeHidden();
  await expect(section.locator("[data-transfer-copy]")).toBeHidden();
  await expect(section.locator("[data-transfer-manual]")).toContainText("https://linerfm.xyz/#download");
  await expect(section.locator("[data-transfer-manual]")).toBeVisible();
});
test("share cancel is quiet; failed copy exposes selectable canonical link",async({page})=>{
  await page.route("https://**/*",r=>r.abort());
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,"share",{value:async()=>{throw new DOMException("cancel","AbortError")},configurable:true});
    Object.defineProperty(navigator,"canShare",{value:()=>true,configurable:true});
    Object.defineProperty(navigator,"clipboard",{value:{writeText:async()=>{throw new DOMException("denied","NotAllowedError")}},configurable:true});
  });
  await page.goto("/#lead-download-panel");
  const section=page.locator("[data-desktop-transfer]");
  await section.locator("[data-transfer-share]").click();
  await expect(section.locator("[data-transfer-status]")).toBeHidden();
  await section.locator("[data-transfer-copy]").click();
  await expect(section.locator("[data-transfer-manual]")).toBeVisible();
  await expect(section.locator("[data-transfer-status]")).toContainText("manually");
  await expect(section.locator(".lead-transfer-url")).toHaveText("https://linerfm.xyz/#download");
});
test("existing opt-in email request remains functional; no request on opening transfer panel",async({page})=>{
  const posts:string[]=[];
  await page.route("https://**/*",route=>{
    if(route.request().url().endsWith("/lead")){
      expect(route.request().method()).toBe("POST");
      posts.push(route.request().postData()??"");
      return route.fulfill({status:204,headers:{"Access-Control-Allow-Origin":"*"}});
    }
    return route.abort();
  });
  await page.setViewportSize({width:320,height:812});
  await page.goto("/?src=synthetic-test#lead-download-panel");
  expect(posts).toHaveLength(0);
  const form=page.locator("form[data-lead]");
  await expect(form.locator("input[type=email]")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
  await form.locator("input[type=email]").fill("synthetic@example.test");
  await form.getByRole("button").click();
  await expect(form.locator("[data-lead-done]")).toBeVisible();
  expect(posts).toHaveLength(1);
  expect(JSON.parse(posts[0])).toEqual({e:"synthetic@example.test",s:"synthetic-test"});
  await expect(page.locator("#top a.purchase-cta")).toHaveAttribute("href",/^https:\/\/linerfm-license\.piccoletto\.workers\.dev\/buy\?/);
});
for(const width of [320,390])test("mobile transfer anchor clears the sticky header during and after offer "+width,async({page})=>{
  await page.route("https://**/*",route=>route.abort());
  await page.setViewportSize({width,height:812});
  for(const time of ["2026-12-31T17:50:00Z","2027-01-05T08:01:00Z"]){
    await page.clock.setFixedTime(new Date(time));
    await page.goto("/");
    const buy=page.locator("#top a.purchase-cta");
    const email=page.locator("#top [data-mobile-email-link]");
    await expect(buy).toBeVisible();
    await expect(buy).toContainText(time.includes("2026")?/9[.,]99/:/13[.,]49/);
    await email.click();
    await expect.poll(()=>new URL(page.url()).hash).toBe("#lead-download-panel");
    await expect.poll(()=>page.evaluate(()=>{
      const panel=document.querySelector<HTMLElement>("#lead-download-panel")!;
      const nav=document.querySelector<HTMLElement>(".nav-shell")!;
      return panel.getBoundingClientRect().top>=nav.getBoundingClientRect().bottom+6;
    })).toBe(true);
    await expect(page.locator("#lead-download-panel h3")).toBeInViewport();
    await expect(page.locator("#lead-download-panel input[type=email]")).toBeInViewport();
  }
});
