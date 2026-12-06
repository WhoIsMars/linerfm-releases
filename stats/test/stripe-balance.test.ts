import { describe, it, expect, vi } from "vitest";
import { stripeAccountBalance } from "../src/stripe-sales";

describe("Stripe account balances", () => {
  it("uses restricted live access, does not follow redirects, and preserves negative balances", async () => {
    const fake = vi.fn(async () => Response.json({
      livemode: true, available: [{ amount: -15, currency: "eur", source_types: { card: -15 } }],
      pending: [{ amount: 1669, currency: "eur" }],
    }));
    expect(await stripeAccountBalance(fake as unknown as typeof fetch, "rk_live_test")).toEqual({
      available: [{ cents: -15, currency: "EUR" }], pending: [{ cents: 1669, currency: "EUR" }],
    });
    expect(fake).toHaveBeenCalledWith("https://api.stripe.com/v1/balance", expect.objectContaining({ redirect: "manual" }));
  });
  it("does not mistake denied or test data for zero", async () => {
    const denied = async () => new Response(null, { status: 403 });
    const test = async () => Response.json({ livemode: false, available: [], pending: [] });
    expect(await stripeAccountBalance(denied as typeof fetch, "rk_live_test")).toBeNull();
    expect(await stripeAccountBalance(test as typeof fetch, "rk_live_test")).toBeNull();
  });
});
