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
  const traffic = [118, 102, 151, 129, 164, 210, 183, 166, 152, 179, 145, 207, 220];
  const days = [...traffic, visits].map((n, i) => ({
    day: new Date(last - (13 - i) * 86400000).toISOString().slice(0, 10),
    visits: n, downloads: i === 13 ? downloads : [12, 9, 20, 15, 25, 29, 22, 16, 11, 12, 21, 28, 17][i],
    orders: i === 13 ? orders : { value: i % 3 === 0 ? 1 : i % 4 === 1 ? 2 : 0, state: orders.state },
  }));
  return { day, at, nextMidnight: Date.parse(day + "T23:00:00Z"), salesAt: at, visits, downloads, orders, gross, providers, days, since, refusals: partial ? 2 : 0 };
};

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const [label, viewport] of [
    ["mac", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 844 }],
  ]) {
    const mobile = label === "mobile";
    const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1,
      timezoneId: "America/Los_Angeles", reducedMotion: "reduce" });
    let count = 18, at = clock, day = date, partial = false, since = null, calls = 0;
    await context.route(origin + "/**", async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/dashboard") return route.fulfill({ contentType: "text/html", body: html });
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
    await page.evaluate(() => window.runOverviewPoll());
    await download.getByText("(+3)", { exact: true }).waitFor();
    assert.ok(calls > beforePoll, "the periodic update made a request");
    at += 60_000;
    count = 20;
    await page.reload();
    assert.equal(await page.evaluate(() => performance.getEntriesByType("navigation")[0]?.type), "reload");
    await download.getByText("(+2)", { exact: true }).waitFor();
    assert.equal(await download.locator("strong").innerText(), "20");
    assert.equal(await download.locator("strong").evaluate((el) => getComputedStyle(el).animationName), "none");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no page-wide horizontal scroll");

    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, `overview-${label}.png`), fullPage: true });
    const chart = page.getByRole("region", { name: "Visits, downloads & sales" });
    const plotDay = chart.locator(".today-plot-day").last();
    if (mobile) await plotDay.tap(); else await plotDay.hover();
    const tip = chart.getByRole("tooltip");
    assert.match(await tip.innerText(), /Site visits: 184[\s\S]*Downloads: 20[\s\S]*Paid orders: 3/);
    if (!mobile) {
      if (screenshotDir) await page.screenshot({ path: join(screenshotDir, "overview-chart-tooltip.png"), fullPage: true });
      await plotDay.focus();
      await plotDay.press("ArrowLeft");
      assert.match(await tip.innerText(), /Site visits: 220[\s\S]*Downloads: 17/);
    }

    partial = true;
    at += 60_000;
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await page.locator(".today-attention li").filter({ hasText: "Stripe orders are unavailable" }).waitFor();
    assert.equal(await page.locator('[data-metric="orders"] .today-delta').count(), 0);
    assert.equal(await page.locator('[data-metric="gross"] .today-delta').count(), 0);
    assert.equal(await page.locator(".today-attention li").count(), 2);
    if (screenshotDir && !mobile) await page.screenshot({ path: join(screenshotDir, "overview-partial-data.png"), fullPage: true });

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
    if (screenshotDir && mobile) await next.screenshot({ path: join(screenshotDir, "overview-after-midnight.png"), fullPage: true });
    console.log(`PASS ${label} ${viewport.width}×${viewport.height}: first visit, 18 → 20 (+2), manual and timed refresh, full reload, chart tooltip, missing Stripe, Rome midnight`);
    await context.close();
  }
} finally {
  await browser.close();
}
