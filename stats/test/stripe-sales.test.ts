import { describe, expect, it } from "vitest";
import { dashData, type Raw } from "../src/dash-data";
import { STRIPE_SALES_SQL, stripeSaleTimes } from "../src/stripe-sales";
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
      stripeGross: null, combinedGross: null, netPayout: null };
    expect(d.sales.money).toEqual(money);
    expect(d.overview.sales.money).toEqual(money);
    expect(dashData({ ...base, orders: null, stripeSales: [] }, now).sales.money.lemonGross).toBeNull();
    expect(dashData({ ...base, orders: [], stripeSales: [] }, now).sales.money.lemonGross).toEqual([]);
    expect(dashData({ ...base, orders: [{ ...order, cents: 0 }] }, now).sales.money.lemonGross)
      .toEqual([{ cents: 0, currency: "EUR" }]);
  });
});
