import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const wrapper = await readFile(new URL("../src/dash/page.ts", import.meta.url), "utf8");
const html = JSON.parse(wrapper.slice(wrapper.indexOf("export const PAGE = ") + "export const PAGE = ".length).trim().slice(0, -1));
const origin = "https://dashboard.example.test";
const date = "2026-12-05";
const clock = Date.parse(date + "T17:42:00+01:00");
const screenshotDir = process.argv[2];
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });

const money = (value) => ({ value, state: "complete" });
const reading = (downloads, at, day, partial, since) => {
  const last = Date.parse(day);
  const visits = day === date ? 184 : 3, orders = money(3), gross = money(2997);
  const providers = {
    stripe: { orders: 2, gross: [{ currency: "EUR", cents: 1998 }] },
    lemon: { orders: 1, gross: [{ currency: "EUR", cents: 999 }] },
  };
  if (partial) {
    Object.assign(orders, { value: 1, state: "partial" });
    Object.assign(gross, { value: 999, state: "partial" });
    providers.stripe = { orders: null, gross: null };
  }
  const firstSixteen = Array.from({ length: 16 }, (_, i) => 70 + (i * 13) % 70);
  const recent = [118, 102, 151, 129, 164, 210, 183, 166, 152, 179, 145, 207, 220];
  const traffic = [...firstSixteen, ...recent, visits];
  const days = traffic.map((n, i) => ({
    day: new Date(last - (29 - i) * 86400000).toISOString().slice(0, 10),
    visits: n, downloads: i === 29 ? downloads : i === 28 ? 17 : 10 + (i * 7) % 22,
    orders: i === 29 ? orders : { value: i % 3 === 0 ? 1 : i % 4 === 1 ? 2 : 0, state: orders.state },
  }));
  return { day, at, nextMidnight: Date.parse(day + "T23:00:00Z"), salesAt: at, visits, downloads, orders, gross, providers, days, since, refusals: partial ? 2 : 0 };
};

// Invented figures: the owner's real ones live only in the database.
const wallet = (own) => ({ today: date, own, live: {
  stripe: { available: -25, pending: 3000, otherCurrencies: false, unlocksComplete: true, schedule: { interval: "daily" }, lagDays: 2,
    unlocks: [{ day: "2026-12-08", cents: 1000, payout: "2026-12-08", bank: "2026-12-10" }, { day: "2026-12-10", cents: 2000, payout: "2026-12-10", bank: "2026-12-14" }],
    payouts: [{ day: "2026-12-01", cents: 4000, currency: "EUR", status: "paid" }, { day: "2026-12-07", cents: 1500, currency: "EUR", status: "in_transit" }] },
  lemon: { payouts: [], waiting: 1200, missingUsd: 3700, nextDay: null } },
  total: own && { mine: own.mine, arrived: 0, stripe: 4475, lemon: 1200, total: own.mine + 5675, missing: own.goal - own.mine - 5675, partial: false } });

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const [label, viewport] of [
    ["mac", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 844 }],
  ]) {
    const mobile = label === "mobile";
    const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1,
      timezoneId: "America/Los_Angeles", reducedMotion: "reduce" });
    let count = 18, at = clock, day = date, partial = false, since = null, calls = 0, own = null;
    await context.route(origin + "/**", async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/dashboard") return route.fulfill({ contentType: "text/html", body: html });
      if (url.pathname === "/dashboard/api/overview-history") return route.fulfill({ json: {
        sales: { paid: 42, byProvider: { stripe: 34, lemon: 8 }, money: {
          combinedGross: [{ cents: 41958, currency: "EUR" }],
          stripeGross: [{ cents: 33966, currency: "EUR" }], lemonGross: [{ cents: 7992, currency: "EUR" }],
        } },
        activeComputers7: 29, websiteDownloaders30: 413,
      } });
      if (url.pathname === "/dashboard/api/wallet") {
        if (route.request().method() === "POST") {
          own = { ...route.request().postDataJSON(), day: date };
          return route.fulfill({ json: own });
        }
        return route.fulfill({ json: wallet(own) });
      }
      if (url.pathname === "/dashboard/api/today") {
        calls++;
        return route.fulfill({ json: reading(count, at, day, partial, url.searchParams.has("since") ? since : null) });
      }
      return route.fulfill({ json: { local: { to_review: 0, decisions_open: 0 } } });
    });
    const first = await context.newPage();
    await first.goto(origin + "/dashboard");
    const firstDownload = first.locator('[data-metric="downloads"]');
    await firstDownload.getByText("18", { exact: true }).waitFor();
    assert.equal(await firstDownload.locator(".today-delta").count(), 0, "first visit has no delta");
    await first.close();

    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    at += 60_000;
    count = 20;
    await page.addInitScript(() => {
      const schedule = window.setTimeout;
      window.setTimeout = (callback, delay, ...args) => {
        if (delay === 120_000) {
          window.runOverviewPoll = () => callback(...args);
          return 0;
        }
        return schedule(callback, delay, ...args);
      };
    });
    await page.goto(origin + "/dashboard");
    await page.getByRole("heading", { name: "Today", exact: true }).waitFor();
    const download = page.locator('[data-metric="downloads"]');
    await download.getByText("(+2)", { exact: true }).waitFor();
    assert.equal(await download.locator("strong").innerText(), "20");
    await Promise.all([
      page.waitForResponse((response) => response.url().includes("/api/today?refresh=1")),
      page.getByRole("button", { name: "Refresh", exact: true }).click(),
    ]);
    await page.waitForFunction(() => !document.querySelector("#today-refresh")?.disabled);
    await download.getByText("(+2)", { exact: true }).waitFor();
    at += 120_000;
    count = 21;
    const beforePoll = calls;
    const purse = page.getByRole("region", { name: "Money and goal" });
    await purse.getByLabel("Money I have now (€)").fill("1.234,5");
    await page.evaluate(() => window.runOverviewPoll());
    await download.getByText("(+3)", { exact: true }).waitFor();
    assert.equal(await purse.getByLabel("Money I have now (€)").inputValue(), "1.234,5", "the periodic update keeps the typed figure");
    await purse.getByLabel("Goal (€)").fill("abc");
    await purse.getByRole("button", { name: "Save" }).click();
    await purse.getByText("Write amounts like").waitFor();
    assert.equal(own, null, "an unclear amount is not sent");
    await purse.getByLabel("Goal (€)").fill("2000");
    await purse.getByRole("button", { name: "Save" }).click();
    await purse.getByText("€708.75 to go").waitFor();
    assert.deepEqual([own.mine, own.goal], [123450, 200000]);
    assert.match(await purse.innerText(), /Unlocks on Stripe\s+In your bank around 10 Dec/);
    assert.match(await purse.innerText(), /payouts start at \$50, about \$37\.00 missing/);
    assert.ok(calls > beforePoll, "the periodic update made a request");
    at += 60_000;
    count = 20;
    await page.reload();
    assert.equal(await page.evaluate(() => performance.getEntriesByType("navigation")[0]?.type), "reload");
    await download.getByText("(+2)", { exact: true }).waitFor();
    assert.equal(await download.locator("strong").innerText(), "20");
    assert.equal(await download.locator("strong").evaluate((el) => getComputedStyle(el).animationName), "none");
    const metricsColors = await page.locator(".today-number strong").evaluateAll((values) =>
      values.map((value) => getComputedStyle(value).color));
    assert.deepEqual(metricsColors, ["rgb(127, 200, 255)", "rgb(88, 223, 208)", "rgb(99, 230, 159)", "rgb(99, 230, 159)"]);
    await page.getByText("Active computers", { exact: true }).waitFor();
    await page.getByText("Website downloaders", { exact: true }).waitFor();
    await page.getByText("Gross total", { exact: true }).waitFor();
    await page.getByText("Gross sales by provider", { exact: true }).waitFor();
    await page.getByText("Last 7 days above · Chart: last 30 days", { exact: true }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no page-wide horizontal scroll");

    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, `overview-restored-${label}.png`), fullPage: true });
    const chart = page.getByRole("region", { name: "Visits, downloads and sales" });
    assert.equal(await chart.locator("svg.chart rect.hit").count(), 30);
    assert.deepEqual(await chart.locator("svg.chart .ln").evaluateAll((lines) => lines.map((line) => getComputedStyle(line).stroke)),
      ["rgb(127, 200, 255)", "rgb(88, 223, 208)"]);
    const plotDay = chart.locator("svg.chart rect.hit").last();
    if (mobile) await plotDay.tap(); else await plotDay.hover();
    const tip = page.getByRole("tooltip");
    assert.match(await tip.innerText(), /184 site visits[\s\S]*20 downloads[\s\S]*3 paid orders/);
    if (!mobile) {
      if (screenshotDir) await page.screenshot({ path: join(screenshotDir, "overview-restored-chart-tooltip.png"), fullPage: true });
      await plotDay.focus();
      await plotDay.press("ArrowLeft");
      assert.match(await tip.innerText(), /220 site visits[\s\S]*17 downloads/);
    }

    partial = true;
    at += 60_000;
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await page.locator(".today-attention li").filter({ hasText: "Stripe orders are unavailable" }).waitFor();
    assert.equal(await page.locator('[data-metric="orders"] .today-delta').count(), 0);
    assert.equal(await page.locator('[data-metric="gross"] .today-delta').count(), 0);
    assert.equal(await page.locator(".today-attention li").count(), 2);
    if (screenshotDir && !mobile) await page.screenshot({ path: join(screenshotDir, "overview-restored-partial-data.png"), fullPage: true });

    const currentAt = at;
    day = "2026-12-06";
    at = Date.parse(day + "T00:01:00+01:00");
    count = 2;
    since = { at: currentAt, visits: 6, downloads: 4 };
    await page.close();
    const next = await context.newPage();
    next.on("pageerror", (error) => errors.push(error.message));
    await next.goto(origin + "/dashboard");
    await next.getByRole("heading", { name: "Since your last visit" }).waitFor();
    assert.equal(await next.locator('[data-metric="downloads"] .today-delta').count(), 0);
    assert.match(await next.locator(".today-since").innerText(), /Downloads\s+4/);
    assert.deepEqual(errors, []);
    if (screenshotDir && mobile) await next.screenshot({ path: join(screenshotDir, "overview-restored-after-midnight.png"), fullPage: true });
    console.log(`PASS ${label} ${viewport.width}×${viewport.height}: historical KPI cards, distinct metric colors, original 30-day chart and tooltip, 18 → 20 (+2), refresh, missing Stripe, Rome midnight`);
    await context.close();
  }
} finally {
  await browser.close();
}
