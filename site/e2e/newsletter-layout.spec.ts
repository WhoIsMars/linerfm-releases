import {test, expect} from "@playwright/test";
const languages=["","it/","es/","fr/","de/"];
for (const width of [320,390,768,1440]) {
  test("newsletter composes cleanly at "+width+" in every locale",async({page})=>{
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.addInitScript(()=>localStorage.setItem("linerfm.tt-consent","denied"));
    await page.route("https://**/*",route=>route.abort());
    for (const locale of languages) {
      await page.goto("/"+locale+"#newsletter");
      const section=page.locator("#newsletter");
      await section.scrollIntoViewIfNeeded();
      const box=section.locator(".newsletter-box"), intro=section.locator(".newsletter-intro"), form=section.locator("form");
      const ib=(await intro.boundingBox())!, fb=(await form.boundingBox())!, bb=(await box.boundingBox())!;
      if(width>=768) {
        expect(ib.x+ib.width).toBeLessThan(fb.x);
        expect(bb.height).toBeLessThan(315);
      } else {
        expect(ib.y+ib.height).toBeLessThan(fb.y);
      }
      const input=section.getByRole("textbox"), submit=section.getByRole("button"), consent=section.getByRole("checkbox");
      await expect(input).toHaveAccessibleName(/.+/);
      await expect(consent).toHaveAccessibleName(/.+/);
      await expect(consent).not.toBeChecked();
      const a=(await input.boundingBox())!, b=(await submit.boundingBox())!;
      expect(a.width).toBeGreaterThanOrEqual(110);
      expect(a.height).toBeGreaterThanOrEqual(44);
      expect(b.height).toBeGreaterThanOrEqual(44);
      if(width<=350) expect(a.y+a.height).toBeLessThan(b.y); else { expect(a.x+a.width).toBeLessThan(b.x); expect(Math.abs(a.y-b.y)).toBeLessThan(2); expect(Math.abs(a.height-b.height)).toBeLessThan(2); }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
      expect(b.x+b.width).toBeLessThanOrEqual(bb.x+bb.width);
      await expect(section.getByRole("link")).toHaveAttribute("href","/privacy/#newsletter");
      if(locale===""||locale==="fr/") await box.screenshot({path:"/tmp/linerfm-newsletter-"+(locale?"fr":"en")+"-"+width+".png",animations:"disabled"});
    }
  });
}
