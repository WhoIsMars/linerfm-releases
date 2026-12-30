import { test, expect } from "@playwright/test";
import { CHECKOUT_URL, MS_STORE_URL } from "../src/config/links";
import { weekOfferStart } from "../src/lib/week-offer";

const release = { tag_name:"v2.3.3", html_url:"https://example.test/release", assets:[
  { name:"LinerFM_2.3.3_aarch64.dmg", size:34000000, browser_download_url:"https://example.test/mac.dmg" },
  { name:"LinerFM_2.3.3_x64.dmg", size:38000000, browser_download_url:"https://example.test/intel.dmg" },
  { name:"LinerFM_2.3.3_x64-setup.exe", size:34000000, browser_download_url:"https://example.test/windows-setup.exe" },
] };
for (const locale of ["en","it","fr","es","de"] as const) test(`${locale}: compact Windows hero shows platform-specific purchase and real proof`, async({page}) => {
  await page.route("https://**/*", r=>r.abort());
  await page.route("**/api.github.com/**", r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify(release)}));
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied");});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.clock.setFixedTime(weekOfferStart+60000);
  const path = locale === "en" ? "/windows/" : `/${locale}/windows/`;
  for(const [width,height] of [[1280,720],[1440,900],[320,667],[390,844]]) {
    await page.setViewportSize({width,height}); await page.goto(path);
    const hero=page.locator("#top"), video=hero.locator("[data-windows-hero-proof]"), title=hero.locator("h1"), buy=hero.locator("a.purchase-cta"), store=hero.locator(`a[href="${MS_STORE_URL}"]`);
    await expect(hero.locator('a[href$=".exe"]')).toBeVisible();
    const [v,t,c,s]=await Promise.all([video.boundingBox(),title.boundingBox(),buy.boundingBox(),store.boundingBox()]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    expect(await hero.locator('a[href$=".dmg"]').count()).toBe(0);
    if(width>=768) {
      expect(v!.x).toBeGreaterThan(t!.x+t!.width/2);
      expect(v!.y+v!.height).toBeLessThan(height);
      expect(c!.y+c!.height).toBeLessThan(height);
      expect(s!.y+s!.height).toBeLessThan(height);
    } else {
      expect(v!.y).toBeLessThan(t!.y);
      expect(c!.y+c!.height).toBeLessThan(height);
      expect(s!.y+s!.height).toBeLessThan(height+24);
    }
    await expect(hero.locator("video")).toHaveAttribute("width","960");
    await expect(hero.locator("video")).toHaveAttribute("height","540");
    await expect(hero.locator('video source[type="video/webm"]')).toHaveAttribute("src",/windows-hero-2026-12-30\.webm$/);
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href","https://linerfm.xyz"+path);
    await expect(page.locator(".nav-download")).toHaveAttribute("href","#windows-download");
    await expect(buy).toContainText(/9[.,]99/);
    for (const [link, provider] of [[buy,"stripe"],[hero.locator("[data-lemon-shortcut]"),"lemon"],[hero.locator("[data-checkout-choice]"),null]] as const) {
      await expect(link).toBeVisible();
      const u=new URL((await link.getAttribute("href"))!);
      expect(u.origin+u.pathname).toBe(CHECKOUT_URL); expect(u.searchParams.get("provider")).toBe(provider); expect(u.searchParams.get("offer")).toBe("week999");
    }
  }
});
