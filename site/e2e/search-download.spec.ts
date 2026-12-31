import { test, expect } from "@playwright/test";

const store = "https://apps.microsoft.com/detail/9NZ88VX8KH51";
const windows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36";
test.beforeEach(async ({ page }) => {
  await page.route("**/linerfm-site-stats.piccoletto.workers.dev/**", r => r.fulfill({ status: 204 }));
  await page.route("**/api.github.com/**", r => r.abort());
});
for (const path of ["lyrics", "now-playing-widget", "live-wallpaper", "screensaver", "aesthetic-desktop-setup", "vs/rainmeter"]) {
  test.describe(path, () => {
    test.use({ userAgent: windows });
    test("Windows can open the Store directly even if GitHub is offline", async ({ page }) => {
      await page.goto("/" + path + "/");
      const hero = page.locator("main section").first();
      await expect(hero.locator('a[href="' + store + '"]')).toBeVisible({ timeout: 3000 });
      await expect(hero.locator("a.lemonsqueezy-button")).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(hero.locator('a[href="'+(path === 'now-playing-widget' ? '/#lead-download-panel' : '/#download')+'"]')).toBeVisible();
      await expect(hero.locator('a[href="' + store + '"]')).toBeHidden();
    });
  });
}

test.describe("Mac", () => {
  test.use({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15" });
  test("opens the Mac installer from the search page", async ({ page }) => {
    const url = "https://example.test/LinerFM_2.3.1_aarch64.dmg";
    await page.route("**/api.github.com/**", r => r.fulfill({ json: {
      tag_name: "v2.3.1", html_url: "https://example.test",
      assets: [{ name: "LinerFM_2.3.1_aarch64.dmg", size: 34000000, browser_download_url: url }],
    } }));
    await page.goto("/lyrics/");
    await expect(page.locator('main section').first().locator('a[href="' + url + '"]')).toBeVisible();
  });
});
