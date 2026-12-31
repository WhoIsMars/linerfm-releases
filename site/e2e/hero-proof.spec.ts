import { test, expect } from "@playwright/test";
import { heroProofCopy } from "../src/lib/hero-proof-copy";
import type { Locale } from "../src/i18n";
test.beforeEach(async({page})=>{
  await page.route("**/*",route=>{
    const hostname=new URL(route.request().url()).hostname;
    if(hostname==="api.github.com")return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({tag_name:"v2.3.4", html_url:"https://example.test/release", assets:[{name:"LinerFM_2.3.4_aarch64.dmg",size:34700000,browser_download_url:"https://example.test/mac-aarch64.dmg"},{name:"LinerFM_2.3.4_x64.dmg",size:38000000,browser_download_url:"https://example.test/mac-x64.dmg"},{name:"LinerFM_2.3.4_x64-setup.exe",size:31400000,browser_download_url:"https://example.test/windows-setup.exe"}]})});
    return hostname==="localhost"||hostname==="127.0.0.1"?route.continue():route.abort();
  });
  await page.clock.setFixedTime(new Date("2026-12-31T14:30:00Z"));
  await page.emulateMedia({reducedMotion:"reduce"});
});
for(const locale of Object.keys(heroProofCopy) as Locale[]){
  test(`${locale}: real proof and purchase remain accessible at desktop and mobile widths`,async({page})=>{
    const copy=heroProofCopy[locale];
    await page.setViewportSize({width:1440,height:900});
    await page.goto(locale==="en"?"/":`/${locale}/`);
    const hero=page.locator("#top");
    const proof=hero.locator("[data-hero-proof]");
    const video=proof.locator("video");
    await expect(video).toHaveAttribute("src",/media\/hero\.mp4$/);
    await expect(proof.getByText(copy.caption,{exact:true})).toBeVisible();
    await expect(hero.locator("a.purchase-cta")).toHaveAttribute("href",/^https:\/\/linerfm-license\.piccoletto\.workers\.dev\/buy\?/);
    await expect(hero.locator("a.purchase-cta")).toBeInViewport();
    await expect(video).toBeInViewport();
    await expect(proof.locator("button[data-hero-chapter] img")).toHaveCount(4);
    const frame=await proof.locator(".lf__bezel").boundingBox();
    if(locale==="en"){
      expect(frame?.width).toBeGreaterThanOrEqual(489);
      expect(frame?.height).toBeGreaterThanOrEqual(671);
    }
    await expect.poll(()=>video.evaluate(v=>getComputedStyle(v).objectFit)).toBe("contain");
    await expect.poll(()=>video.evaluate(v=>v.paused)).toBe(true);
    if(locale==="en"){
      const decline=page.getByRole("button",{name:"Decline all",exact:true});
      if(await decline.isVisible())await decline.click();
      await expect(hero.locator("a.purchase-cta")).toContainText("€9.99");
      await video.evaluate(async(v)=>{
        await new Promise<void>((resolve,reject)=>{
          const img=new Image();img.onload=()=>resolve();img.onerror=reject;img.src=v.poster;
        });
      });
      await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:test.info().outputPath("hero-proof-desktop.png")});
      await expect(proof.getByRole("button",{name:copy.chapters[0]})).toHaveAttribute("aria-pressed","true");
      await proof.getByRole("button",{name:copy.chapters[1]}).click();
      await expect(video).toHaveAttribute("src",/video\/hero-proof-2026-12-31\.mp4$/);
      await expect.poll(()=>video.evaluate(v=>v.readyState)).toBeGreaterThanOrEqual(2);
      await video.evaluate(v=>v.pause());
      await expect(proof.getByRole("button",{name:copy.chapters[1]})).toHaveAttribute("aria-pressed","true");
      await proof.getByRole("button",{name:copy.chapters[2]}).click();
      await expect.poll(()=>video.evaluate(v=>v.currentTime)).toBeGreaterThanOrEqual(6);
      await video.evaluate(v=>v.pause());
      await expect(proof.getByRole("button",{name:copy.chapters[2]})).toHaveAttribute("aria-pressed","true");
      await proof.getByRole("button",{name:copy.chapters[3]}).click();
      await expect.poll(()=>video.evaluate(v=>v.currentTime)).toBeGreaterThanOrEqual(9.2);
      await video.evaluate(v=>v.pause());
      await expect(proof.getByRole("button",{name:copy.chapters[3]})).toHaveAttribute("aria-pressed","true");
      await proof.getByRole("button",{name:copy.chapters[0]}).click();
      await expect(video).toHaveAttribute("src",/media\/hero\.mp4$/);
      await expect.poll(()=>video.evaluate(v=>v.readyState)).toBeGreaterThanOrEqual(2);
      await expect(proof.getByRole("button",{name:copy.chapters[0]})).toHaveAttribute("aria-pressed","true");
      // Normal playback proceeds from the real overview into the three real proof chapters.
      await video.evaluate(v=>{v.currentTime=v.duration-.25;});
      await expect(video).toHaveAttribute("src",/video\/hero-proof-2026-12-31\.mp4$/);
      await video.evaluate(v=>v.pause());
    }
    await page.setViewportSize({width:390,height:844});
    await page.reload();
    await expect(proof).toBeInViewport();
    await expect(proof.getByRole("button",{name:copy.chapters[0]})).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    if(locale==="en"){
      const decline=page.getByRole("button",{name:"Decline all",exact:true});
      if(await decline.isVisible())await decline.click();
      await expect(hero.locator("a.purchase-cta")).toContainText("€9.99");
      await video.evaluate(async(v)=>{
        await new Promise<void>((resolve,reject)=>{
          const img=new Image();img.onload=()=>resolve();img.onerror=reject;img.src=v.poster;
        });
      });
      await page.evaluate(()=>document.fonts.ready);
      const mobile=await proof.locator(".lf__bezel").boundingBox();
      expect(mobile?.width).toBeGreaterThanOrEqual(330);
      expect(mobile?.height).toBeLessThan(453);
      await expect(hero.locator("a.purchase-cta")).toBeInViewport();
      await page.screenshot({path:test.info().outputPath("hero-proof-mobile.png")});
    }
  });
}
