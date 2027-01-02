// Headless, entirely synthetic fixture. Never contact the real dashboard or providers.
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
const wrapper = await readFile(new URL("../src/dash/page.ts", import.meta.url), "utf8");
const html = JSON.parse(wrapper.slice(wrapper.indexOf("export const PAGE = ") + "export const PAGE = ".length).trim().slice(0, -1));
const origin = "https://dashboard.example.test";
const day = "2027-01-01", at = Date.parse(day + "T17:42:00+01:00");
const complete = value => ({ value, state: "complete" });
const snapshot = ({ partial = false, missing = false } = {}) => ({
  day, at, nextMidnight: Date.parse(day + "T23:00:00Z"), salesAt: at,
  visits: 184, downloads: 28, orders: partial ? { value: 1, state: "partial" } : complete(0), gross: partial ? { value: null, state: "unavailable" } : complete(0),
  providers: { stripe: { orders: partial ? null : 0, gross: partial ? null : [] }, lemon: { orders: partial ? 1 : 0, gross: partial ? [{ cents: 999, currency: "EUR" }] : [] } },
  days: Array.from({ length: 30 }, (_, i) => ({ day: new Date(Date.parse(day) - (29 - i) * 86400000).toISOString().slice(0, 10), visits: 50 + i * 4, downloads: 7 + i % 11, orders: complete(i === 29 ? 0 : i % 3) })),
  since: null, refusals: 0,
  growth: { dailyTarget: 10, priorWeek: { from: "2026-12-25", through: "2026-12-31", target: 70, orders: partial ? { value: 4, state: "partial" } : complete(8) },
    acquisition: missing ? null : { from: "2026-12-26", through: day, viewed: 920, pricing: 184, buy: 32, downloads: 190,
      store: 118, macFile: 70, windowsFile: 16, otherDownload: 8, todayBuyClicks: 4, clients: { desktop: 550, mobile: 320, unknown: 50 },
      sources: [{ name: "Direct / unknown", viewed: 450, buy: 10 }, { name: "YouTube", viewed: 310, buy: 16 }, { name: "Google", viewed: 160, buy: 6 }] } },
});
const screenshotDir = process.argv[2];
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, proxy: { server: "http://127.0.0.1:9" } });
try {
  for (const [label, viewport] of [["desktop", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 844 }]]) {
    const context = await browser.newContext({ viewport, reducedMotion: "reduce", serviceWorkers: "block", isMobile: label === "mobile", hasTouch: label === "mobile" });
    let reading = snapshot();
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/dashboard") return route.fulfill({ contentType: "text/html", body: html });
      if (url.pathname === "/dashboard/api/today") return route.fulfill({ json: reading });
      if (url.pathname === "/dashboard/api/overview-history") return route.fulfill({ json: { sales: { paid: 32, byProvider: { stripe: 15, lemon: 17 }, money: { combinedGross: [{ cents: 31968, currency: "EUR" }], stripeGross: [{ cents: 14985, currency: "EUR" }], lemonGross: [{ cents: 16983, currency: "EUR" }] } }, activeComputers7: 21, websiteDownloaders30: 341 } });
      if (url.pathname === "/dashboard/api/wallet") return route.fulfill({ status: 503, json: { error: "Synthetic unavailable" } });
      return route.fulfill({ json: { local: { to_review: 0, decisions_open: 0 } } });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(origin + "/dashboard");
    const growth = page.getByRole("region", { name: "Sales growth" });
    await growth.getByRole("heading", { name: "Sales goal" }).waitFor();
    assert.equal(await growth.getByRole("progressbar", { name: "Today goal progress" }).getAttribute("value"), "0");
    assert.equal(await growth.getByRole("progressbar", { name: "Last 7 completed days goal progress" }).getAttribute("max"), "70");
    assert.match(await growth.innerText(), /10 to goal/);
    assert.match(await growth.innerText(), /62 to goal/);
    assert.match(await growth.innerText(), /1.1 paid orders\/day/);
    assert.match(await growth.innerText(), /20% of viewed tabs/);
    assert.match(await growth.innerText(), /4 tabs clicked Buy today; no paid orders recorded/);
    await growth.locator("summary").click();
    assert.match(await growth.innerText(), /Direct \/ unknown/);
    assert.match(await growth.innerText(), /Mobile \/ tablet/);
    assert.match(await growth.innerText(), /Windows Store/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "no horizontal overflow");
    if (screenshotDir) {
      await growth.screenshot({ path: join(screenshotDir, `growth-${label}.png`), animations: "disabled" });
      if (label === "mobile") {
        await growth.locator(".growth-goals").scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(screenshotDir, "growth-mobile-viewport.png"), animations: "disabled" });
        await growth.locator(".growth-breakdown").scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(screenshotDir, "growth-mobile-details-viewport.png"), animations: "disabled" });
      }
    }
    await Promise.all([page.waitForResponse(response => response.url().includes("/api/today?refresh=1")), page.getByRole("button", { name: "Refresh", exact: true }).click()]);
    await page.waitForFunction(() => !document.querySelector("#today-refresh").disabled);
    assert.equal(await growth.locator(".growth-breakdown").getAttribute("open"), "", "refresh preserves expanded breakdown");
    reading = snapshot({ partial: true, missing: true });
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await growth.getByText("Website acquisition data is unavailable.").waitFor();
    assert.equal(await growth.getByRole("progressbar").count(), 0, "unknown orders must not imply a goal gap");
    assert.match(await growth.innerText(), /Partial provider coverage/);
    assert.doesNotMatch(await growth.innerText(), /to goal|Check checkout:/);
    // Verified-Live-shaped but fully fake Dodo data, deliberately long opaque ref.
    reading = snapshot();
    reading.orders = complete(2);
    reading.gross = { value: 999, state: "partial" };
    reading.providers.dodo = { orders: 2, gross: [{ cents: 999, currency: "EUR" }, { cents: 99900, currency: "INR" }] };
    reading.dodo = { currencies: [
      {currency:"EUR",paid:1,last_success_ms:at,gross_minor:999,held:1,pending:0,fulfilled:0,partial:0,full:0,disputed:0,net_minor:null},
      {currency:"INR",paid:1,last_success_ms:at,gross_minor:99900,held:0,pending:1,fulfilled:0,partial:0,full:0,disputed:0,net_minor:null},
    ], undated:0, operations:{slaMinutes:15,held:1,overdue:1,needsAttention:true,
      issues:[{orderRef:"pay_"+"A".repeat(120),reason:"payment_or_consent_review"}]} };
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    const dodo=page.getByRole("region",{name:"Dodo Payments ledger"});
    await dodo.getByText("Payment delivery needs attention").waitFor();
    assert.match(await dodo.innerText(), /awaiting delivery/);
    assert.match(await dodo.innerText(), /Net settlement unavailable/);
    assert.match(await dodo.innerText(), /Lifetime sales, net and wallet below remain Stripe and Lemon Squeezy only/);
    assert.equal(await growth.getByRole("progressbar",{name:"Today goal progress"}).getAttribute("value"),"2");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Dodo alert must wrap mobile order reference");
    if(screenshotDir)await dodo.screenshot({path:join(screenshotDir,`dodo-${label}.png`),animations:"disabled"});
    reading = { ...snapshot({partial:true}), dodo:null, providers:{...snapshot({partial:true}).providers,dodo:{orders:null,gross:null}} };
    await page.getByRole("button",{name:"Refresh",exact:true}).click();
    await dodo.getByText("Ledger unavailable. Dodo totals cannot be verified.").waitFor();
    assert.equal(await growth.getByRole("progressbar").count(),0);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`Growth dashboard ${label}: passed`);
  }
} finally { await browser.close(); }
