import {test, expect} from "@playwright/test";
import {weekOfferStart} from "../src/lib/week-offer";
test("EULA describes the one-time three-minute demo and preserves legacy trial terms and purchase rights", async ({page}) => {
  await page.route("https://**/*", route=>route.abort());
  await page.addInitScript(()=>{localStorage.setItem("linerfm.tt-consent","denied");localStorage.setItem("linerfm.heycatch-consent-v1","denied")});
  await page.clock.setFixedTime(weekOfferStart + 60000);
  await page.goto("/eula/");
  const trial=page.locator("#trial");
  await expect(trial.getByRole("heading")).toHaveText("3. Demo and previous trials");
  await expect(trial.locator("li").first()).toHaveText("On a new computer, you can try LinerFM in a three-minute in-app demo with your own music, once per computer, without a license key. Continued use requires a paid license. There is no multi-day free trial or free tier for new computers.");
  await expect(trial.locator("li").nth(1)).toHaveText("Computers that started a trial before 19 November 2026 keep the days they had.");
  await expect(trial).not.toContainText("watch the videos");
  await expect(page.locator("#license")).toContainText("personal and non-transferable license");
  await expect(page.locator("#updates")).toContainText("including future major versions");
  await expect(page.locator("#refunds")).toContainText("All purchases are final");
  await expect(page.locator("#price")).toContainText("There is no subscription and nothing renews.");
  await expect(page.locator("#price")).toContainText("applicable VAT or sales tax");
  await expect(page.locator("main")).toContainText("Last updated: 2026-12-29.");
});
