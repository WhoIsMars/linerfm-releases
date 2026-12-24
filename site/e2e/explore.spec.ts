import { test, expect } from "@playwright/test";
for (const width of [375, 1440]) {
  test("explorer and checkout at " + width, async ({page}) => {
    await page.setViewportSize({width,height:900});
    await page.route("https://**/*", r => r.abort());
    await page.goto("/it/");
    const buy = page.locator("a.lemonsqueezy-button");
    await expect(buy).toHaveCount(5); // barra, hero, Works with, prezzo, download
    for(const button of await buy.all()) await expect(button).toBeVisible();
    await expect(page.locator("#explore [data-panel]:visible")).toHaveCount(1);
    await page.screenshot({path:"/tmp/lfhome/hero"+width+".jpg"});
    for (const id of ["lyrics","styles","screensaver","ai-playlists","notch","widget"]) {
      await page.locator('#explore button[aria-controls="'+id+'"]').click();
      await expect(page.locator("#"+id+" video")).toBeVisible();
      await expect(page.locator("#explore [data-panel]:visible")).toHaveCount(1);
    }
    await page.locator("#explore").evaluate(e=>e.scrollIntoView());
    await expect.poll(()=>page.locator("#widget video").evaluate((v: HTMLVideoElement)=>v.readyState)).toBeGreaterThan(0);
    await page.locator("#widget [data-cue='28']").click();
    await expect(page.locator("#widget [aria-current=true]")).toHaveText("Mini TV");
    await page.screenshot({path:"/tmp/lfhome/widget"+width+".jpg"});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
test("pricing links open the requested demo and mobile checkout fits", async ({page}) => {
  await page.route("https://**/*", r => r.abort());
  await page.setViewportSize({width:360,height:800});
  for (const locale of ["de","fr","es","en","it"]) {
    await page.goto(locale==="en"?"/":"/"+locale+"/");
    const box = await page.locator("nav .lemonsqueezy-button").boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    await page.locator("#pricing a[href='#ai-playlists']").click();
    await expect(page.locator("#ai-playlists")).toBeVisible();
    await expect(page.locator("#notch")).toBeHidden();
    await expect(page.locator("#ai-playlists button[data-cue]")).toHaveCount(8);
    await expect(page.locator("#screensaver button[data-cue]")).toHaveCount(6);
    await expect(page.locator("#notch button[data-cue]")).toHaveCount(5);
    console.log(locale,await page.evaluate(()=>document.documentElement.scrollHeight));
  }
});
test("setup is compact until the Mac help link opens it", async ({page}) => {
  await page.route("https://**/*", r => r.abort());
  await page.goto("/");
  await expect(page.locator("#first-launch-mac")).toBeHidden();
  await page.goto("/#first-launch-mac");
  await expect(page.locator("#first-launch-mac")).toBeVisible();
});
