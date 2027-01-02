import { describe, expect, it } from "vitest";
import { handleDashOnline } from "../src/dash-online";
import type { todayData } from "../src/dash-today";
import { PAGE } from "../src/dash/page";
import SCHEMA from "../schema.sql?raw";
import { sqliteD1 } from "./sqlite-d1";

type Today = Awaited<ReturnType<typeof todayData>>;

const now = Date.parse("2026-12-06T00:05:00+01:00");
const auth = { Authorization: "Basic " + btoa("owner:fixture") };
const paid = { test_mode: false, status: "paid", refunded: false, total: 999, currency: "EUR", user_email: "buyer@example.test" };
const lemon = (id: string, patch: Record<string, unknown> = {}) => ({ id, attributes: {
  ...paid, created_at: "2026-12-06T00:01:00+01:00", ...patch,
} });
const stripe = { id: "cs_live_a", payment_intent: "pi_a", livemode: true, mode: "payment",
  status: "complete", payment_status: "paid", amount_total: 1299, currency: "eur" };

async function setup(fetchImpl: typeof fetch = async (input) => {
  const url = new URL(String(input));
  if (url.hostname === "api.lemonsqueezy.com") return Response.json({ data: [
    lemon("1"), lemon("1"), lemon("2", { status: "pending" }), lemon("3", { test_mode: true }),
    lemon("4", { status: "refunded", refunded: true }), lemon("5", { total: 0 }),
    lemon("6", { created_at: "2026-12-05T23:59:00+01:00" }),
  ], meta: { page: { lastPage: 1 } } });
  if (url.hostname === "api.stripe.com") return Response.json({ data: [stripe, stripe], has_more: false });
  throw Error("Unexpected data source");
}) {
  const db = await sqliteD1(SCHEMA + "CREATE TABLE licenses (source, order_id, payment_ref, created_at INTEGER, status);");
  const env = { DB: db.d1, DASH_PASSWORD: "fixture", LS_API_KEY: "lemon-fixture", DASH_STRIPE_READ_KEY: "rk_live_fixture" };
  const request = (at = now, since = "", headers: HeadersInit = auth) => handleDashOnline(
    new Request("https://stats.example/dashboard/api/today" + since, { headers }), env, at, fetchImpl,
  );
  return { db, request, env };
}

describe("private Today aggregates", () => {
  it("restores the original 30-day chart window", async () => {
    const { request } = await setup();
    const result = await (await request())!.json() as Today;
    expect(result.days).toHaveLength(30);
    expect(result.days[0]?.day).toBe("2026-11-07");
    expect(result.days.at(-1)?.day).toBe("2026-12-06");
  });

  it("serves the historical figures behind login without returning buyer or order records", async () => {
    const { db } = await setup();
    db.exec(`INSERT INTO licenses VALUES ('stripe','cs_live_a','pi_a',${now / 1000 - 7200},'active')`);
    const env = { DB: db.d1, DASH_PASSWORD: "fixture", LS_API_KEY: "lemon-fixture", DASH_STRIPE_READ_KEY: "rk_live_fixture" };
    const external: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "api.lemonsqueezy.com") return Response.json({ data: [lemon("1", { order_number: 1057 })] });
      if (url.pathname === "/v1/checkout/sessions") return Response.json({ data: [stripe], has_more: false });
      if (url.pathname === "/v1/balance") return Response.json({
        livemode: true, available: [{ amount: 230, currency: "eur" }], pending: [{ amount: 70, currency: "eur" }],
      });
      return Response.json([]);
    };
    const url = "https://stats.example/dashboard/api/overview-history";
    expect((await handleDashOnline(new Request(url), env, now, external))!.status).toBe(401);
    const response = (await handleDashOnline(new Request(url, { headers: auth }), env, now, external))!;
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const result = await response.text();
    expect(JSON.parse(result)).toMatchObject({
      sales: { paid: 2, byProvider: { stripe: 1, lemon: 1 }, money: {
        combinedGross: [{ cents: 2298, currency: "EUR" }],
        stripeBalance: { available: [{ cents: 230, currency: "EUR" }], pending: [{ cents: 70, currency: "EUR" }] },
      } },
      activeComputers7: 0, websiteDownloaders30: 0,
    });
    expect(result).not.toMatch(/buyer@example|cs_live_|pi_a|1057|fixture|"orders":\[|"list":/);
  });

  it("uses Rome dates and reconstructs traffic after a cross-midnight visit", async () => {
    const { db, request } = await setup();
    const before = Date.parse("2026-12-05T23:57:00+01:00");
    db.exec(`INSERT INTO hits (ts,kind,path,ref,src,arch,sid,country) VALUES
      (${now - 8 * 60000},'view','/','','','','a',''),
      (${now - 6 * 60000},'download','/','','','','a',''),
      (${now - 4 * 60000},'view','/','','','','a',''),
      (${now - 3 * 60000},'download','/','','','','a',''),
      (${now - 2 * 60000},'download','/','','','','a',''),
      (${now - 1 * 60000},'download','/','','test','','b','')`);
    const result = await (await request(now, "?since=" + before))!.json() as Today;
    expect(result).toMatchObject({
      day: "2026-12-06", visits: 1, downloads: 1, nextMidnight: Date.parse("2026-12-07T00:00:00+01:00"),
      since: { at: before, visits: 1, downloads: 2 },
    });
    expect(result.days.slice(-2)).toMatchObject([
      { day: "2026-12-05", visits: 1, downloads: 1 },
      { day: "2026-12-06", visits: 1, downloads: 1 },
    ]);
  });

  it("shows the 10 paid-order goal and same-tab acquisition signals without leaking identifiers", async () => {
    const { db, request } = await setup();
    db.exec("ALTER TABLE hits ADD COLUMN client TEXT NOT NULL DEFAULT ''");
    const t = now - 60_000;
    db.exec(`INSERT INTO hits (ts,kind,path,ref,src,arch,sid,country,client) VALUES
      (${t - 10},'view','/','','youtube_launch','','session-alpha','','desktop'),
      (${t - 9},'view','/','','youtube_launch','','session-alpha','','desktop'),
      (${t - 8},'pricing_view','/','','youtube_launch','','session-alpha','','desktop'),
      (${t - 7},'pricing_view','/','','youtube_launch','','session-alpha','','desktop'),
      (${t - 6},'checkout','/','','youtube_launch','','session-alpha','','desktop'),
      (${t - 5},'checkout','/','','youtube_launch','','session-alpha','','desktop'),
      (${t - 4},'download','/','','youtube_launch','windows-store','session-alpha','','desktop'),
      (${t - 3},'download','/','','youtube_launch','windows','session-alpha','','desktop'),
      (${t - 2},'view','/','google.it','','','session-beta','','mobile'),
      (${t - 1},'checkout','/','','','','session-beta','','mobile'),
      (${t},'download','/','','','apple-silicon','session-beta','','mobile'),
      (${t},'view','/','','','','session-unknown','',''),
      (${t},'checkout','/','','','','session-orphan','',''),
      (${t},'view','/','','test','','session-owner','','desktop'),
      (${t},'checkout','/','','test','','session-owner','','desktop'),
      (${t - 8 * 86400000},'view','/','','','','session-old','','desktop')`);
    const response = (await request())!;
    const raw = await response.text();
    expect(raw).not.toContain('session-');
    expect(JSON.parse(raw)).toMatchObject({ growth: {
      dailyTarget: 10,
      priorWeek: { from: "2026-11-29", through: "2026-12-05", target: 70, orders: { value: 1, state: "complete" } },
      acquisition: { from: "2026-11-30", through: "2026-12-06", viewed: 3, pricing: 1, buy: 2, downloads: 2,
        store: 1, macFile: 1, windowsFile: 1, otherDownload: 0, todayBuyClicks: 3,
        clients: { desktop: 1, mobile: 1, unknown: 1 },
        sources: expect.arrayContaining([ { name: "YouTube", viewed: 1, buy: 1 }, { name: "Google", viewed: 1, buy: 1 }, { name: "Direct / unknown", viewed: 1, buy: 0 } ]) },
    } });
  });

  it("preserves unknown clients and missing coverage instead of presenting zero", async () => {
    const { db, request } = await setup(async () => new Response(null, { status: 503 }));
    db.exec(`INSERT INTO hits (ts,kind,path,ref,src,arch,sid,country) VALUES (${now - 1000},'view','/','','','','legacy-tab','')`);
    const initial = await (await request())!.json();
    expect(initial).toMatchObject({ growth: { priorWeek: { orders: { value: 0, state: "partial" } }, acquisition: { clients: { unknown: 1, mobile: 0, desktop: 0 } } } });
    db.exec("DROP TABLE hits");
    expect(await (await request(now + 1))!.json()).toMatchObject({ growth: { acquisition: null } });
  });

  it("starts a fresh sales reading at Rome midnight even inside the cache lifetime", async () => {
    const { request } = await setup();
    const before = Date.parse("2026-12-05T23:59:30+01:00");
    const after = Date.parse("2026-12-06T00:01:30+01:00") - 15_000;
    expect(await (await request(before))!.json()).toMatchObject({
      day: "2026-12-05", salesAt: before, gross: { value: 999, state: "complete" },
    });
    expect(await (await request(after))!.json()).toMatchObject({
      day: "2026-12-06", salesAt: after, gross: { value: 999, state: "complete" },
    });
  });

  it("uses the pre-transition offset at midnight on Rome's spring DST transition", async () => {
    const { db, request } = await setup();
    const at = Date.parse("2026-03-29T04:30:00+02:00");
    db.exec(`INSERT INTO hits (ts,kind,path,ref,src,arch,sid,country) VALUES
      (${Date.parse("2026-03-28T22:59:00Z")},'view','/','','','','a',''),
      (${Date.parse("2026-03-28T23:01:00Z")},'view','/','','','','a','')`);
    const result = await (await request(at))!.json() as Today;
    expect(result.nextMidnight).toBe(Date.parse("2026-03-29T22:00:00Z"));
    expect(result.days.slice(-2)).toMatchObject([
      { day: "2026-03-28", visits: 1 }, { day: "2026-03-29", visits: 1 },
    ]);
  });

  it("counts unique paid direct Stripe and Lemon orders and returns only verified gross", async () => {
    const { db, request } = await setup();
    db.exec(`INSERT INTO licenses VALUES
      ('stripe','cs_live_a','pi_a',${now / 1000 - 120},'active'),
      ('stripe','cs_live_duplicate','pi_a',${now / 1000 - 119},'inactive'),
      ('ls','cs_live_import','pi_import',${now / 1000 - 110},'active'),
      ('stripe','cs_test_c','pi_test',${now / 1000 - 100},'active'),
      ('stripe','cs_live_refund','pi_refund',${now / 1000 - 100},'disabled')`);
    const response = (await request())!;
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const result = await response.text();
    expect(JSON.parse(result)).toMatchObject({
      orders: { value: 2, state: "complete" }, gross: { value: 2298, state: "complete" },
      providers: { stripe: { orders: 1, gross: [{ currency: "EUR", cents: 1299 }] },
        lemon: { orders: 1, gross: [{ currency: "EUR", cents: 999 }] } },
    });
    expect(result).not.toMatch(/buyer@example|cs_live_|pi_a|fixture|payout|balance/);
    expect((await request(now, "", {}))!.status).toBe(401);
  });

  it("distinguishes known zero from partial orders and unavailable gross", async () => {
    const { db, request } = await setup(async () => new Response(null, { status: 503 }));
    db.exec(`INSERT INTO licenses VALUES ('stripe','cs_live_a','pi_a',${now / 1000 - 100},'active')`);
    const result = await (await request())!.json() as Today;
    expect(result).toMatchObject({ visits: 0, downloads: 0,
      orders: { value: 1, state: "partial" }, gross: { value: null, state: "unavailable" },
      providers: { stripe: { orders: 1, gross: null }, lemon: { orders: null, gross: null } },
    });
    expect(result.days.at(-1)?.orders).toEqual({ value: 1, state: "partial" });
  });

  it("keeps a failed traffic read distinct from zero and leaves sales usable", async () => {
    const { db, request } = await setup();
    db.exec("DROP TABLE hits");
    const result = await (await request())!.json() as Today;
    expect(result).toMatchObject({ visits: null, downloads: null, orders: { value: 1, state: "complete" } });
    expect(result.days.every(({ visits, downloads }) => visits === null && downloads === null)).toBe(true);
  });

  it("does not convert a foreign-currency order to euro or treat it as missing", async () => {
    const { request } = await setup(async () => Response.json({
      data: [lemon("1", { currency: "USD" })], meta: { page: { lastPage: 1 } },
    }));
    expect(await (await request())!.json()).toMatchObject({
      orders: { value: 1, state: "complete" }, gross: { value: 0, state: "partial" },
      providers: { stripe: { orders: 0, gross: [] }, lemon: { orders: 1, gross: [{ currency: "USD", cents: 999 }] } },
    });
  });
});

const point = (day: string, at: number, downloads: number | null, partial = false) => ({
  day, at, downloads, visits: 64, orders: { value: 3, state: partial ? "partial" : "complete" },
  gross: { value: 1000, state: partial ? "partial" : "complete" },
});

function visitHelpers() {
  const start = PAGE.indexOf("function openOverviewVisit("), end = PAGE.indexOf("const overviewVisitKey", start);
  expect(start).toBeGreaterThan(-1);
  return Function(PAGE.slice(start, end) + "\nreturn { openOverviewVisit, overviewChange };")();
}
const storage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) };
};

describe("previous successful Overview visit", () => {
  it("keeps the comparison fixed through 18 → 20, automatic rereads and a full reload", () => {
    const { openOverviewVisit, overviewChange } = visitHelpers();
    const local = storage(), tab = storage(), day = "2026-12-05";
    const first = openOverviewVisit(() => local, () => tab, false);
    expect(first.previous).toBeNull();
    first.save(point(day, now - 2400, 17));
    first.save(point(day, now - 2300, 18));
    expect(overviewChange(point(day, now - 2300, 18), first.previous, "downloads")).toBeNull();
    const currentTab = storage();
    const visit = openOverviewVisit(() => local, () => currentTab, false);
    expect(overviewChange(point(day, now - 2200, 20), visit.previous, "downloads")).toBe(2);
    visit.save(point(day, now - 2200, 20));
    expect(overviewChange(point(day, now - 2100, 21), visit.previous, "downloads")).toBe(3);
    const reload = openOverviewVisit(() => local, () => currentTab, true);
    expect(overviewChange(point(day, now - 2100, 20), reload.previous, "downloads")).toBe(2);
  });

  it("does not replace the previous visit with a read that has no comparable data", () => {
    const { openOverviewVisit } = visitHelpers();
    const local = storage(), day = "2026-12-05";
    const good = point(day, now - 20_000, 18);
    openOverviewVisit(() => local, storage, false).save(good);
    const failed = { ...point(day, now, null, true), visits: null };
    openOverviewVisit(() => local, storage, false).save(failed);
    expect(openOverviewVisit(() => local, storage, false).previous).toEqual(good);
  });

  it("suppresses incomparable changes and allows neutral corrections", () => {
    const { overviewChange } = visitHelpers();
    const prev = point("2026-12-05", now - 9 * 60000, 20);
    const today = point("2026-12-06", now, 2);
    expect(overviewChange(today, prev, "downloads")).toBeNull();
    expect(overviewChange({ ...prev, at: now, downloads: null }, prev, "downloads")).toBeNull();
    expect(overviewChange({ ...prev, at: now, downloads: 18 }, prev, "downloads")).toBe(-2);
    expect(overviewChange(point(prev.day, now, 20, true), prev, "orders")).toBeNull();
    expect(overviewChange(point(prev.day, now, 20, true), prev, "gross")).toBeNull();
  });
});

it("reports Dodo separately without identifiers, invented net or unknown dates in today",async()=>{
 const {db,request,env}=await setup();
 Object.assign(env,{DASH_DODO_BOOK:"1"});
 db.exec(`CREATE TABLE dodo_live_summary(paid_ms,currency,gross_minor,stage,refund,disputed,net_minor);
 INSERT INTO dodo_live_summary VALUES(${now-1000},'INR',99900,'held','partial',1,NULL),(NULL,'EUR',999,'pending','none',0,NULL);`);
 const result=await (await request())!.json() as Today;
 expect(result.dodo).toMatchObject({undated:1, currencies:[{currency:"INR",paid:1,last_success_ms:now-1000,gross_minor:99900,held:1,fulfilled:0,partial:1,disputed:1,net_minor:null}]});
 expect(PAGE).toContain("Dodo Payments");
});
it("does not imply zero during a Dodo ledger outage and stays absent by default",async()=>{
 const {env,request,db}=await setup();
 db.exec(`INSERT INTO licenses VALUES ('stripe','cs_live_a','pi_a',${now / 1000 - 100},'active')`);
 expect(await (await request())!.json()).not.toHaveProperty("dodo");
 Object.assign(env,{DASH_DODO_BOOK:"1"});
 const result=await (await request())!.json() as Today;
 expect(result.dodo).toBeNull();
 expect(result.providers.stripe.orders).toBeGreaterThan(0);
});

it("exposes only bounded Dodo order refs and safe reasons behind explicit owner-only flag",async()=>{
 const {db,request,env}=await setup();
 Object.assign(env,{DASH_DODO_BOOK:"1",DASH_DODO_DELIVERY_SLA_MINUTES:"15"});
 db.exec(`CREATE TABLE dodo_live_summary(paid_ms,currency,gross_minor,stage,refund,disputed,net_minor);
 CREATE TABLE dodo_live_paid_review(payment_id,reason,created_at,status,hidden_email);
 CREATE TABLE dodo_live_delivery(payment_id,created_at,delivered_at,license_key);
 CREATE TABLE dodo_live_revoked(payment_id);
 INSERT INTO dodo_live_paid_review VALUES('pay_old','payment_or_consent_review',${now-86400000},'pending','buyer@example.test'),
 ('pay_unknown','<script>private@example.test</script>',${now-60000},'pending','buyer@example.test'),
 ('pay_resolved','some_reason',${now-60000},'revoked','buyer@example.test');
 INSERT INTO dodo_live_delivery VALUES('pay_late',${Math.floor(now/1000)-900},NULL,'secret-key'),
 ('pay_recent',${Math.floor(now/1000)-60},NULL,'secret-key'),
 ('pay_sent',${Math.floor(now/1000)-1000},${Math.floor(now/1000)-600},'secret-key'),
 ('pay_revoked',${Math.floor(now/1000)-1000},NULL,'secret-key');
 INSERT INTO dodo_live_revoked VALUES('pay_revoked');`);
 let result=await (await request())!.json() as Today;
 expect(result.dodo).not.toHaveProperty("operations");
 Object.assign(env,{DASH_DODO_RECONCILE:"1"});
 expect((await request(now,"",{}))!.status).toBe(401);
 const reply=(await request())!;expect(reply.headers.get("Cache-Control")).toBe("no-store");
 const text=await reply.text();result=JSON.parse(text);
 expect(result.dodo?.operations).toEqual({slaMinutes:15,held:2,overdue:1,needsAttention:true,issues:[
  {orderRef:"pay_old",reason:"payment_or_consent_review"},{orderRef:"pay_late",reason:"delivery_overdue"},{orderRef:"pay_unknown",reason:"manual_review"}]});
 expect(text).not.toMatch(/buyer@example|private@example|secret-key|pay_recent|pay_sent|pay_resolved|pay_revoked/);
 expect(PAGE).toContain("Payment delivery needs attention");
});

// Exact aggregate view from Worker migration 0010_dodo_book.sql (PR37 main
// 2c29c8a6). Only fixture dummy identifiers, no live payments or API calls.
function dodoFixture(db:Awaited<ReturnType<typeof setup>>["db"]){
  db.exec(`CREATE TABLE dodo_live_book(payment_id TEXT PRIMARY KEY NOT NULL,paid_ms INTEGER,currency TEXT,gross_minor INTEGER,
    refund TEXT NOT NULL CHECK(refund IN ('none','partial','full')),disputed INTEGER NOT NULL CHECK(disputed IN (0,1)));
  CREATE INDEX dodo_live_book_paid ON dodo_live_book(paid_ms);
  CREATE TABLE dodo_live_delivery(payment_id TEXT PRIMARY KEY,license_key TEXT NOT NULL,created_at INTEGER NOT NULL,delivered_at INTEGER);
  CREATE TABLE dodo_live_revoked(payment_id TEXT PRIMARY KEY,reason TEXT,created_at INTEGER);
  CREATE VIEW dodo_live_summary AS SELECT b.paid_ms,b.currency,b.gross_minor,
    CASE WHEN d.delivered_at IS NOT NULL THEN 'fulfilled'
    WHEN d.payment_id IS NOT NULL AND r.payment_id IS NULL THEN 'pending'
    ELSE 'held' END AS stage,b.refund,b.disputed,NULL AS net_minor
    FROM dodo_live_book b LEFT JOIN dodo_live_delivery d ON d.payment_id=b.payment_id
    LEFT JOIN dodo_live_revoked r ON r.payment_id=b.payment_id;`);
}
it("includes eligible Dodo successes in Today and 30-day goals without folding currencies, refunds or disputed orders",async()=>{
 const {env,db,request}=await setup();
 dodoFixture(db);
 db.exec(`INSERT INTO licenses VALUES ('stripe','cs_live_a','pi_a',${now/1000-60},'active');
   INSERT INTO dodo_live_book VALUES
    ('pay_eur',${now-1000},'EUR',999,'none',0),
    ('pay_inr',${now-2000},'INR',99900,'partial',0),
    ('pay_old',${now-86400000},'PLN',4000,'none',0),
    ('pay_full',${now-3000},'EUR',999,'full',0),
    ('pay_disputed',${now-4000},'EUR',999,'none',1),
    ('pay_future',${now+1000},'EUR',999,'none',0),
    ('pay_outside',${now-31*86400000},'EUR',999,'none',0);
   INSERT INTO dodo_live_delivery VALUES('pay_eur','fake-key',${now/1000-1},NULL),
    ('pay_inr','fake-key2',${now/1000-2},${now/1000-1});`);
 Object.assign(env,{DASH_DODO_BOOK:"1"});
 const raw=await (await request())!.text();const result=JSON.parse(raw) as Today;
 expect(result.orders).toEqual({value:4,state:"complete"});
 expect(result.providers.dodo).toEqual({orders:2,gross:[{currency:"EUR",cents:999},{currency:"INR",cents:99900}]});
 expect(result.gross).toEqual({value:3297,state:"partial"});
 expect(result.days.at(-2)?.orders).toEqual({value:2,state:"complete"});
 expect(result.growth.priorWeek.orders).toEqual({value:2,state:"complete"});
 expect(result.dodo?.currencies).toEqual(expect.arrayContaining([
  expect.objectContaining({currency:"EUR",paid:3,pending:1,held:2,full:1,disputed:1,net_minor:null}),
  expect.objectContaining({currency:"INR",paid:1,fulfilled:1,partial:1,net_minor:null})]));
 expect(raw).not.toMatch(/pay_eur|pay_inr|pay_full|pay_outside|fake-key/);
});
it("marks undated eligible Dodo successes incomplete instead of treating them as zero revenue",async()=>{
 const {env,db,request}=await setup();dodoFixture(db);
 Object.assign(env,{DASH_DODO_BOOK:"1"});
 db.exec(`INSERT INTO dodo_live_book VALUES
   ('pay_unknown',NULL,'EUR',999,'none',0),
   ('pay_refunded_unknown',NULL,'EUR',999,'full',0),
   ('pay_dated',${now-5000},'EUR',999,'none',0);`);
 const result=await (await request())!.json() as Today;
 expect(result.orders).toEqual({value:2,state:"partial"});
 expect(result.growth.priorWeek.orders.state).toBe("partial");
 expect(result.providers.dodo).toEqual({orders:null,gross:null});
 expect(result.gross.state).toBe("partial");
 expect(result.dodo?.undated).toBe(2);
});
it("keeps verified dated order counts with unsupported or missing gross and does not invent net",async()=>{
 const {env,db,request}=await setup();dodoFixture(db);
 Object.assign(env,{DASH_DODO_BOOK:"1"});
 db.exec(`INSERT INTO dodo_live_book VALUES('pay_no_gross',${now-5000},NULL,NULL,'none',0);`);
 const result=await (await request())!.json() as Today;
 expect(result.orders).toEqual({value:2,state:"complete"});
 expect(result.providers.dodo).toEqual({orders:1,gross:null});
 expect(result.gross.state).toBe("partial");
 expect(result.dodo?.currencies[0]).toMatchObject({currency:null,gross_minor:null,net_minor:null});
});
it("fails closed for missing Dodo ledger while retaining verified existing provider counts",async()=>{
 const {env,request}=await setup();
 const baseline=await(await request())!.json() as Today;
 expect(baseline.providers).not.toHaveProperty("dodo");
 expect(baseline.orders).toEqual({value:1,state:"complete"});
 Object.assign(env,{DASH_DODO_BOOK:"1"});
 const result=await(await request())!.json() as Today;
 expect(result.providers.dodo).toEqual({orders:null,gross:null});
 expect(result.orders).toEqual({value:1,state:"partial"});
 expect(result.gross.state).toBe("partial");
 expect(result.dodo).toBeNull();
});
