import { describe, it, expect } from "vitest";
import worker from "../src/index";
import SCHEMA from "../schema.sql?raw";
import { sqliteD1 } from "./sqlite-d1";
import { stripePayoutPlan } from "../src/stripe-finance";
import { bankDates, lemonPayouts, walletTotal, type WalletLive } from "../src/dash-wallet";

const at = (day: string) => Date.parse(day + "T12:00:00Z");
// 10.00 EUR at 1.1 USD: 11.00 - 0.715 - 0.50 = 9.785 USD
const sale = (day: string, state: "pagato" | "rimborsato" | "regalato" = "pagato") => ({ ts: at(day), cents: 1000, tax: 0, currency: "EUR", rate: 1.1, state });
const many = (day: string, n: number) => Array.from({ length: n }, () => sale(day));

describe("Lemon Squeezy payouts estimated from the orders", () => {
  it("creates on the 1st and 15th, pays on the 14th and 28th", () => {
    const early = lemonPayouts(many("2026-11-04", 6), at("2026-11-20"))!;
    expect(early.payouts).toEqual([{ day: "2026-11-28", cents: 5337, currency: "EUR" }]);
    expect(early.waiting).toBe(0);
    expect(lemonPayouts(many("2026-11-20", 6), at("2026-12-20"))!.payouts[0].day).toBe("2026-12-14");
  });
  it("rolls an amount under 50 USD over to the next payout, with no date", () => {
    const low = lemonPayouts([sale("2026-12-02"), sale("2026-12-18")], at("2026-12-26"))!;
    expect(low).toEqual({ payouts: [], waiting: 1779, missingUsd: 3043, nextDay: null });
    const rolled = lemonPayouts([...many("2026-11-04", 3), ...many("2026-11-20", 3)], at("2026-12-05"))!;
    expect(rolled.payouts).toEqual([{ day: "2026-12-14", cents: 5337, currency: "EUR" }]);
  });
  it("dates sales over the minimum that are not in a payout yet", () => {
    expect(lemonPayouts(many("2026-12-20", 6), at("2026-12-26"))).toEqual({ payouts: [], waiting: 5337, missingUsd: 0, nextDay: "2027-01-14" });
  });
  it("ignores refunds and gifts, keeps unknown apart from zero", () => {
    expect(lemonPayouts([sale("2026-12-02", "rimborsato"), sale("2026-12-02", "regalato")], at("2026-12-26"))!.waiting).toBe(0);
    expect(lemonPayouts(null, at("2026-12-26"))).toBeNull();
    expect(lemonPayouts([{ ...sale("2026-12-02"), rate: 0 }], at("2026-12-26"))).toBeNull();
  });
});

describe("Bank dates for money still on Stripe", () => {
  it("follows the payout schedule and never lands on a weekend", () => {
    // 2026-12-29 is a Tuesday
    expect(bankDates("2026-12-29", { interval: "daily" }, 1)).toEqual({ payout: "2026-12-29", bank: "2026-12-30" });
    expect(bankDates("2026-12-29", { interval: "weekly", weekly: "friday" }, 1)).toEqual({ payout: "2027-01-01", bank: "2027-01-04" });
    expect(bankDates("2026-12-29", { interval: "monthly", monthly: 31 }, 0)).toEqual({ payout: "2026-12-31", bank: "2026-12-31" });
    expect(bankDates("2027-02-05", { interval: "monthly", monthly: 31 }, 0)!.payout).toBe("2027-02-28");
  });
  it("gives no date for manual or unknown schedules", () => {
    expect(bankDates("2026-12-29", { interval: "manual" }, 1)).toBeNull();
    expect(bankDates("2026-12-29", null, 1)).toBeNull();
    expect(bankDates("2026-12-29", { interval: "daily" }, null)).toEqual({ payout: "2026-12-29", bank: null });
  });
});

const live: WalletLive = {
  readAt: at("2026-12-26"),
  stripe: { available: -40, pending: 4000, unlocks: [], unlocksComplete: true, schedule: null, lagDays: null, otherCurrencies: false,
    payouts: [
      { day: "2026-12-10", cents: 7000, currency: "EUR", status: "paid" },
      { day: "2026-12-24", cents: 500, currency: "EUR", status: "paid" },
      { day: "2026-12-28", cents: 900, currency: "EUR", status: "in_transit" },
    ] },
  lemon: { payouts: [{ day: "2026-12-14", cents: 12000, currency: "EUR" }], waiting: 1700, missingUsd: 3000, nextDay: null },
};
describe("Goal total", () => {
  it("never counts twice what had reached the bank when the owner typed the figure", () => {
    expect(walletTotal(live, { mine: 20000, goal: 90000, day: "2026-12-20" }))
      .toEqual({ mine: 20000, arrived: 500, stripe: 4860, lemon: 1700, total: 27060, missing: 62940, partial: false });
    expect(walletTotal(live, { mine: 20500, goal: 90000, day: "2026-12-24" }).total).toBe(27060);
  });
  it("marks the total partial when a provider is unreadable", () => {
    expect(walletTotal({ ...live, stripe: null }, { mine: 20000, goal: 90000, day: "2026-12-24" }))
      .toMatchObject({ stripe: null, total: 21700, partial: true });
    expect(walletTotal(live, { mine: 99999, goal: 90000, day: "2026-12-24" }).missing).toBe(0);
  });
});

describe("/dashboard/api/wallet", () => {
  const ORIGIN = "https://stats.example", AUTH = { Authorization: "Basic " + btoa("owner:pw") };
  const setup = async () => {
    const db = await sqliteD1(SCHEMA);
    const env = { DB: db.d1, DASH_PASSWORD: "pw", DASH_LINK_TOKEN: "t".repeat(40) };
    const call = (init: RequestInit = {}) => worker.fetch(new Request(ORIGIN + "/dashboard/api/wallet", init), env as never, undefined as never);
    const post = (body: unknown, headers: Record<string, string> = { ...AUTH, "Sec-Fetch-Site": "same-origin" }) =>
      call({ method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
    return { env, call, post };
  };
  it("stays behind the dashboard password", async () => {
    const { call, post } = await setup();
    expect((await call()).status).toBe(401);
    expect((await post({ mine: 1, goal: 2 }, {})).status).toBe(401);
    expect((await post({ mine: 1, goal: 2 }, AUTH)).status).toBe(403);
  });
  it("saves the owner's figures without touching the Mac sync time or its queue", async () => {
    const { env, call, post } = await setup();
    expect(((await (await call({ headers: AUTH })).json()) as any)).toMatchObject({ own: null, total: null });
    expect((await post({ mine: 20000, goal: 90000 })).status).toBe(200);
    const read = (await (await call({ headers: AUTH })).json()) as any;
    expect(read.own).toMatchObject({ mine: 20000, goal: 90000 });
    expect(read.total).toMatchObject({ total: 20000, missing: 70000, partial: true });
    expect(await env.DB.prepare("SELECT MAX(ts) AS ts FROM dash_snapshot").first()).toEqual({ ts: 0 });
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM dash_actions").first()).toEqual({ n: 0 });
  });
  it("rejects figures that are not whole cents in range", async () => {
    const { post } = await setup();
    for (const b of [{ mine: -1, goal: 5 }, { mine: 1.5, goal: 5 }, { mine: 1, goal: 0 }, { mine: "1", goal: 5 }, { mine: 1 }, { mine: 1, goal: 1e12 }])
      expect((await post(b)).status).toBe(400);
  });
});

describe("Stripe payout plan", () => {
  const stamp = (day: string) => at(day) / 1000;
  const payout = (id: string, created: string, arrival: string, extra = {}) =>
    ({ id: "po_" + id, livemode: true, status: "paid", amount: 700, currency: "eur", created: stamp(created), arrival_date: stamp(arrival), ...extra });
  const stripe = (account: Response, rows: unknown[]) => (async (url: string) => url.includes("/account?") ? account
    : Response.json({ data: rows, has_more: false })) as unknown as typeof fetch;
  it("reads the schedule and the days taken by the latest payout, skipping failed ones", async () => {
    const account = Response.json({ settings: { payouts: { schedule: { interval: "weekly", weekly_anchor: "friday" } } } });
    expect(await stripePayoutPlan(stripe(account, [
      payout("b", "2026-12-18", "2026-12-21"), payout("a", "2026-12-11", "2026-12-12"), payout("c", "2026-12-20", "2026-12-24", { status: "failed" }),
    ]), "rk_live_test", at("2026-12-26"))).toEqual({
      schedule: { interval: "weekly", weekly: "friday" }, lagDays: 3,
      payouts: [{ day: "2026-12-12", cents: 700, currency: "EUR", status: "paid" }, { day: "2026-12-21", cents: 700, currency: "EUR", status: "paid" }],
    });
  });
  it("keeps the payouts when the key cannot read the account", async () => {
    const plan = await stripePayoutPlan(stripe(new Response(null, { status: 403 }), [payout("a", "2026-12-11", "2026-12-12")]), "rk_live_test", at("2026-12-26"));
    expect(plan).toMatchObject({ schedule: null, lagDays: 1 });
    expect(plan.payouts).toHaveLength(1);
  });
});
