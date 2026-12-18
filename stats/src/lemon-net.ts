import { grossByCurrency, type GrossAmount } from "./stripe-sales";

// shortcut: the Lemon orders API has no fee field, so this applies the published card fee
// (docs.lemonsqueezy.com/help/getting-started/fees: 5% + $0.50 of the total, +1.5% outside the US).
// US orders cost 1.5% less, PayPal orders 1.5% more; the API does not say which. Ends with Lemon on 31/03/2027.
export type LemonSale = { cents: number; tax: number; currency: string; rate: number };

export function lemonEstimatedNet(orders: LemonSale[]): GrossAmount[] | null {
  const net: GrossAmount[] = [];
  for (const o of orders) {
    if (!(o.rate > 0) || !Number.isSafeInteger(o.cents) || !Number.isSafeInteger(o.tax)) return null;
    const fee = Math.round(o.cents * 0.065) + Math.round(50 / o.rate);
    net.push({ currency: o.currency, cents: o.cents - o.tax - fee });
  }
  return grossByCurrency(net);
}
