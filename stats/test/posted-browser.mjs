// Prova nel browser: "Posted" toglie il video da Review come il voto, e si può annullare.
//   node test/posted-browser.mjs [cartella screenshot]
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const wrapper = await readFile(new URL("../src/dash/page.ts", import.meta.url), "utf8");
const html = JSON.parse(wrapper.slice(wrapper.indexOf("export const PAGE = ") + "export const PAGE = ".length).trim().slice(0, -1));
const origin = "https://dashboard.example.test";
const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
try {
  for (const [label, viewport, hash] of [
    ["mobile-reels", { width: 390, height: 844 }, "#queue"], ["mac-reels", { width: 1440, height: 900 }, "#queue-reels"],
    ["mac-list", { width: 1440, height: 900 }, "#queue-desktop"], ["mobile-list", { width: 390, height: 844 }, "#queue-desktop"],
  ]) {
    const item = (id, status, time) => ({ id, status, time, date: today, title: `Video ${id}`, type: "reel", platforms: ["tiktok"], folder: `queue/${id}`,
      video: `queue/${id}/video.mp4`, cover: null, slides: [], images: [], variants: [], texts: {}, notes: "", judge: { verdict: null, scores: [] }, reviewed: null, overdue: false });
    const items = [item("a", "pronto", "23:57"), item("b", "bloccato", "23:58"), item("c", "pronto", "23:59")], writes = [];
    const page = await browser.newPage({ viewport, hasTouch: viewport.width < 500, isMobile: viewport.width < 500, reducedMotion: "reduce" });
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.route(origin + "/**", (route) => {
      const req = route.request(), url = new URL(req.url()), api = url.pathname.replace("/dashboard/api/", "");
      if (url.pathname === "/dashboard") return route.fulfill({ contentType: "text/html", body: html });
      if (req.method() === "POST" && api === "schedule") {
        const b = req.postDataJSON(); writes.push(b); Object.assign(items.find((i) => i.id === b.id), { date: b.date, time: b.time, status: b.status });
        return route.fulfill({ json: { changed: true, pending: true } });
      }
      if (api === "items") {
        const st = (url.searchParams.get("status") || "pronto,da creare,bloccato,da rifare").split(",");
        return route.fulfill({ json: items.filter((i) => st.includes(i.status)).map((i) => ({ ...i, to_review: true })) });
      }
      if (["unlinked", "decisions", "feedback", "montaggio"].includes(api)) return route.fulfill({ json: [] });
      return route.fulfill({ status: 404, json: { error: "not in this test" } });
    });
    await page.goto(`${origin}/dashboard${hash}`);
    const reels = label.endsWith("reels"), box = (id) => reels ? page.locator(".reel", { hasText: `Video ${id}` }) : page.locator(`article[data-id="${id}"]`);
    const post = (id) => box(id).locator(reels ? '[data-act="posted"]' : "[data-posted]").click();
    const undo = page.locator(".toast button", { hasText: "Undo" });
    const status = (id) => items.find((i) => i.id === id).status;
    await box("c").waitFor({ state: "attached" });

    await post("b");
    await box("b").waitFor({ state: "detached" });
    assert.equal(status("b"), "pubblicato");
    assert.equal(await box("a").count() + await box("c").count(), 2, "gli altri video restano");
    if (shots) await page.screenshot({ path: join(shots, `${label}.png`) });
    await undo.click();
    await box("b").waitFor({ state: "attached" });
    assert.equal(status("b"), "da rifare", "uno stato che la pagina non può scrivere torna come da rifare");

    await post("a");
    await box("a").waitFor({ state: "detached" });
    await undo.click();
    await box("a").waitFor({ state: "attached" });
    assert.deepEqual(writes.at(-1), { id: "a", date: today, time: "23:57", status: "pronto" });

    if (!reels) {  // annullare più tardi, dalla lista in fondo
      await post("c");
      await box("c").waitFor({ state: "detached" });
      await page.locator("#lately summary").click();
      await page.locator('[data-unpost="c"]').click();
      await box("c").waitFor({ state: "attached" });
      assert.equal(status("c"), "pronto");
      assert.equal(await page.locator("#lately").count(), 0);
    }
    assert.deepEqual(errors, []);
    console.log("ok", label);
    await page.close();
  }
} finally { await browser.close(); }
