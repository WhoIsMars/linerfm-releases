import { test, expect } from "@playwright/test";
for(const mobile of [false,true]) {
  test("pricing opens and scrolls to the actual demo, including repeated links " + (mobile ? "phone" : "desktop"), async ({browser}) => {
    const page = await browser.newPage({viewport: mobile ? {width:390,height:844} : {width:1440,height:900},hasTouch:mobile,isMobile:mobile});
    await page.route("https://**/*",route=>route.abort());
    await page.goto("/it/");
    const links=page.locator("#pricing a[href^='#']");
    await expect(links).toHaveCount(9);
    const ids=await links.evaluateAll(items=>items.map(a=>a.getAttribute("href")!));
    for (const id of ["#lyrics","#lyrics",...ids]) {
      const link=page.locator('#pricing a[href="'+id+'"]');
      await link.evaluate(a=>a.scrollIntoView({block:"center",behavior:"instant"}));
      await link.click();
      const section=page.locator(id);
      await expect(section).toBeVisible();
      await expect(section.locator("video")).toBeInViewport({ratio:0.15,timeout:3500});
      await expect(section.locator("h2")).toBeInViewport();
      await expect(page).toHaveURL(new RegExp(id+"$"));
    }
    await page.close();
  });
}
test("lights and search are always available and the catalog counts are real",async({page})=>{
  await page.goto("/");
  for(const id of ["edge-light","search"]) await expect(page.locator("main > #"+id+" video")).toBeVisible();
  await page.locator('#explore button[aria-controls="lyrics"]').click();
  await expect(page.locator("#lyrics")).toContainText("34 styles");
  await expect(page.locator("#lyrics")).toContainText("16 colors");
  await expect(page.locator("#edge-light")).toContainText("16 animations");
  await page.locator("#pricing a[href='#edge-light']").click();
  await page.locator("#edge-light button[data-cue='5.5']").click({timeout:3000});
  await expect(page.locator("#edge-light [aria-current=true]")).toHaveText("Waves");
  await expect(page.locator("#edge-light button[data-cue]")).toHaveText(["Fireflies", "Waves"]);
  await expect(page.locator("#lyrics")).toContainText("over 100 combinations");
});

test("every future update is included in all storefronts and the license", async ({page}) => {
  await page.route("https://**/*",route=>route.abort());
  for(const [locale, text] of Object.entries({"":"Every future update included","it/":"Tutti gli aggiornamenti futuri inclusi","fr/":"Toutes les futures mises à jour incluses","es/":"Todas las actualizaciones futuras incluidas","de/":"Alle zukünftigen Updates inklusive"})) {
    await page.goto("/"+locale);
    for(const id of ["#top","#pricing","#faq"]) await expect(page.locator(id)).toContainText(text);
    await expect(page.locator("body")).not.toContainText("2.x");
  }
  await page.goto("/eula/");
  await expect(page.locator("body")).toContainText("including future major versions");
  await expect(page.locator("body")).not.toContainText("may be a separate purchase");
});
