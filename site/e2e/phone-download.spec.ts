import { expect, test } from "@playwright/test";

test("on a phone the nav Download button opens the email-link form", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("./");
  await expect(page.locator(".nav-download")).toHaveAttribute("href", /#lead-download-panel$/);
  await page.locator(".nav-download").click();
  await expect(page.locator("#lead-download-panel input[type=email]")).toBeInViewport();
});

test("on a computer the nav Download button still opens the downloads", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".nav-download")).toHaveAttribute("href", /#download$/);
});
