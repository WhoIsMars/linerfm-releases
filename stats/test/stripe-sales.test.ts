import { describe, expect, it } from "vitest";
import { dashData, type Raw } from "../src/dash-data";
import { STRIPE_SALES_SQL, stripeSaleTimes, stripeCheckoutGross } from "../src/stripe-sales";
import { sqliteD1 } from "./sqlite-d1";

const now = Date.parse("2026-12-05T10:00:00Z");
const base: Raw = { hits: [], access: [], devices: [], social: [], ledger: [], gh: null,
  orders: [{ ts: now - 1000, state: "pagato", cents: 1000, number: 1, currency: "EUR", discount: 0, email: "" }] };

describe("Stripe sales on the dashboard", () => {
  it("counts unique paid live checkouts and excludes test, imported and invalidated orders", async () => {
    const db = await sqliteD1("CREATE TABLE licenses (source, order_id, payment_ref, created_at INTEGER, status)");
    db.exec(`INSERT INTO licenses VALUES
      ('stripe','cs_live_a','pi_a',1796460000,'active'),
      ('stripe','cs_live_b','pi_a',1796460001,'inactive'),
      ('stripe','cs_live_c','','1796460002','inactive'),
      ('stripe','cs_live_ref','pi_r',1796460003,'disabled'),
      ('stripe','cs_test_a','pi_t',1796460004,'active'),
      ('ls','cs_live_import','pi_i',1796460005,'active')`);
    expect(stripeSaleTimes(db.all(STRIPE_SALES_SQL) as {created_at: number}[])).toEqual([1796460000000, 1796460002000]);
  });
  it("adds Stripe to the timeline, funnel and events without inventing revenue", () => {
    const d = dashData({ ...base, stripeSales: [now - 500] }, now);
    expect(d.sales).toMatchObject({ paid: 2, week: 2, byProvider: { stripe: 1, lemon: 1 }, cents: 1000 });
    expect(d.overview.funnel.at(-1)).toBe(2);
    expect(d.events.list[0]).toMatchObject({ type: "order", provider: "Stripe" });
    expect(d.socialDetail.funnel.today.sales).toBe(2);
  });
  it("keeps an unavailable source distinct from zero and preserves the other subtotal", () => {
    const d = dashData({ ...base, stripeSales: null }, now);
    expect(d.sales).toMatchObject({ paid: null, week: null, readable: false, byProvider: { stripe: null, lemon: 1 } });
    expect(d.socialDetail.funnel.today.sales).toBeNull();
    expect(dashData({ ...base, stripeSales: [] }, now).sales.byProvider.stripe).toBe(0);
  });
  it("reports verified Lemon gross by currency and never converts paid Stripe counts to money", () => {
    const order = base.orders![0];
    const d = dashData({ ...base, stripeSales: [now - 500], orders: [
      order, { ...order, number: 2, cents: 850, currency: "USD" },
      { ...order, number: 3, cents: 990, state: "rimborsato" },
      { ...order, number: 4, cents: 0, state: "regalato" },
    ] }, now);
    const money = { lemonGross: [{ cents: 1000, currency: "EUR" }, { cents: 850, currency: "USD" }],
      stripeGross: null, combinedGross: null, netPayout: null, lemonNet: null };
    expect(d.sales.money).toEqual(money);
    expect(d.overview.sales.money).toEqual(money);
    expect(dashData({ ...base, orders: null, stripeSales: [] }, now).sales.money.lemonGross).toBeNull();
    expect(dashData({ ...base, orders: [], stripeSales: [] }, now).sales.money.lemonGross).toEqual([]);
    expect(dashData({ ...base, orders: [{ ...order, cents: 0 }] }, now).sales.money.lemonGross)
      .toEqual([{ cents: 0, currency: "EUR" }]);
  });
});

const restrictedKey = "rk_live_fixture";
const ledger = [{ sale_ref: "pi_paid" }, { sale_ref: "cs_live_other" }];
const receipt = {
  id: "cs_live_paid", payment_intent: "pi_paid", livemode: true, mode: "payment",
  status: "complete", payment_status: "paid", amount_total: 1399, currency: "eur",
};
const page = (data: unknown[], has_more = false) => Response.json({ data, has_more });
describe("Stripe gross reconciliation", () => {
  it("uses only matched live paid receipts, and pages without double counting", async () => {
    const unrelated = { ...receipt, id: "cs_live_unrelated", payment_intent: "pi_other", amount_total: 9999 };
    const f: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      expect(url.origin + url.pathname).toBe("https://api.stripe.com/v1/checkout/sessions");
      expect(url.searchParams.get("status")).toBe("complete");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer " + restrictedKey);
      if (!url.searchParams.has("starting_after")) return page([unrelated, receipt], true);
      expect(url.searchParams.get("starting_after")).toBe("cs_live_paid");
      return page([receipt, { ...receipt, id: "cs_live_other", payment_intent: "pi_other", amount_total: 799, currency: "usd" }]);
    };
    expect(await stripeCheckoutGross(f, restrictedKey, ledger)).toEqual([
      { currency: "EUR", cents: 1399 }, { currency: "USD", cents: 799 },
    ]);
  });
  it("suppresses incomplete or invalid financial data while preserving paid count", async () => {
    const f = async () => page([receipt, { ...receipt, id: "cs_live_other", payment_status: "unpaid" }]);
    expect(await stripeCheckoutGross(f, restrictedKey, ledger)).toBeNull();
    expect(await stripeCheckoutGross(async () => new Response(null, { status: 403 }), restrictedKey, ledger)).toBeNull();
    expect(await stripeCheckoutGross(async () => page([{ ...receipt, amount_total: -1 }]), restrictedKey, [ledger[0]])).toBeNull();
    expect(await stripeCheckoutGross(async () => page([{ ...receipt, livemode: false }]), restrictedKey, [ledger[0]])).toBeNull();
    const counts = dashData({ ...base, stripeSales: [now - 500], stripeGross: null }, now).overview.sales;
    expect(counts.paid).toBe(2);
    expect(counts.money.combinedGross).toBeNull();
  });
  it("never tries a broad key and adds verified totals by currency without conversion", async () => {
    let calls = 0;
    const f = async () => { calls++; return page([]); };
    expect(await stripeCheckoutGross(f, "sk_live_fixture", ledger)).toBeNull();
    expect(await stripeCheckoutGross(f, undefined, ledger)).toBeNull();
    expect(await stripeCheckoutGross(f, undefined, [])).toEqual([]);
    expect(calls).toBe(0);
    const stripeGross = [{ currency: "EUR", cents: 1399 }, { currency: "USD", cents: 799 }];
    const record = { ...base, stripeSales: [now - 500, now - 100], stripeGross };
    const d = dashData(record, now);
    expect(d.overview.sales.money).toEqual({
      lemonGross: [{ currency: "EUR", cents: 1000 }], stripeGross,
      combinedGross: [{ currency: "EUR", cents: 2399 }, { currency: "USD", cents: 799 }], netPayout: null, lemonNet: null,
    });
    expect(dashData({ ...record, orders: null }, now).overview.sales.money.combinedGross).toBeNull();
  });
});
