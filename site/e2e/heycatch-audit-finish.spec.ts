import {test, expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {weekOfferStart} from "../src/lib/week-offer";
import {MS_STORE_URL} from "../src/config/links";
const locales=["en","it","es","fr","de"] as const;
test.beforeEach(async({page})=>{
 await page.route("https://**/*",route=>route.abort());
 await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied")});
 await page.emulateMedia({reducedMotion:"reduce"});
 await page.clock.setFixedTime(weekOfferStart+60000);
});
for (const locale of locales) test(`${locale}: real Windows capture, meaningful image alt, mobile targets, support and metadata`,async({page})=>{
 const messages=JSON.parse(readFileSync(new URL(`../src/i18n/${locale}.json`,import.meta.url),"utf8"));
 for (const width of [320,375,390,1440]) {
  const height=width===375?812:width===320?667:900;
  await page.setViewportSize({width,height});
  await page.goto("/"+(locale==="en"?"":locale+"/"));
  await expect(page).toHaveTitle(messages.meta.title);
  expect(messages.meta.title.length).toBeLessThanOrEqual(60);
  await expect(page.locator("meta[name=description]")).toHaveAttribute("content",messages.meta.description);
  await expect(page.locator('link[rel="describedby"]')).toHaveAttribute("href","/llms.txt");
  const rect=await page.locator(".nav-purchase").boundingBox();expect(rect!.y+rect!.height).toBeLessThan(height);
  if(width<640) {
   for(const selector of [".nav-purchase",".nav-home",".nav-discord",".nav-download","[data-language-switcher] summary"]) {
    const r=await page.locator(selector).boundingBox();expect(r!.width).toBeGreaterThanOrEqual(43.5);expect(r!.height).toBeGreaterThanOrEqual(43.5);expect(r!.x+r!.width).toBeLessThanOrEqual(width+1);
   }
   for(const input of ["#lead-download","#newsletter-email"]) {
    const el=page.locator(input);await expect(el).toHaveAttribute("type","email");await expect(el).toHaveAttribute("inputmode","email");
   }
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  const proof=page.locator("[data-windows-proof]");await expect(proof).toHaveAttribute("href",locale==="en"?"/windows/":`/${locale}/windows/`);
  await expect(proof.locator("img")).toHaveAttribute("src","/video/clip-windows.jpg");
  await expect(proof.locator("img")).toHaveAttribute("alt",messages.hero.windowsProofAlt);
  await proof.scrollIntoViewIfNeeded();
  await expect.poll(()=>proof.locator("img").evaluate((img:HTMLImageElement)=>img.complete&&img.currentSrc.endsWith("/video/clip-windows-thumb.webp")&&img.naturalWidth===640)).toBe(true);
  const photos=page.locator("#top [data-license-value] img");
  for(const image of await photos.all()){await image.scrollIntoViewIfNeeded();await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.complete&&img.currentSrc.endsWith("-thumb.webp")&&img.naturalWidth===320)).toBe(true);expect(await image.evaluate(img=>img.getBoundingClientRect().width)).toBeLessThanOrEqual(92);}
  const alts=await photos.evaluateAll(images=>images.map(img=>img.getAttribute("alt")));
  expect(alts).toEqual([messages.value.desktopAlt,messages.value.controlsAlt,messages.value.screenAlt,messages.value.aiAlt]);
  const community=page.locator("[data-community-proof]");
  await expect(community.getByRole("heading")).toHaveText(messages.pricing.communityTitle);
  await expect(community.locator("blockquote")).toHaveText(["“The sidebar feature is amazing btw!”","“me and my friend […] love this plugin”","“i love this project so much that i cant express this thru text 😭”"]);
  await expect(community.locator(":scope > p")).toHaveText(messages.pricing.communityDisclosure);
  await expect(community.locator(".community-private-excerpt p")).toHaveText(messages.pricing.communityPermission);
  await expect(community.locator("img, a, [data-rating]")).toHaveCount(0);
  expect(await community.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1;})).toBe(true);
  const support=page.locator("[data-support-proof]");
  await expect(support.locator("a[href='mailto:hello@linerfm.xyz']")).toBeVisible();
  await expect(support.locator(`a[href='${MS_STORE_URL}']`)).toBeVisible();
  await expect(support.locator("a[href='/changelog/']")).toBeVisible();
  if(locale==="en"&&[320,375,1440].includes(width)) {
   await community.screenshot({path:`/tmp/linerfm-community-proof-${width}.png`,animations:"disabled"});
   await proof.screenshot({path:`/tmp/linerfm-windows-proof-${width}.png`,animations:"disabled"});
   await page.evaluate(()=>scrollTo(0,0)); await page.screenshot({path:`/tmp/linerfm-audit-home-${width}.png`,animations:"disabled"});
  }
 }
});
test("existing mini-player page includes three authentic setup images and useful evergreen guidance",async({page})=>{
 await page.setViewportSize({width:375,height:812});
 await page.goto("/now-playing-widget/");
 await expect(page.getByRole("heading",{name:"How to choose a desktop music mini player"})).toBeVisible();
 const guides=page.locator("section[aria-labelledby='mini-player-setups']");
 await expect(guides.locator("figure")).toHaveCount(3);
 for (const image of await guides.locator("img").all()){await expect(image).toHaveAttribute("alt",/.+/);await image.scrollIntoViewIfNeeded();await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);}
 await expect(page.getByRole("heading",{name:"A quick checklist before you buy"})).toBeVisible();
 await expect(page.locator("meta[name=description]")).toHaveAttribute("content",/desktop music mini player/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);
 await guides.screenshot({path:"/tmp/linerfm-miniplayer-375.png",animations:"disabled"});
});
test("curated llms.txt has real canonical resources and no invented reviews or hardcoded price",async({request})=>{
 const res=await request.get("/llms.txt");expect(res.ok()).toBe(true);
 const content=await res.text();expect(content.startsWith("# LinerFM\n")).toBe(true);expect(content).not.toMatch(/€\s*\d|4\.9 stars|5 stars/);
 expect(content).toContain("one-time license");
 for(const match of content.matchAll(/\]\(https:\/\/linerfm\.xyz\/([^)]*)\)/g)) {
  const result=await request.get("/"+match[1].split("#")[0]);expect(result.ok()).toBe(true);
 }
});
