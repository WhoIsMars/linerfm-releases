import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { sqliteD1 } from "../../stats/test/sqlite-d1";
import { handleNewsletter, NEWSLETTER_ORIGIN, NEWSLETTER_VERSION } from "../../stats/src/newsletter";
const schema = readFileSync(new URL("../../stats/migrations/0007_newsletter_signups.sql", import.meta.url), "utf8");

async function mock(page: Page, providerStatus = 200) {
  const db = await sqliteD1(schema);
  const sent: { text: string; to: string[] }[] = [], posts: unknown[] = [], actions: { path: string; method: string; hasQuery: boolean }[] = [];
  const env = {
    DB: db.d1, RESEND_API_KEY: "synthetic-only", NEWSLETTER_ENABLED: "1",
    LEAD_LIMIT: { limit: async () => ({ success: true }) },
  };
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(init.body as string));
    return new Response(null, { status: providerStatus });
  }) as unknown as typeof fetch;
  await page.route("**/*", async r => {
    const incoming = r.request(), url = new URL(incoming.url());
    if (url.origin === NEWSLETTER_ORIGIN) {
      if (!url.pathname.startsWith("/newsletter")) return r.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
      // Browser preview runs on localhost. Forward to the actual handler as the production
      // website origin and use SQLite + a fake Resend. No real network request is performed.
      const headers = new Headers(incoming.headers()); headers.set("Origin", "https://linerfm.xyz"); headers.set("CF-Connecting-IP", "203.0.113.1");
      const data = incoming.postData();
      if (url.pathname === "/newsletter" && data) posts.push(JSON.parse(data));
      if (url.pathname !== "/newsletter") actions.push({ path: url.pathname, method: incoming.method(), hasQuery: !!url.search });
      const response = await handleNewsletter(new Request(incoming.url(), {
        method: incoming.method(), headers, ...(data !== null ? { body: data } : {}),
      }), env, Date.UTC(2026, 11, 28, 12), fetchImpl);
      const h = Object.fromEntries(response.headers.entries());
      h["access-control-allow-origin"] = "*";
      return r.fulfill({ status: response.status, headers: h, body: await response.text() });
    }
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return r.continue();
    if (url.hostname === "api.github.com") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ tag_name: "v2.3.1", assets: [] }) });
    return r.abort();
  });
  return { db, sent, posts, actions };
}
const link = (text: string, type: string) => text.split("\n").find(t => t.includes("/newsletter/" + type + "/#"))!;
test("mobile: explicit consent, actual handler confirmation and unsubscribe, no real mail", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const s = await mock(page);
  await page.goto("/it/#newsletter");
  const section = page.locator("#newsletter");
  await expect(section.getByRole("heading", { name: "Rimani in contatto" })).toBeVisible();
  await expect(section.getByRole("link", { name: /Informativa sulla privacy/ })).toHaveAttribute("href", "/privacy/#newsletter");
  const email = section.getByRole("textbox", { name: "Indirizzo email" }), consent = section.getByRole("checkbox");
  const submit = section.getByRole("button", { name: "Iscriviti" });
  await expect(consent).not.toBeChecked();
  await email.fill("synthetic@example.test");
  await submit.click();
  expect(s.posts).toHaveLength(0);
  await consent.check(); await submit.click();
  await expect(section.getByRole("status")).toContainText("Controlla la posta");
  expect(s.posts).toEqual([{ email: "synthetic@example.test", locale: "it", consent: true, version: NEWSLETTER_VERSION }]);
  expect(s.sent).toHaveLength(1);
  expect(s.db.all("SELECT confirmed_ts FROM newsletter_signups")).toEqual([{ confirmed_ts: null }]);
  const confirm = new URL(link(s.sent[0].text, "confirm"));
  expect(confirm.origin).toBe("https://linerfm.xyz");
  expect(confirm.search).toBe("");
  await page.goto(confirm.pathname + confirm.hash);
  await expect(page).toHaveURL(/\/newsletter\/confirm\/$/);
  expect(s.actions).toHaveLength(0);
  expect(s.db.all("SELECT confirmed_ts FROM newsletter_signups")).toEqual([{ confirmed_ts: null }]);
  await page.getByRole("button", { name: "Conferma iscrizione" }).click();
  await expect(page.getByText("Iscrizione completata.", { exact: false })).toBeVisible();
  expect(s.db.all("SELECT confirmed_ts FROM newsletter_signups")[0].confirmed_ts).not.toBeNull();
  const unsubscribe = new URL(link(s.sent[0].text, "unsubscribe"));
  expect(unsubscribe.origin).toBe("https://linerfm.xyz");
  await page.goto(unsubscribe.pathname + unsubscribe.hash);
  await expect(page).toHaveURL(/\/newsletter\/unsubscribe\/$/);
  expect(s.actions).toHaveLength(1);
  expect(s.db.all("SELECT confirmed_ts FROM newsletter_signups")).toHaveLength(1);
  await page.getByRole("button", { name: "Disiscriviti", exact: true }).click();
  await expect(page.getByText("Iscrizione annullata.", { exact: false })).toBeVisible();
  expect(s.db.all("SELECT confirmed_ts FROM newsletter_signups")).toHaveLength(0);
  expect(s.actions).toEqual([{path:"/newsletter/confirm",method:"POST",hasQuery:false},{path:"/newsletter/unsubscribe",method:"POST",hasQuery:false}]);
});
test("provider failure keeps the form and does not claim signup succeeded", async ({ page }) => {
  const s = await mock(page, 500);
  await page.goto("/#newsletter");
  const section = page.locator("#newsletter");
  await section.getByRole("textbox", { name: "Email address" }).fill("synthetic@example.test");
  await section.getByRole("checkbox").check(); await section.getByRole("button", { name: "Sign up" }).click();
  await expect(section.getByRole("alert")).toContainText("couldn't send");
  expect(s.sent).toHaveLength(1);
  await expect(section.getByRole("textbox", { name: "Email address" })).toHaveValue("synthetic@example.test");
  await expect(section.getByRole("status")).toBeHidden();
});
test("all five home locales show a separate localized signup after the download section", async ({ page }) => {
  await mock(page);
  for (const [path, title] of [["/", "Keep in touch"], ["/it/", "Rimani in contatto"], ["/es/", "Sigamos en contacto"], ["/fr/", "Restons en contact"], ["/de/", "Bleib in Kontakt"]]) {
    await page.goto(path + "#newsletter");
    await expect(page.locator("#newsletter").getByRole("heading", { name: title })).toBeVisible();
    await expect(page.locator("#top").locator("form[data-newsletter]")).toHaveCount(0);
    await expect(page.locator("#newsletter").getByRole("checkbox")).not.toBeChecked();
  }
});

