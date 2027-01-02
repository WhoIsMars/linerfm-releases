import { test, expect } from "@playwright/test";
import { weekOfferStart, weekOfferEnd } from "../src/lib/week-offer";
const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130 Safari/537.36";
const win = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36";
const phone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const release = { tag_name: "v2.3.4", html_url: "https://example.test/", assets: [{name:"LinerFM_2.3.4_aarch64.dmg",size:34000000,browser_download_url:"https://example.test/Mac-arm.dmg"}] };
for(const target of [{name:"Windows",width:1440,height:900,ua:win},{name:"Mac",width:1280,height:800,ua:mac},{name:"phone",width:390,height:844,ua:phone},{name:"small phone",width:320,height:740,ua:phone}]) {
  test(`widget proof, download and licensed price: ${target.name}`,async({browser},testInfo)=>{
    const mobile=target.width<500;
    const context=await browser.newContext({viewport:{width:target.width,height:target.height},userAgent:target.ua,isMobile:mobile,hasTouch:mobile,reducedMotion:"reduce"});
    const page=await context.newPage();
    const nonlocal:string[]=[];
    await page.route("https://**/*",r=>{nonlocal.push(r.request().url());return r.request().url().startsWith("https://api.github.com/")?r.fulfill({json:release}):r.abort();});
    await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
    await page.clock.setFixedTime(weekOfferStart+60000);
    await page.goto("/now-playing-widget/");
    const hero=page.locator(".widget-hero"),video=hero.locator("video"),buy=hero.locator(".purchase-cta"),price=hero.locator(".widget-license"),deadline=hero.locator(".widget-deadline"),mail=hero.locator(".widget-mail"),demo=hero.locator(".widget-download a").first();
    await expect(hero).toBeVisible();await expect(video).toBeVisible();await expect(hero.locator("video source").first()).toHaveAttribute("src","/video/clip-windows.webm");
    await expect(video).toHaveAttribute("poster","/video/clip-windows.jpg");
    await expect(video).toHaveJSProperty("muted",true);
    await expect(video).toHaveJSProperty("paused",true);
    await expect(price).toContainText("€9.99 once · No subscription");
    await expect(deadline).toBeVisible();await expect(deadline.locator("[data-week-offer-deadline]")).toHaveText((await page.locator("[data-week-offer-source]").textContent())!.trim());
    await expect(buy).toContainText("€9.99");await expect(buy).toHaveAttribute("href",/provider=stripe.*offer=week999/);
    await expect(hero.locator(".widget-demo-note")).toContainText("paid license");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(target.width);
    const b=await video.boundingBox(),v=await hero.locator(".widget-value").boundingBox(),a=await hero.locator(".widget-actions").boundingBox();
    expect(b!.y+b!.height).toBeLessThan(v!.y);
    if(mobile){await expect(mail).toBeVisible();await expect(mail).toHaveAttribute("href","/#lead-download-panel");await expect(demo).toBeHidden();expect(b!.y+b!.height).toBeLessThan(a!.y);}
    else{await expect(mail).toBeHidden();await expect(demo).toContainText(`Download LinerFM · ${target.name}`);expect(b!.x).toBeGreaterThan(a!.x+a!.width-1);}
    await page.screenshot({path:`/private/tmp/liner-widget-${target.width}-review.png`,animations:"disabled"});
    await page.clock.setFixedTime(weekOfferEnd);await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
    await expect(price).toContainText("€13.49 once · No subscription");await expect(deadline).toBeHidden();await expect(buy).not.toContainText("€9.99");await expect(buy).not.toHaveAttribute("href",/offer=week999/);
    if(mobile){await mail.click();await expect.poll(()=>new URL(page.url()).hash).toBe("#lead-download-panel");await expect(page.locator("#lead-download-panel form[data-lead]")).toBeVisible();await expect(page.locator("#lead-download-panel input[type=email]")).toBeInViewport();expect(nonlocal.some(url=>url.includes("/lead"))).toBe(false);}
    await context.close();
  });
}
