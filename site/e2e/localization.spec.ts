import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(/https:\/\//, (route) => route.abort());
});

const locales = [
  { code: "it", name: "Italiano", download: "Scarica", faq: "Perché Windows mostra un avviso di SmartScreen?" },
  { code: "es", name: "Español", download: "Descargar", faq: "¿Por qué Windows muestra un aviso de SmartScreen?" },
  { code: "fr", name: "Français", download: "Télécharger", faq: "Pourquoi Windows affiche-t-il un avertissement SmartScreen ?" },
  { code: "de", name: "Deutsch", download: "Herunterladen", faq: "Warum zeigt Windows eine SmartScreen-Warnung an?" },
];

for (const { code, name, download, faq } of locales) {
  test(`switches from English to ${name} and serves localized content and metadata`, async ({ page }) => {
    await page.goto("/");
    const switcher = page.locator("[data-language-switcher]").first();
    await switcher.locator("summary").click();
    await switcher.getByRole("link", { name, exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`/${code}/$`));
    await expect(page.locator("html")).toHaveAttribute("lang", code);
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", `https://linerfm.xyz/${code}/`);
    await expect(page.locator("link[hreflang=x-default]")).toHaveAttribute("href", "https://linerfm.xyz/");
    await expect(page.locator("link[hreflang=it]")).toHaveAttribute("href", "https://linerfm.xyz/it/");
    await expect(page.locator("header").getByRole("link", { name: download, exact: true })).toHaveAttribute("href", `/${code}/#download`);
    await expect(page.locator("#faq-warning-windows summary")).toContainText(faq);

    await page.locator("[data-language-switcher] summary").first().click();
    await page.locator("[data-language-switcher]").first().getByRole("link", { name: "English", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
}

test("Italian mobile downloads and consent have translated labels", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/it/");
  await expect(page.getByRole("button", { name: "Rifiuta", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Rifiuta", exact: true }).press("Enter");
  const lead = page.locator("#download form");
  await lead.getByRole("button", { name: "Mandami il link per Mac o PC" }).click();
  await expect(lead.getByRole("alert")).toHaveText("Inserisci un indirizzo email valido.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test("switches languages on the Windows page and links back to the localized home", async ({ page }) => {
  await page.goto("/windows/");
  const switcher = page.locator("[data-language-switcher]");
  await switcher.locator("summary").click();
  await switcher.getByRole("link", { name: "Italiano", exact: true }).click();

  await expect(page).toHaveURL(/\/it\/windows\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Un widget Spotify per il desktop di Windows");
  await expect(page.locator("link[hreflang=es]")).toHaveAttribute("href", "https://linerfm.xyz/es/windows/");
  await expect(page.getByRole("link", { name: "Pagina iniziale di LinerFM" })).toHaveAttribute("href", "/it/");
  await expect(page.locator("main").getByRole("link", { name: /Prova la demo di 3 minuti · Windows/ })).toHaveAttribute("href", /microsoft/);
});

test("fits the German navigation and language list on a 320px screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto("/de/");
  const header = page.locator("header nav");
  const download = header.getByRole("link", { name: "Herunterladen", exact: true });
  const switcher = header.locator("[data-language-switcher]");
  await switcher.locator("summary").press("Enter");
  await expect(switcher.getByRole("link", { name: "English", exact: true })).toBeVisible();
  expect(await download.evaluate((el) => el.getBoundingClientRect().right)).toBeLessThan(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
