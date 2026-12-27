import { test, expect } from "@playwright/test";

// Dal 19/11/2026 niente prova per i computer nuovi (1.7.2): nessuna pagina deve piu' promettere giorni gratis.
// Prima (1.5.0) sotto il pulsante c'era la riga della prova a gradini 3+2+2, con il link alla FAQ.
test.beforeEach(async ({ page }) => {
  await page.route("**/linerfm-site-stats.piccoletto.workers.dev/**", (r) => r.fulfill({ status: 204 }));
  await page.route("**/api.github.com/**", (r) => r.fulfill({ status: 503 }));
});

test("no page promises free days, and the meta description says the price", async ({ page }) => {
  for (const path of ["/", "/windows/", "/notch/", "/lyrics/", "/vs/boring-notch/", "/vs/notchnook/", "/vs/rainmeter/"]) {
    await page.goto(path);
    const text = await page.locator("body").innerText();
    expect(text, path).not.toMatch(/up to 7 days|days free|free for \d|try free|download free/i);
    expect(text, path).not.toMatch(/with (your )?Discord account/i);
    expect(text, path).toMatch(/€13\.49 once/);
    const desc = await page.locator('meta[name="description"]').getAttribute("content");
    expect(desc ?? "", path).not.toMatch(/free trial|days free|up to 7/i);
  }
});

// Dalla 2.3.0 la demo c'e': nessuna pagina deve piu' dire che si compra senza vedere niente.
test("every search page offers the demo and none says to buy first", async ({ page }) => {
  for (const path of ["/lyrics/", "/live-wallpaper/", "/screensaver/", "/now-playing-widget/", "/notch/", "/aesthetic-desktop-setup/", "/vs/ibaila/", "/vs/rainmeter/"]) {
    await page.goto(path);
    const text = await page.locator("body").innerText();
    expect(text, path).toContain("Try it for 3 minutes with your own song before you buy.");
    expect(text, path).not.toContain("There is no free trial");
  }
});

test("the Rainmeter page says what Rainmeter does today, and installs from the Store", async ({ page }) => {
  await page.goto("/vs/rainmeter/");
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/Not one of the players/i);
  expect(text).toContain("Partially supported by its NowPlaying measure");
  expect(text).toContain("From the Microsoft Store, like any other app");
});

test("the Windows page shows the three steps in every language", async ({ page }) => {
  for (const path of ["/windows/", "/it/windows/", "/de/windows/", "/fr/windows/", "/es/windows/"]) {
    await page.goto(path);
    await expect(page.locator("[data-windows-steps] li"), path).toHaveCount(3);
    await expect(page.locator("dl dt").first(), path).toContainText("Miniplayer");
  }
});
