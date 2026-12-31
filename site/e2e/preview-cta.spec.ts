import { test, expect } from "@playwright/test";
const values={
 en:{action:"Download LinerFM",mail:"Email download link · To Mac or PC",paid:"3-minute preview · Paid lifetime license required for the full app."},
 it:{action:"Scarica LinerFM",mail:"Invia link di download · Al Mac o PC",paid:"Demo di 3 minuti · Per l’app completa serve una licenza a vita a pagamento."},
 es:{action:"Descargar LinerFM",mail:"Enviar enlace de descarga · A Mac o PC",paid:"Demo de 3 minutos · La aplicación completa requiere una licencia de por vida de pago."},
 fr:{action:"Télécharger LinerFM",mail:"Envoyer le lien de téléchargement · Vers Mac ou PC",paid:"Démo de 3 minutes · La version complète nécessite une licence à vie payante."},
 de:{action:"LinerFM herunterladen",mail:"Download-Link per E-Mail · Für Mac oder PC",paid:"3-Minuten-Demo · Für die Vollversion ist eine kostenpflichtige Dauerlizenz erforderlich."},
} as const;
const locales=Object.keys(values) as (keyof typeof values)[];
const STORE="https://apps.microsoft.com/detail/9NZ88VX8KH51";
const MAC="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const IPHONE="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const RELEASE={tag_name:"v2.3.4",html_url:"https://example.test/release",assets:[{name:"LinerFM_2.3.4_aarch64.dmg",size:34700000,browser_download_url:"https://example.test/mac-aarch64.dmg"},{name:"LinerFM_2.3.4_x64.dmg",size:38000000,browser_download_url:"https://example.test/mac-x64.dmg"},{name:"LinerFM_2.3.4_x64-setup.exe",size:31400000,browser_download_url:"https://example.test/windows-setup.exe"}]};
// All non-local traffic is blocked or locally fulfilled. No checkout navigation,
// real download, consent change, analytics event, or provider call is possible.
test.beforeEach(async({page})=>{
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.hostname==="localhost"||url.hostname==="127.0.0.1")return route.continue();
    if(url.hostname==="api.github.com")return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(RELEASE)});
    return route.abort();
  });
  await page.clock.setFixedTime(new Date("2026-12-31T14:30:00Z"));
});
for(const locale of locales){
  const prefix=locale==="en"?"/":`/${locale}/`;
  const copy=values[locale];
  test(`${locale}: home and Windows heroes retain direct installer routes and paid disclosure`,async({page})=>{
    await page.setViewportSize({width:1280,height:800});
    await page.addInitScript(ua=>Object.defineProperty(navigator,"userAgent",{get:()=>ua}),MAC);
    await page.goto(prefix);
    const home=page.locator("#top");
    await expect(home.getByText(copy.paid,{exact:false})).toBeVisible();
    const mac=home.getByRole("link",{name:new RegExp(copy.action+" · Mac")});
    await expect(mac).toHaveAttribute("href",/mac-aarch64\.dmg$/);
    await expect(home.locator("a.purchase-cta")).toHaveAttribute("href",/^https:\/\/linerfm-license\.piccoletto\.workers\.dev\/buy\?/);
    await page.goto(prefix+"windows/");
    const win=page.locator("#top");
    await expect(win.getByText(copy.paid,{exact:false})).toBeVisible();
    await expect(win.getByRole("link",{name:new RegExp(copy.action+" · Windows")})).toHaveAttribute("href",STORE);
    await expect(win.locator("a.purchase-cta")).toHaveAttribute("href",/^https:\/\/linerfm-license\.piccoletto\.workers\.dev\/buy\?/);
  });
  test(`${locale}: phone sees email demo link; no horizontal overflow`,async({page})=>{
    await page.setViewportSize({width:375,height:812});
    await page.addInitScript(ua=>Object.defineProperty(navigator,"userAgent",{get:()=>ua}),IPHONE);
    await page.goto(prefix);
    const home=page.locator("#top");
    await expect(home.getByRole("link",{name:copy.mail,exact:true})).toHaveAttribute("href","#lead-download-panel");
    await expect(home.getByText(copy.paid,{exact:false})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.goto(prefix+"windows/");
    await expect(page.locator("#top").getByRole("link",{name:new RegExp(copy.action+" · Windows")})).toHaveAttribute("href",STORE);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
}
test("lyrics changes the CTA while the approved widget hero remains untouched",async({page})=>{
  await page.setViewportSize({width:1280,height:800});
  await page.goto("/lyrics/");
  const section=page.locator("main section").first();
  await expect(section.getByText(values.en.paid,{exact:false})).toBeVisible();
  await expect(section.locator("a.purchase-cta")).toHaveAttribute("href",/^https:\/\/linerfm-license\.piccoletto\.workers\.dev\/buy\?/);
  await page.goto("/now-playing-widget/");
  await expect(page.getByText("Try it with your own song for 3 minutes.",{exact:true})).toBeVisible();
});
