import { test, expect } from "@playwright/test";

// 03/12/2026: su Windows apre l'app solo il 54% di chi la scarica (SmartScreen e avvisi del browser
// sull'installer non firmato). Il pulsante Windows porta al Microsoft Store; l'.exe resta un link piccolo.
const STORE = "https://apps.microsoft.com/detail/9NZ88VX8KH51";
const WIN_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const RELEASE = {
  tag_name: "v1.8.0", html_url: "https://github.com/WhoIsMars/linerfm-releases/releases/tag/v1.8.0", assets: [
    { name: "LinerFM_1.8.0_aarch64.dmg", size: 34700000, browser_download_url: "https://example.test/LinerFM_1.8.0_aarch64.dmg" },
    { name: "LinerFM_1.8.0_x64.dmg", size: 38000000, browser_download_url: "https://example.test/LinerFM_1.8.0_x64.dmg" },
    { name: "LinerFM_1.8.0_x64-setup.exe", size: 31400000, browser_download_url: "https://example.test/LinerFM_1.8.0_x64-setup.exe" },
  ],
};

test.use({ viewport: { width: 1280, height: 800 }, userAgent: WIN_UA });

test.beforeEach(async ({ page }) => {
  await page.route("https://**/*", route => route.abort());
  await page.route("**/linerfm-site-stats.piccoletto.workers.dev/**", (r) => r.fulfill({ status: 204 }));
  await page.route("**/api.github.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(RELEASE) }));
});

test("on Windows the hero's main button opens the Microsoft Store, the .exe is a small link", async ({ page }) => {
  await page.goto("/");
  const hero = page.locator("#top");
  const main = hero.getByRole("link", { name: /Download LinerFM · Windows/ });
  await expect(main).toBeVisible();
  await expect(main).toHaveAttribute("href", STORE);
  await expect(main).toContainText("From the Microsoft Store");
  await expect(hero.getByRole("link", { name: "Windows .exe installer" })).toHaveAttribute("href", /setup\.exe$/);
  await expect(hero.getByRole("link", { name: "Apple Silicon Mac" })).toHaveAttribute("href", /aarch64\.dmg$/);
});

for (const [path, where] of [["/windows", "main"], ["/", "#download"]] as const) {
test(`${path} ${where}: Store button first, .exe as a line of small text under the buttons`, async ({ page }) => {
  await page.goto(path);
  const dl = page.locator(where).first();
  // in #download the buttons load when scrolled to (client:visible)
  await dl.evaluate((e) => e.scrollIntoView());
  const store = dl.getByRole("link", { name: path === "/windows" ? /Download LinerFM · Windows/ : /Download · Windows/ });
  await expect(store).toBeVisible();
  await expect(store).toHaveAttribute("href", STORE);
  const exe = dl.getByRole("link", { name: "Windows .exe installer" });
  await expect(exe).toHaveAttribute("href", /setup\.exe$/);
  // the .exe link is text, smaller than the Store button
  expect((await exe.boundingBox())!.height).toBeLessThan((await store.boundingBox())!.height);
});
}

test("#download says the Store installs with no warning, the .exe shows SmartScreen", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#download")).toContainText("From the Microsoft Store it installs like any other app, with no warning.");
});

test("while GitHub is unreachable, Windows still gets the Store button", async ({ page }) => {
  await page.route("**/api.github.com/**", (r) => r.fulfill({ status: 503 }));
  await page.goto("/");
  await expect(page.locator("#top").getByRole("link", { name: /Download LinerFM · Windows/ })).toHaveAttribute("href", STORE);
});

test("Windows page explains activation after opening the Store", async ({ page }) => {
  await page.route(STORE, route => route.fulfill({ status: 200, body: "" }));
  await page.goto("/windows/");
  await page.locator("main").getByRole("link", { name: /Download LinerFM · Windows/ }).click();
  const hint = page.locator("main [role=status]");
  await expect(hint).toContainText("activate your license");
  await expect(hint).toContainText("key received by email");
});

for (const [path, section] of [["/", "#top"], ["/windows/", "main"]] as const) {
  test(`${path} keeps a secondary GitHub link when the release API fails`, async ({ page }) => {
    await page.route("**/api.github.com/**", route => route.fulfill({ status: 503 }));
    await page.goto(path);
    const area = page.locator(section);
    await expect(area.locator("a.purchase-cta")).toHaveClass(/btn-primary/);
    const store = area.locator('a[href="' + STORE + '"]').first();
    await expect(store).toBeVisible();
    await expect(store).toHaveClass(/btn-ghost/);
    const fallback = area.getByRole("link", { name: "Download the latest release on GitHub" });
    await expect(fallback).toHaveAttribute("href", "https://github.com/WhoIsMars/linerfm-releases/releases/latest");
    await expect(area.locator('a[href$=".exe"]')).toHaveCount(0);
    await expect(fallback).not.toHaveClass(/btn-primary/);
  });
}

test("Mac retains its direct secondary GitHub fallback on release API failure", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" }));
  await page.route("**/api.github.com/**", route => route.fulfill({ status: 503 }));
  await page.goto("/");
  const fallback = page.locator("#top").getByRole("link", { name: "Download the latest release on GitHub" });
  await expect(fallback).toHaveClass(/btn-ghost/);
  await expect(page.locator("#top a.purchase-cta")).toHaveClass(/btn-primary/);
  await expect(fallback).toHaveAttribute("href", "https://github.com/WhoIsMars/linerfm-releases/releases/latest");
});
