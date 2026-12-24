import { test, expect } from "@playwright/test";

// 22/10: la home aveva 9 sezioni e il prezzo arrivava dopo il 72% della pagina (8.159 px su 11.377 a 1280 px).
// Accorciata a 7: WhatsNew e Promise tolte, 8 feature in vista e le altre dietro "See all".
// Stesso giorno, dopo il confronto con iBaila: 8 sezioni con "Works with", titoli a scala di copertina;
// il limite che conta resta il prezzo prima del 65% della pagina.
test.beforeEach(async ({ page }) => {
  await page.route("**/linerfm-site-stats.piccoletto.workers.dev/**", (r) => r.fulfill({ status: 204 }));
  await page.route("**/api.github.com/**", (r) => r.fulfill({ status: 503 }));
});

test.describe("on a desktop (1280 px)", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // 24/10/2026, home a schermi: 9 sezioni da uno schermo ciascuna (hero, piattaforme, 4 feature, prezzo,
  // domande, download) al posto di 8 sezioni lunghe; il prezzo resta prima del 65% (misurato: 59%).
  // Cambiato apposta lo stesso giorno (16:35): l'owner vuole widget, notch, screensaver e AI ciascuna con la
  // sua sezione, quindi 12 sezioni e il prezzo al 73% (misurato a 1280 px); il limite sale al 75%.
  // 25/10: 13, con la sezione Discord chiesta dall'owner; sta dopo il prezzo, quindi il 75% non cambia.
  // 11/11/2026: 14, con la schermata dei quattro look del desktop (1.6.0) voluta dall'owner; sta prima
  // del prezzo, che scende al 70,7% (10.867 px su 15.376 a 1280 px): il 75% regge.
  test("the price comes before 75% of the page, in at most 14 sections", async ({ page }) => {
    await page.goto("/");
    const r = await page.evaluate(() => ({
      sections: document.querySelectorAll("main > section").length,
      height: document.documentElement.scrollHeight,
      pricing: document.querySelector("#pricing")!.getBoundingClientRect().top + scrollY,
    }));
    expect(r.sections).toBeLessThanOrEqual(14);
    expect(r.pricing / r.height).toBeLessThan(0.75);
  });

  // "8 features in view, the others behind See all" tolto il 24/10/2026: la griglia di 38 card non c'e' piu',
  // le feature senza ripresa stanno nella riga "And also" dell'ultima schermata.
});

// L'id della domanda va nell'evento faq_open: il worker accetta [a-z0-9_-] fino a 20 caratteri.
test("every FAQ question has its own short id for faq_open", async ({ page }) => {
  await page.goto("/");
  const ids = await page.locator("#faq details").evaluateAll((ds) => ds.map((d) => (d as HTMLElement).dataset.faq ?? ""));
  expect(ids.length).toBeGreaterThan(0);
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ids) expect(id).toMatch(/^[a-z0-9_-]{1,20}$/);
  // le obiezioni che fermano un download vengono prima
  expect(ids.slice(0, 3)).toEqual(["safe", "warning-mac", "warning-windows"]);
});

// Pagine per chi arriva da una ricerca: un titolo, i pulsanti, e nessuna promessa su Windows di cose solo Mac.
for (const [path, h1] of [
  ["/lyrics", "Spotify lyrics on your desktop"],
  ["/notch", "Spotify in your MacBook notch"],
  ["/vs/boring-notch", "LinerFM or Boring Notch"],
  ["/vs/notchnook", "A NotchNook alternative for music"],
  ["/vs/rainmeter", "Rainmeter for Spotify, or something that just works"],
  ["/vs/ibaila", "An iBaila alternative for your desktop"],
  ["/vs/lumn", "A Lumn alternative with lyrics"],
  ["/vs/verci", "A Verci alternative for the whole desktop"],
] as const) {
  test(`${path} has its title, the two buttons and is linked from the home`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
    await expect(page.locator("main").getByRole("link", { name: "Download", exact: true })).toBeVisible();
    await expect(page.locator("main a.lemonsqueezy-button")).toHaveCount(1);
    expect(await page.locator("body").innerText()).not.toMatch(/Mac only/i);
    await page.goto("/");
    await expect(page.locator(`footer a[href$="${path}/"]`)).toHaveCount(1);
  });
}

test("a comparison names its sources and the day they were read", async ({ page }) => {
  await page.goto("/vs/boring-notch");
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByText("checked on 22 October 2026", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Boring Notch on GitHub" })).toHaveAttribute("href", "https://github.com/TheBoredTeam/boring.notch");
});

// I confronti con le app simili mostrano prima i vantaggi, con i video veri, e poi la tabella (23/12/2026).
for (const [name, extra] of [["ibaila", "A desktop widget in ten looks"], ["lumn", "Synced lyrics, right on your wallpaper"], ["verci", "A light around the screen that follows the music"]] as const) {
  test(`vs ${name}: the advantages come first and the screens are the real ones`, async ({ page }) => {
    await page.goto(`/vs/${name}/`);
    await expect(page.locator("[data-extras] li")).toHaveCount(4);
    await expect(page.locator("[data-extras]")).toContainText(extra);
    expect(await page.locator("main article video").count()).toBeGreaterThanOrEqual(4);
    await expect(page.getByRole("table")).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
}

test("vs ibaila does not sell search as an advantage: iBaila has it", async ({ page }) => {
  await page.goto("/vs/ibaila/");
  await expect(page.getByRole("row", { name: /search/i }).getByRole("cell")).toHaveText(["Yes", "Yes"]);
});

test("vs ibaila says iBaila also has words for songs with no lyrics, in beta", async ({ page }) => {
  await page.goto("/vs/ibaila/");
  await expect(page.getByRole("row", { name: /no lyrics anywhere/i })).toContainText("in beta");
});

// Dal confronto con iBaila (22/10): una sola azione piena nell'hero, con cosa funziona, i passi prima del download.
test.describe("after the iBaila comparison (1280 px)", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the hero's filled button downloads, and Buy stays next to it", async ({ page }) => {
    // 24/12: con Buy pieno (dal 16/12) i download sono scesi dal 43% al 24% delle visite.
    await page.goto("/");
    const filled = page.locator("#top .btn-primary").filter({ visible: true });
    await expect(filled).toHaveCount(1);
    await expect(filled).toContainText(/LinerFM|Download/);
    await expect(filled).not.toContainText(/Buy/);
    await expect(filled).not.toHaveClass(/lemonsqueezy-button/);
    const buy = page.locator("#top a.lemonsqueezy-button:visible");
    await expect(buy).toHaveCount(1);
    await expect(buy).toHaveAttribute("href", /^https:\/\/linerfm-license\.piccoletto\.workers\.dev\/buy/);
    // 24/12: Download era rimasto grigio per una regola del 16/12, e lontano da Buy per la riga "Also for".
    await expect(filled).toHaveCSS("background-color", "rgb(29, 185, 84)");
    const d = (await filled.boundingBox())!, b = (await buy.boundingBox())!;
    expect(Math.abs(d.y - b.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(d.height - b.height)).toBeLessThanOrEqual(1);
    expect(b.x - (d.x + d.width)).toBeLessThanOrEqual(16);
  });

  test("Works with names the four sources and both systems", async ({ page }) => {
    await page.goto("/");
    const w = page.locator("#works-with");
    for (const name of ["Spotify", "Apple Music", "YouTube Music", "SoundCloud", "Mac", "Windows"]) {
      await expect(w.getByRole("heading", { name, exact: true }).or(w.getByText(name, { exact: true }))).toBeVisible();
    }
  });

  test("the security warning is step 2 of the setup, before the download buttons", async ({ page }) => {
    await page.goto("/");
    const steps = page.locator("#download ol > li h3");
    await expect(steps).toHaveText(["Download", "Open it once", "Paste your key, press play", "Connect, if you want"]);
  });

  test("the download section says a license key is needed, and never the opposite", async ({ page }) => {
    // 23/12: il passo 3 diceva "No key, no account" anche dopo la fine della prova (1.7.2): in 30 giorni
    // 272 computer su 294 hanno aperto l'app e si sono fermati alla schermata della chiave.
    await page.goto("/");
    await expect(page.locator("[data-needs-key]")).toContainText("license key");
    await expect(page.locator("#download ol > li").nth(2)).toContainText("Your license key arrives by email");
    await expect(page.locator("#download")).not.toContainText("No key");
  });

  test("the cookie banner sits in a corner and leaves the hero button free", async ({ page }) => {
    await page.goto("/");
    const banner = page.locator("#tt-consent");
    await expect(banner).toBeVisible();
    const b = (await banner.boundingBox())!;
    const btn = (await page.locator("#top .btn-primary").filter({ visible: true }).boundingBox())!;
    const overlaps = b.x < btn.x + btn.width && btn.x < b.x + b.width && b.y < btn.y + btn.height && btn.y < b.y + b.height;
    expect(overlaps).toBe(false);
    expect(b.width).toBeLessThanOrEqual(400);
  });
});
