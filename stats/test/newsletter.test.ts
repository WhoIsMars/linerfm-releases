import { describe, expect, it } from "vitest";
import { cleanupNewsletter, DAILY_MAX, handleNewsletter, NEWSLETTER_ORIGIN, NEWSLETTER_VERSION, newsletterMail } from "../src/newsletter";
import schema from "../migrations/0007_newsletter_signups.sql?raw";
import { sqliteD1 } from "./sqlite-d1";
const now = Date.UTC(2026, 11, 28, 12);
const DAY = 86_400_000;
const ORIGIN = "https://linerfm.xyz";
const req = (body: unknown, origin = ORIGIN) => new Request(NEWSLETTER_ORIGIN + "/newsletter", {
  method: "POST", headers: { Origin: origin, "Content-Type": "text/plain", "CF-Connecting-IP": "203.0.113.1" }, body: typeof body === "string" ? body : JSON.stringify(body),
});
const body = { email: "Synthetic@Example.test", consent: true, locale: "it", version: NEWSLETTER_VERSION };
type Mail = { to: string[]; subject: string; from: string; text: string; headers: Record<string, string>; html: string; attachments: { content_id: string; content_type: string; content: string }[] };
async function setup(status = 200) {
  const db = await sqliteD1(schema);
  const sent: Mail[] = [], keys: string[] = [];
  const env = {
    DB: db.d1, RESEND_API_KEY: "synthetic-only", NEWSLETTER_ENABLED: "1",
    LEAD_LIMIT: { limit: async ({ key }: { key: string }) => { keys.push(key); return { success: true }; } },
  };
  const fetchImpl = (async (url: string, init: RequestInit) => {
    expect(url).toBe("https://api.resend.com/emails");
    sent.push(JSON.parse(init.body as string));
    return new Response(null, { status });
  }) as unknown as typeof fetch;
  const call = (r: Request, at = now) => handleNewsletter(r, env, at, fetchImpl);
  const send = (payload: unknown = body, at = now, origin = ORIGIN) => call(req(payload, origin), at);
  const rows = () => db.all("SELECT * FROM newsletter_signups");
  return { db, sent, keys, env, call, send, rows };
}
const link = (m: Mail, type: "confirm" | "unsubscribe") => m.text.split("\n").find(t => t.includes("/newsletter/" + type + "/#"))!;
const workerGet = (href: string, type: "confirm" | "unsubscribe") =>
  new Request(NEWSLETTER_ORIGIN + "/newsletter/" + type + "?" + new URL(href).hash.slice(1));
const form = (href: string, type: "confirm" | "unsubscribe") => {
  const q = new URLSearchParams(new URL(href).hash.slice(1));
  return new Request(NEWSLETTER_ORIGIN + "/newsletter/" + type, {
    method: "POST", body: new URLSearchParams({ token: q.get("token")!, lang: q.get("lang")! }),
  });
};

describe("newsletter separate opt-in", () => {
  it("uses branded HTML and plain alternative, CID logo, explicit consent and a pending record", async () => {
    const s = await setup();
    const res = await s.send();
    expect(res.status).toBe(202);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    expect(s.sent).toHaveLength(1);
    const m = s.sent[0];
    expect(m.to).toEqual(["synthetic@example.test"]);
    expect(m.subject).toContain("Conferma");
    expect(m.from).toBe("LinerFM <hello@linerfm.xyz>");
    expect(m.html).toContain('src="cid:linerfm-logo"');
    expect(m.html).not.toMatch(/<img[^>]+src="https:/);
    expect(m.html).toContain("https://linerfm.xyz/newsletter/confirm/#token=");
    expect(m.attachments[0]).toMatchObject({ content_id: "linerfm-logo", content_type: "image/png" });
    expect(m.attachments[0].content.length).toBeGreaterThan(100);
    expect(m.text).toContain("https://linerfm.xyz/newsletter/confirm/#token=");
    expect(m.text).not.toContain("Synthetic@Example.test");
    expect(m.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(link(m, "confirm")).not.toContain("synthetic@example.test");
    expect(s.rows()[0]).toMatchObject({ email: "synthetic@example.test", locale: "it", consent_version: NEWSLETTER_VERSION, request_ts: now, expires_ts: now + 2 * DAY, confirmed_ts: null, delivery: "sent" });
    expect(s.rows()[0].confirm_hash).not.toBe(new URLSearchParams(new URL(link(m, "confirm")).hash.slice(1)).get("token"));
    expect(Object.keys(s.rows()[0])).not.toContain("ip");
    expect(s.keys).toEqual(["newsletter:203.0.113.1"]);
    expect(await s.send(body, now + 60_000).then(r => r.status)).toBe(202);
    expect(s.sent).toHaveLength(1);
  });

  it("GET previews do not subscribe or unsubscribe; only valid POST does, then data deletes", async () => {
    const s = await setup(); await s.send();
    const m = s.sent[0], confirm = link(m, "confirm"), unsub = link(m, "unsubscribe");
    const page = await s.call(workerGet(confirm, "confirm"));
    expect(await page.text()).toContain("Conferma iscrizione");
    expect(page.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(s.rows()[0].confirmed_ts).toBeNull();
    const posted = new Request(form(confirm, "confirm"), { headers: { Origin: ORIGIN, "Content-Type": "application/x-www-form-urlencoded" } });
    const result = await s.call(posted, now + 1000);
    expect(result.status).toBe(200);
    expect(result.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    expect(s.rows()[0]).toMatchObject({ confirmed_ts: now + 1000, confirm_hash: null, expires_ts: null });
    await s.call(workerGet(unsub, "unsubscribe")); expect(s.rows()).toHaveLength(1);
    const stopped = await s.call(form(unsub, "unsubscribe"), now + 2000);
    expect(await stopped.text()).toContain("Iscrizione annullata");
    expect(s.rows()).toHaveLength(0);
  });

  it("RFC 8058 one-click unsubscribe POST works, is idempotent and stays available even if signups disabled", async () => {
    const s = await setup(); await s.send();
    const m = s.sent[0], href = m.headers["List-Unsubscribe"].slice(1,-1);
    await s.call(form(link(m, "confirm"), "confirm"));
    s.env.NEWSLETTER_ENABLED = "0";
    for (let i = 0; i < 2; i++) {
      const r = await s.call(new Request(href, { method: "POST", body: "List-Unsubscribe=One-Click", headers: { "Content-Type": "application/x-www-form-urlencoded" } }));
      expect(r.status).toBe(200);
      expect(s.rows()).toHaveLength(0);
    }
  });

  it("refuses invalid addresses, missing consent, outdated version, malformed data or foreign origin", async () => {
    const s = await setup();
    for (const bad of [{ ...body, email: "foo" }, { ...body, consent: false }, { ...body, version: "old" }, { ...body, locale: "xx" }, "null", "x".repeat(1100)]) {
      expect(await s.send(bad).then(r => r.status)).toBe(400);
    }
    expect(await s.send(body, now, "https://evil.example").then(r => r.status)).toBe(403);
    expect(s.rows()).toHaveLength(0); expect(s.sent).toHaveLength(0);
  });

  it("no sender or consent switch means 503 before storing", async () => {
    const s = await setup();
    s.env.NEWSLETTER_ENABLED = "0";
    expect(await s.send().then(r => r.status)).toBe(503);
    s.env.NEWSLETTER_ENABLED = "1"; s.env.RESEND_API_KEY = "";
    expect(await s.send().then(r => r.status)).toBe(503);
    expect(s.rows()).toHaveLength(0); expect(s.sent).toHaveLength(0);
  });

  it("truthfully reports mail failure and limits retry per address", async () => {
    const s = await setup(500);
    expect(await s.send().then(r => r.status)).toBe(503);
    expect(s.rows()[0].delivery).toBe("failed");
    expect(await s.send(body, now + 1000).then(r => r.status)).toBe(503);
    expect(s.sent).toHaveLength(1);
    expect(await s.send(body, now + 3_600_001).then(r => r.status)).toBe(503);
    expect(s.sent).toHaveLength(2);
  });

  it("rate limits both by ephemeral IP key and a database-wide send budget", async () => {
    const s = await setup();
    s.env.LEAD_LIMIT.limit = async () => ({ success: false });
    expect(await s.send().then(r => r.status)).toBe(429);
    s.env.LEAD_LIMIT.limit = async () => ({ success: true });
    for (let i = 0; i < DAILY_MAX; i++) expect(await s.send({ ...body, email: "synthetic" + i + "@example.test" }).then(r => r.status)).toBe(202);
    expect(await s.send().then(r => r.status)).toBe(429);
    expect(s.sent).toHaveLength(DAILY_MAX); expect(s.rows()).toHaveLength(DAILY_MAX);
  });

  it("expired links cannot confirm and cron removes pending rows, not active opt-ins", async () => {
    const s = await setup();
    await s.send(); await s.call(form(link(s.sent[0], "confirm"), "confirm"), now + 1000);
    await s.send({ ...body, email: "second@example.test" });
    const expired = form(link(s.sent[1], "confirm"), "confirm");
    expect(await s.call(expired, now + DAY * 2 + 1).then(r => r.status)).toBe(400);
    await cleanupNewsletter(s.env, now + DAY * 2 + 1);
    expect(s.rows()).toHaveLength(1);
    expect(s.rows()[0].confirmed_ts).toBe(now + 1000);
  });

  it("new consent after expiry gets new token, and prior token cannot confirm", async () => {
    const s = await setup();
    await s.send(); const old = link(s.sent[0], "confirm");
    await s.send(body, now + DAY * 2 + 1);
    expect(link(s.sent[1], "confirm")).not.toBe(old);
    expect(await s.call(form(old, "confirm"), now + DAY * 2 + 1).then(r => r.status)).toBe(400);
    expect(await s.call(form(link(s.sent[1], "confirm"), "confirm"), now + DAY * 2 + 2).then(r => r.status)).toBe(200);
  });

  it("includes confirmation in all five locales", async () => {
    const s = await setup();
    for (const lang of ["en", "it", "es", "fr", "de"]) {
      expect(await s.send({ ...body, locale: lang, email: lang + "@example.test" }).then(r => r.status)).toBe(202);
      const m = s.sent.at(-1)!;
      const res = await s.call(workerGet(link(m, "confirm"), "confirm"));
      expect(await res.text()).toContain('lang="' + lang + '"');
    }
  });
});


describe("newsletter email theme preferences", () => {
  const rgb = (hex: string) => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
  const invert = (hex: string) => "#" + rgb(hex).map(v => (255-v).toString(16).padStart(2,"0")).join("");
  const luminance = (hex: string) => rgb(hex).map(v => {
    const x = v/255;
    return x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4;
  }).reduce((a,v,i) => a+v*[.2126,.7152,.0722][i],0);
  const contrast = (fg: string, bg: string) => (Math.max(luminance(fg),luminance(bg))+.05)/(Math.min(luminance(fg),luminance(bg))+.05);
  it("uses a readable light inline fallback and a dark media enhancement, not forced dark hacks", () => {
    const m = newsletterMail("en","a".repeat(64),"b".repeat(64));
    expect(m.html).toContain('name="color-scheme" content="light dark"');
    expect(m.html).toContain("@media (prefers-color-scheme: dark)");
    expect(m.html).toContain("max-width:560px;background:#ffffff");
    expect(m.html).toContain(".lf-card{background-color:#141514!important");
    expect(m.html).not.toContain("mix-blend-mode");
    expect(m.html).toContain('src="cid:linerfm-logo"');
    expect(m.html).not.toMatch(/<img[^>]+src="https:/);
    // AA contrast in both authored themes and in a conservative mathematical full-inversion
    // approximation. Gmail's own transformation is not identical to this calculation.
    const pairs = [["#171b18","#ffffff"],["#47534b","#ffffff"],["#526158","#ffffff"],["#137b3b","#ffffff"],["#25342a","#ffffff"],
      ["#ffffff","#137b3b"],["#f5f6f5","#141514"],["#d0d4d0","#141514"],["#a6afa6","#141514"],["#52e67c","#141514"],["#e0e5e0","#141514"],["#07160b","#42dc75"]];
    for (const [fg,bg] of pairs) {
      expect(contrast(fg,bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(invert(fg),invert(bg))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
