import type { StripeSaleReceipt } from "./stripe-finance";
// Paid live Stripe checkouts from the licensing ledger, with no customer data.
export const STRIPE_SALES_SQL = `
SELECT MIN(created_at) AS created_at,
       COALESCE(NULLIF(payment_ref, ''), order_id) AS sale_ref
FROM licenses
WHERE source = 'stripe' AND order_id GLOB 'cs_live_*'
GROUP BY COALESCE(NULLIF(payment_ref, ''), order_id)
HAVING MAX(CASE WHEN status IN ('active', 'inactive') THEN 1 ELSE 0 END) = 1
ORDER BY created_at`;

export function stripeSaleTimes(rows: { created_at: number }[]): number[] {
  return rows.map(({ created_at }) => {
    if (!Number.isSafeInteger(created_at) || created_at <= 0) throw new Error("Invalid Stripe order timestamp");
    return created_at * 1000;
  });
}

export type GrossAmount = { cents: number; currency: string };
export function grossByCurrency(entries: readonly GrossAmount[]): GrossAmount[] | null {
  const sums = new Map<string, number>();
  for (const { currency, cents } of entries) {
    if (!/^[A-Z]{3}$/.test(currency) || !Number.isSafeInteger(cents) || cents < 0) return null;
    const total = (sums.get(currency) ?? 0) + cents;
    if (!Number.isSafeInteger(total)) return null;
    sums.set(currency, total);
  }
  return [...sums].sort(([a], [b]) => a.localeCompare(b)).map(([currency, cents]) => ({ currency, cents }));
}

interface Checkout {
  id?: string;
  payment_intent?: string | null;
  amount_total?: number | null;
  currency?: string | null;
  livemode?: boolean;
  status?: string;
  payment_status?: string;
  mode?: string;
  automatic_tax?: { enabled?: boolean; status?: string };
  total_details?: { amount_tax?: number };
}

/** Reconcile each valid licensing-ledger sale against its live Checkout receipt.
 * IDs and raw Stripe payloads never enter the dashboard data or persistent cache.
 * Never publish a partial total, and never require or use a full-access API key.
 */
export async function stripeCheckoutGross(fetchImpl: typeof fetch, readKey: string | undefined,
  ledger: ReadonlyArray<{ sale_ref: string }> | null, diagnose: (reason: string) => void = () => {},
  matched?: (receipts: StripeSaleReceipt[]) => void): Promise<GrossAmount[] | null> {
  const miss = (reason: string) => { diagnose(reason); return null; };
  if (ledger === null) return miss("ledger-unavailable");
  if (!ledger.length) { matched?.([]); return []; }
  readKey = readKey?.trim();
  if (!readKey) return miss("not-configured");
  if (!/^rk_live_[A-Za-z0-9_]+$/.test(readKey)) return miss("invalid-key-format");
  const pending = new Set(ledger.map(({sale_ref}) => sale_ref));
  if (pending.size !== ledger.length || [...pending].some((id) => !/^(?:pi_|cs_live_)[a-zA-Z0-9_]+$/.test(id))) return miss("invalid-ledger-ref");

  const amounts: GrossAmount[] = [], receipts: StripeSaleReceipt[] = [];
  const query = new URLSearchParams({ status: "complete", limit: "100" });
  try {
    // Stay below the Worker subrequest budget even on a large Stripe account.
    for (let page = 0; page < 24; page++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      let body: { data?: Checkout[]; has_more?: boolean };
      try {
        const result = await fetchImpl("https://api.stripe.com/v1/checkout/sessions?" + query, {
          headers: { Authorization: "Bearer " + readKey, "Stripe-Version": "2025-03-31.basil" },
          // This Worker's compatibility date predates redirect: "error".
          // Manual mode never forwards the key; redirects fail the status check.
          redirect: "manual", signal: controller.signal,
        });
        if (!result.ok) return miss("stripe-http-" + result.status);
        try { body = await result.json() as typeof body; }
        catch { return miss("stripe-invalid-json"); }
      } catch {
        return miss(controller.signal.aborted ? "stripe-timeout" : "stripe-fetch-failed");
      } finally {
        clearTimeout(timer);
      }
      if (!Array.isArray(body.data) || typeof body.has_more !== "boolean") return miss("invalid-response");
      for (const checkout of body.data) {
        if (!checkout || checkout.livemode !== true || checkout.status !== "complete" ||
          checkout.payment_status !== "paid" || checkout.mode !== "payment" || !checkout.id?.startsWith("cs_live_")) continue;
        const ref = checkout.payment_intent && pending.has(checkout.payment_intent) ? checkout.payment_intent : checkout.id;
        if (!pending.has(ref)) continue;
        const cents = checkout.amount_total;
        const currency = checkout.currency?.toUpperCase();
        // Dashboard and Lemon totals are expressed in hundredths. Do not mix in
        // currencies whose Stripe minor unit is different (e.g. JPY or KWD).
        if (typeof cents !== "number" || !Number.isSafeInteger(cents) || cents <= 0 ||
          !currency || !/^[A-Z]{3}$/.test(currency) ||
          new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits !== 2) return miss("unsupported-amount");
        pending.delete(ref);
        amounts.push({ cents, currency });
        if (matched && typeof checkout.payment_intent === "string") {
          const tax = checkout.total_details?.amount_tax;
          // Zero in Checkout without completed Stripe Tax is not evidence that no IVA is owed.
          const observedTax = typeof tax === "number" && Number.isSafeInteger(tax) && tax >= 0 && tax <= cents &&
            (tax > 0 || (checkout.automatic_tax?.enabled === true && checkout.automatic_tax.status === "complete")) ? tax : null;
          receipts.push({ intent: checkout.payment_intent, total: cents, currency, collectedTax: observedTax });
        }
      }
      if (!pending.size) {
        const gross = grossByCurrency(amounts);
        if (gross && receipts.length === amounts.length) matched?.(receipts);
        return gross;
      }
      const cursor = body.data.at(-1)?.id;
      if (!body.has_more || !cursor?.startsWith("cs_live_") || query.get("starting_after") === cursor) return miss("unmatched-checkouts-" + pending.size);
      query.set("starting_after", cursor);
    }
  } catch {
    return miss("request-failed");
  }
  return miss("page-limit");
}

export interface StripeBalance {
  available: GrossAmount[];
  pending: GrossAmount[];
}

// Separate from paid orders: excludes customer details; negative balances are valid.
export async function stripeAccountBalance(fetchImpl: typeof fetch, readKey?: string): Promise<StripeBalance | null> {
  const key = readKey?.trim();
  if (!key || !/^rk_live_[A-Za-z0-9_]+$/.test(key)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetchImpl("https://api.stripe.com/v1/balance", {
      headers: { Authorization: "Bearer " + key, "Stripe-Version": "2025-03-31.basil" },
      redirect: "manual", signal: controller.signal,
    });
    if (!res.ok) return null;
    const value = await res.json() as { livemode?: boolean; available?: unknown; pending?: unknown };
    if (value.livemode !== true) return null;
    const parse = (rows: unknown): GrossAmount[] | null => {
      if (!Array.isArray(rows)) return null;
      const out: GrossAmount[] = [], currencies = new Set<string>();
      for (const row of rows) {
        const cents = row?.amount, currency = typeof row?.currency === "string" ? row.currency.toUpperCase() : "";
        if (!Number.isSafeInteger(cents) || !/^[A-Z]{3}$/.test(currency) || currencies.has(currency) ||
          new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits !== 2) return null;
        currencies.add(currency);
        out.push({ cents, currency });
      }
      return out;
    };
    const available = parse(value.available), pending = parse(value.pending);
    return available && pending ? { available, pending } : null;
  } catch { return null; }
  finally { clearTimeout(timer); }
}
