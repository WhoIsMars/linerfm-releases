import { test, expect } from "@playwright/test";

test("Windows setup is linked without JavaScript from every home and related guides", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 375, height: 800 } });
  await page.route("https://**", route => route.abort());
  for (const prefix of ["", "/it", "/fr", "/es", "/de"]) {
    await page.goto(prefix + "/");
    const link = page.locator(`#top a[href="${prefix}/windows/"]`);
    expect(await link.count(), prefix + "/").toBe(1);
    await expect(link).toBeVisible();
    await link.click();
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", "https://linerfm.xyz" + prefix + "/windows/");
    await expect(page.locator("#demo")).toBeVisible();
  }
  for (const path of ["/lyrics/", "/vs/rainmeter/", "/now-playing-widget/"]) {
    await page.goto(path);
    await expect(page.locator('main a[href="/windows/"]').first()).toBeVisible();
  }
  await page.close();
});
