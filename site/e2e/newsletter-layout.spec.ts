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
      if(width>=1000) {
        expect(ib.x+ib.width).toBeLessThan(fb.x);
        expect(bb.height).toBeLessThan(315);
        const tile=(await section.locator(".newsletter-icon").boundingBox())!, copy=(await section.locator(".newsletter-copy").boundingBox())!;
        expect(Math.abs(tile.width-tile.height)).toBeLessThan(2);
        await expect.poll(async()=>{ const t=(await section.locator(".newsletter-icon").boundingBox())!, c=(await section.locator(".newsletter-copy").boundingBox())!; return Math.abs(t.height-c.height); }).toBeLessThan(2);
        expect(tile.x+tile.width).toBeLessThan(copy.x);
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
      const cb=(await section.locator(".newsletter-consent").boundingBox())!, pb=(await section.locator(".newsletter-privacy").boundingBox())!;
      expect(Math.abs(cb.x-a.x)).toBeLessThan(2);
      expect(cb.y).toBeGreaterThan(a.y+a.height);
      expect(Math.abs(pb.x+pb.width/2-b.x-b.width/2)).toBeLessThan(2);
      expect(pb.y).toBeGreaterThan(b.y+b.height);
      await input.focus();
      await expect(input).toBeFocused();
      await expect.poll(()=>input.evaluate(e=>getComputedStyle(e).borderTopColor)).toBe("rgb(159, 240, 189)");
      const focus=await input.evaluate(e=>{ const cs=getComputedStyle(e); return [cs.outlineStyle,cs.boxShadow,cs.borderTopColor,cs.borderTopWidth]; });
      expect(focus[0]).toBe("none"); expect(focus[1]).toBe("none"); expect(focus[3]).toBe("2px");
      await input.blur();
      await expect.poll(()=>input.evaluate(e=>getComputedStyle(e).borderTopColor)).not.toBe(focus[2]);
      await submit.hover();
      expect(await submit.evaluate(e=>parseFloat(getComputedStyle(e).borderTopLeftRadius))).toBeGreaterThan(20);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
      expect(b.x+b.width).toBeLessThanOrEqual(bb.x+bb.width);
      await expect(section.getByRole("link")).toHaveAttribute("href","/privacy/#newsletter");
      if(locale===""||locale==="fr/") await box.screenshot({path:"/tmp/linerfm-newsletter-detail-"+(locale?"fr":"en")+"-"+width+".png",animations:"disabled"});
    }
  });
}
