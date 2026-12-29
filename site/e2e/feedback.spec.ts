import {test,expect} from "@playwright/test";
const ENDPOINT="https://linerfm-site-stats.piccoletto.workers.dev/feedback";
const receipt="00a00000-0000-4000-8000-000000000001";
const locales=["en","it","es","fr","de"];
test("all five private feedback pages use no trackers, fit mobile and link from home",async({page})=>{
 const requests:string[]=[];
 await page.route("https://**/*",route=>{requests.push(route.request().url());return route.abort()});
 await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","granted");localStorage.setItem("linerfm.heycatch-consent-v1","granted")});
 for(const locale of locales){
  const prefix=locale==="en"?"/":"/"+locale+"/";
  await page.setViewportSize({width:320,height:667});
  await page.goto(prefix);
  await expect(page.locator("#feedback a")).toHaveAttribute("href",prefix+"feedback/");
  await expect(page.locator("footer a[href='"+prefix+"feedback/']")).toBeVisible();
  for(const width of [320,375,390,1440]){
   requests.length=0;
   await page.setViewportSize({width,height:width===375?812:900});
   await page.goto(prefix+"feedback/");
   await expect(page.locator("html")).toHaveAttribute("lang",locale);
   await expect(page.locator("meta[name=robots]")).toHaveAttribute("content","noindex, nofollow");
   await expect(page.locator("meta[name=referrer]")).toHaveAttribute("content","no-referrer");
   await expect(page.locator("script[src*='HeyCatchAnalytics'], #tt-consent, #week-offer")).toHaveCount(0);
   expect((await page.content()).includes("tracker.metricool.com")).toBe(false);
   const form=page.locator("[data-feedback-form]");
   await expect(form.locator("textarea")).toHaveAttribute("maxlength","2000");
   await expect(form.locator("input[name=email]")).not.toHaveAttribute("required",/.*/);
   await expect(form.locator("input[name=email]")).toHaveAttribute("inputmode","email");
   await expect(form.locator("button[type=submit]")).toBeEnabled();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
   await expect(page.locator("[data-language-switcher]")).toBeVisible();
   expect(requests).toEqual([]);
   if(locale==="en"&&[320,375,1440].includes(width)) await page.screenshot({path:`/tmp/linerfm-feedback-${width}.png`,fullPage:true,animations:"disabled"});
  }
 }
});
test("private form can submit anonymously or optionally provide contact; receipt only after actual mocked success",async({page})=>{
 const payloads:Record<string,unknown>[]=[];const other:string[]=[];
 await page.route("https://**/*",route=>{if(route.request().url()!==ENDPOINT){other.push(route.request().url());return route.abort();}payloads.push(JSON.parse(route.request().postData()!));expect(route.request().method()).toBe("POST");expect(route.request().headers()["content-type"]).toBe("text/plain");return route.fulfill({status:201,contentType:"application/json",body:JSON.stringify({receipt})})});
 await page.goto("/feedback/");
 const form=page.locator("[data-feedback-form]");
 await form.locator("select[name=category]").selectOption("idea");
 await form.locator("textarea").fill("Synthetic private suggestion");
 await expect(form.locator("[data-feedback-count]")).toHaveText("Synthetic private suggestion".length+"/2000");
 await form.locator("button[type=submit]").click();
 await expect(form.locator("[data-feedback-success]")).toBeVisible();
 await expect(form.locator("[data-feedback-receipt]")).toHaveText(receipt);
 expect(payloads[0]).toEqual({category:"idea",platform:"",locale:"en",message:"Synthetic private suggestion",email:"",website:""});
 await form.locator("[data-feedback-again]").click();
 await form.locator("select[name=category]").selectOption("bug");
 await form.locator("select[name=platform]").selectOption("windows");
 await form.locator("textarea").fill("Another synthetic message");
 await form.locator("input[name=email]").fill("synthetic@example.test");
 await form.locator("button[type=submit]").click();
 await expect(form.locator("[data-feedback-success]")).toBeVisible();
 expect(payloads[1]).toEqual({category:"bug",platform:"windows",locale:"en",message:"Another synthetic message",email:"synthetic@example.test",website:""});
 expect(page.url()).not.toContain("synthetic");expect(other).toEqual([]);
 expect(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}))).not.toContain("synthetic");
});
test("submission failure and invalid receipt never pretend success; preserve input, no tracking",async({page})=>{
 let status=429;let calls=0;
 await page.route("https://**/*",route=>route.request().url()===ENDPOINT?(calls++,route.fulfill({status,contentType:"application/json",body:'{"receipt":"invalid"}'})):route.abort());
 await page.goto("/feedback/");
 const form=page.locator("[data-feedback-form]");
 await form.locator("select[name=category]").selectOption("general");
 await form.locator("textarea").fill("Keep this synthetic message");
 await form.locator("button[type=submit]").click();
 await expect(form.locator("[data-feedback-error]")).toContainText(/Too many submissions/);
 await expect(form.locator("textarea")).toHaveValue("Keep this synthetic message");
 status=503;await form.locator("button[type=submit]").click();await expect(form.locator("[data-feedback-error]")).toContainText(/couldn't save/);
 status=201;await expect(form.locator("button[type=submit]")).toBeEnabled();await form.locator("button[type=submit]").click();await expect(form.locator("[data-feedback-error]")).toContainText(/couldn't save/);
 await expect(form.locator("[data-feedback-success]")).toBeHidden();expect(calls).toBe(3);
});
test("no-JS feedback cannot accidentally submit to the URL and offers direct support",async({browser})=>{
 const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:375,height:812}});
 const page=await context.newPage();await page.goto("/feedback/");
 await expect(page.locator("[data-feedback-form] button[type=submit]")).toBeDisabled();
 await expect(page.getByText("Enable JavaScript to send feedback, or contact support.")).toBeVisible();
 await expect(page.locator("a[href='mailto:hello@linerfm.xyz']")).toBeVisible();
 await context.close();
});
test("private feedback privacy disclosure and sitemap exclusion",async({request})=>{
 const res=await request.get("/privacy/");expect((await res.text())).toContain("Private website feedback");
 const sitemap=await request.get("/sitemap-0.xml");expect((await sitemap.text())).not.toMatch(/<loc>[^<]*\/feedback\//);
});
