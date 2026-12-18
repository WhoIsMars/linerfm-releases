import { describe, expect, it, vi } from "vitest";
import { stripeCashFlow, stripeVerifiedSalesNet } from "../src/stripe-finance";
import { stripeCheckoutGross } from "../src/stripe-sales";

const key = "rk_live_test";
const now = Date.parse("2026-12-10T12:00:00Z");
const ts = (day: string) => Date.parse(day) / 1000;
const eur = (cents: number) => ({ cents, currency: "EUR" });
const account = { available: [eur(800)], pending: [eur(1715)] };
const url = (x: RequestInfo | URL) => new URL(String(x));
const page = (data: unknown[], has_more = false) => Response.json({ data, has_more });
const intent = (change = {}) => ({ id: "pi_1", livemode: true, status: "succeeded", latest_charge: {
  paid: true, captured: true, disputed: false, amount_refunded: 0, amount_captured: 1000, currency: "eur",
  balance_transaction: { amount: 1000, net: 960, fee: 40, currency: "eur", exchange_rate: null,
    fee_details: [{ amount: 40, type: "stripe_fee", currency: "eur" }] }, ...change,
}});
const receipt = { intent: "pi_1", total: 1000, currency: "EUR", collectedTax: 160 };

describe("Stripe private finance", () => {
  it("uses Rome dates and distinct settlement and payout timelines with no raw Stripe rows", async () => {
    const fake = vi.fn(async (input: RequestInfo | URL) => url(input).pathname.endsWith("payouts") ? page([
      { id: "po_1", amount: 2200, currency: "eur", arrival_date: ts("2026-12-14T00:00:00Z"), livemode: true, status: "in_transit", destination: "ba_private" },
      { id: "po_2", amount: 7200, currency: "eur", arrival_date: ts("2026-12-15T00:00:00Z"), livemode: true, status: "failed" },
    ]) : page([
      { id: "txn_1", status: "pending", net: 915, currency: "eur", available_on: ts("2026-12-10T23:15:00Z"), description: "private" },
      { id: "txn_2", status: "pending", net: 800, currency: "eur", available_on: ts("2026-12-12T13:00:00Z") },
      { id: "txn_3", status: "available", net: 500, currency: "eur", available_on: ts("2026-12-10T13:00:00Z") },
    ]));
    expect(await stripeCashFlow(fake as typeof fetch, key, now, account)).toEqual({
      settlement: [{ day: "2026-12-11", ...eur(915) }, { day: "2026-12-12", ...eur(800) }],
      settlementComplete: true, payouts: [{ day: "2026-12-14", ...eur(2200), status: "in_transit" }],
    });
  });
  it("never treats a denied source or non-reconciling settlement as zero", async () => {
    const fake = (input: RequestInfo | URL) => Promise.resolve(url(input).pathname.endsWith("payouts")
      ? new Response("", { status: 403 })
      : page([{ id: "txn_1", status: "pending", net: 915, currency: "eur", available_on: ts("2026-12-10T23:15:00Z") }]));
    expect(await stripeCashFlow(fake as typeof fetch, key, now, account)).toEqual({
      settlement: [{ day: "2026-12-11", ...eur(915) }], settlementComplete: false, payouts: null,
    });
  });
  it("fails closed for missing Stripe key without attempting a call", async () => {
    const fake = vi.fn();
    expect(await stripeCashFlow(fake, undefined, now, account)).toEqual({ settlement: null, settlementComplete: false, payouts: null });
    expect(fake).not.toHaveBeenCalled();
  });
  it("computes sales net from exact reconciled fees and observed sales tax only", async () => {
    const fake = vi.fn(async (_input: RequestInfo | URL) => page([intent()]));
    expect(await stripeVerifiedSalesNet(fake, key, [receipt])).toEqual({ afterFees: [eur(960)], afterFeesAndCollectedTax: [eur(800)] });
    expect(await stripeVerifiedSalesNet(fake, key, [{ ...receipt, collectedTax: null }])).toEqual({ afterFees: [eur(960)], afterFeesAndCollectedTax: null });
    expect(url(fake.mock.calls[0]?.[0] as unknown as string).searchParams.get("expand[]")).toBe("data.latest_charge.balance_transaction");
  });
  it("does not deduct Stripe withheld tax twice", async () => {
    const fake = vi.fn(async () => page([intent({balance_transaction: {
      amount: 1000, net: 800, fee: 200, currency: "eur", exchange_rate: null,
      fee_details: [{ amount: 40, type: "stripe_fee", currency: "eur" },
        { amount: 160, type: "withheld_tax", currency: "eur" }],
    }})]));
    expect(await stripeVerifiedSalesNet(fake, key, [receipt])).toEqual({ afterFees: [eur(960)], afterFeesAndCollectedTax: [eur(800)] });
    expect(await stripeVerifiedSalesNet(fake, key, [{...receipt, collectedTax: 180}])).toEqual({ afterFees: [eur(960)], afterFeesAndCollectedTax: [eur(780)] });
    expect(await stripeVerifiedSalesNet(fake, key, [{...receipt, collectedTax: 100}])).toEqual({ afterFees: [eur(960)], afterFeesAndCollectedTax: null });
  });
  it("matches Stripe's own net on a real sale (pi_3UmZgJ…, 14/12: €10.00, fees €0.55, withheld VAT €1.67, net €7.78)", async () => {
    const fake = vi.fn(async () => page([intent({balance_transaction: {
      amount: 1000, net: 778, fee: 222, currency: "eur", exchange_rate: null,
      fee_details: [{ amount: 40, type: "stripe_fee", currency: "eur" }, { amount: 15, type: "stripe_fee", currency: "eur" },
        { amount: 167, type: "withheld_tax", currency: "eur" }],
    }})]));
    expect(await stripeVerifiedSalesNet(fake, key, [{...receipt, collectedTax: 167}])).toEqual({ afterFees: [eur(945)], afterFeesAndCollectedTax: [eur(778)] });
  });
  it.each([{ amount_refunded: 1 }, { disputed: true }, { currency: "usd" }])("withholds unverified net (%o)", async (change) => {
    const fake = vi.fn(async () => page([intent(change)]));
    expect(await stripeVerifiedSalesNet(fake, key, [receipt])).toBeNull();
  });
  it("keeps gross available and does not infer a tax-free sale if automatic tax was off", async () => {
    const fake = vi.fn(async () => page([{ id: "cs_live_1", payment_intent: "pi_1", amount_total: 1000,
      currency: "eur", livemode: true, mode: "payment", status: "complete", payment_status: "paid",
      automatic_tax: { enabled: false }, total_details: { amount_tax: 0 } }]));
    const collect = vi.fn();
    expect(await stripeCheckoutGross(fake, key, [{ sale_ref: "pi_1" }], undefined, collect)).toEqual([eur(1000)]);
    expect(collect).toHaveBeenCalledWith([{ ...receipt, collectedTax: null }]);
  });
});
