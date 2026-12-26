import { grossByCurrency, type GrossAmount, type StripeBalance } from "./stripe-sales";

type Row = Record<string, unknown>;
export type DatedAmount = GrossAmount & { day: string };
export type Payout = DatedAmount & { status: "pending" | "in_transit" | "paid" };
export type StripeCashFlow = {
  settlement: DatedAmount[] | null;
  settlementComplete: boolean;
  payouts: Payout[] | null;
};

const DAY = 86_400_000;
const onRomeDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" });
function day(value: unknown): string | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 253402300799
    ? onRomeDay.format(value * 1000) : null;
}
function currency(value: unknown): string | null {
  if (typeof value !== "string" || !/^[a-z]{3}$/.test(value)) return null;
  const code = value.toUpperCase();
  return new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits === 2 ? code : null;
}
function object(value: unknown): Row | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Row : null;
}
function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}
function getReader(fetchImpl: typeof fetch, readKey?: string) {
  const key = readKey?.trim();
  return async (path: string, query: URLSearchParams) => {
    if (!key || !/^rk_live_[A-Za-z0-9_]+$/.test(key)) return null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2800);
    try {
      const result = await fetchImpl("https://api.stripe.com/v1/" + path + "?" + query, {
        headers: { Authorization: "Bearer " + key, "Stripe-Version": "2025-03-31.basil" },
        redirect: "manual", signal: controller.signal,
      });
      return result.ok ? object(await result.json()) : null;
    } catch { return null; }
    finally { clearTimeout(timeout); }
  };
}
async function pages(read: ReturnType<typeof getReader>, path: string, query: URLSearchParams, prefix: string) {
  const rows: Row[] = [];
  const seen = new Set<string>();
  for (let page = 0; page < 4; page++) {
    const response = await read(path, query);
    if (!Array.isArray(response?.data) || typeof response?.has_more !== "boolean") return null;
    for (const entry of response.data) {
      const row = object(entry);
      if (!row || typeof row.id !== "string" || !row.id.startsWith(prefix) || seen.has(row.id)) return null;
      seen.add(row.id);
      rows.push(row);
    }
    if (!response.has_more) return { rows, complete: true };
    const cursor = rows.at(-1)?.id;
    if (typeof cursor !== "string" || query.get("starting_after") === cursor) return null;
    query.set("starting_after", cursor);
  }
  return { rows, complete: false };
}

async function settlements(read: ReturnType<typeof getReader>, now: number, balance: StripeBalance | null) {
  const unavailable = { settlement: null, settlementComplete: false };
  if (!balance) return unavailable;
  // Stripe does not support filtering balance transactions by state or available_on.
  // Read a bounded recent window, and only call it complete if it reconciles to the independent balance.
  const data = await pages(read, "balance_transactions", new URLSearchParams({
    limit: "100", "created[gte]": String(Math.floor((now - 90 * DAY) / 1000)),
  }), "txn_");
  if (!data) return unavailable;
  const entries = new Map<string, DatedAmount>();
  const totals = new Map<string, number>();
  for (const row of data.rows) {
    if (row.status !== "pending") continue;
    const date = day(row.available_on), code = currency(row.currency), cents = row.net;
    if (!date || !code || !integer(cents)) return unavailable;
    const key = date + ":" + code;
    const daily = (entries.get(key)?.cents ?? 0) + cents;
    const total = (totals.get(code) ?? 0) + cents;
    if (!Number.isSafeInteger(daily) || !Number.isSafeInteger(total)) return unavailable;
    entries.set(key, { day: date, currency: code, cents: daily });
    totals.set(code, total);
  }
  const settlementComplete = data.complete &&
    balance.pending.every((x) => (totals.get(x.currency) ?? 0) === x.cents) &&
    [...totals].every(([code, cents]) => (balance.pending.find((x) => x.currency === code)?.cents ?? 0) === cents);
  return { settlement: [...entries.values()].filter((x) => x.cents !== 0)
    .sort((a, b) => a.day.localeCompare(b.day) || a.currency.localeCompare(b.currency)), settlementComplete };
}
async function payouts(read: ReturnType<typeof getReader>, now: number): Promise<Payout[] | null> {
  const data = await pages(read, "payouts", new URLSearchParams({
    limit: "100", "arrival_date[gte]": String(Math.floor((now - 7 * DAY) / 1000)),
  }), "po_");
  if (!data?.complete) return null;
  const firstDay = day(Math.floor((now - DAY) / 1000))!;
  const entries: Payout[] = [];
  for (const row of data.rows) {
    if (row.livemode !== true) return null;
    const status = row.status;
    if (status !== "pending" && status !== "in_transit" && status !== "paid") continue;
    const date = day(row.arrival_date), code = currency(row.currency), cents = row.amount;
    if (!date || !code || !integer(cents) || cents <= 0) return null;
    if (status === "paid" && date < firstDay) continue;
    entries.push({ day: date, currency: code, cents, status });
  }
  return entries.sort((a, b) => a.day.localeCompare(b.day) || a.currency.localeCompare(b.currency));
}
export async function stripeCashFlow(fetchImpl: typeof fetch, readKey: string | undefined, now: number, balance: StripeBalance | null): Promise<StripeCashFlow> {
  const read = getReader(fetchImpl, readKey);
  const [schedule, bank] = await Promise.all([settlements(read, now, balance), payouts(read, now)]);
  return { ...schedule, payouts: bank };
}

export function stripeSettlement(fetchImpl: typeof fetch, readKey: string | undefined, now: number, balance: StripeBalance | null) {
  return settlements(getReader(fetchImpl, readKey), now, balance);
}

export type PayoutSchedule = { interval: "manual" | "daily" | "weekly" | "monthly"; weekly?: string; monthly?: number };
/** Payouts of the last 90 days, how Stripe schedules them, and the days the last one took to reach the bank. */
export async function stripePayoutPlan(fetchImpl: typeof fetch, readKey: string | undefined, now: number):
  Promise<{ payouts: Payout[] | null; schedule: PayoutSchedule | null; lagDays: number | null }> {
  const read = getReader(fetchImpl, readKey);
  const [data, account] = await Promise.all([
    pages(read, "payouts", new URLSearchParams({ limit: "100", "arrival_date[gte]": String(Math.floor((now - 90 * DAY) / 1000)) }), "po_"),
    // Without permission for the account the schedule stays unknown and no bank date is guessed.
    read("account", new URLSearchParams()),
  ]);
  const raw = object(object(object(account?.settings)?.payouts)?.schedule), interval = raw?.interval;
  const schedule: PayoutSchedule | null = interval !== "manual" && interval !== "daily" && interval !== "weekly" && interval !== "monthly" ? null : {
    interval, ...(typeof raw?.weekly_anchor === "string" ? { weekly: raw.weekly_anchor } : {}),
    ...(integer(raw?.monthly_anchor) && raw.monthly_anchor >= 1 && raw.monthly_anchor <= 31 ? { monthly: raw.monthly_anchor } : {}),
  };
  if (!data?.complete) return { payouts: null, schedule, lagDays: null };
  const payouts: Payout[] = [];
  let lagDays: number | null = null, latest = 0;
  for (const row of data.rows) {
    if (row.livemode !== true) return { payouts: null, schedule, lagDays: null };
    const { status, created } = row;
    if (status !== "pending" && status !== "in_transit" && status !== "paid") continue;
    const arrival = day(row.arrival_date), code = currency(row.currency), cents = row.amount;
    if (!arrival || !code || !integer(cents) || cents <= 0) return { payouts: null, schedule, lagDays: null };
    payouts.push({ day: arrival, currency: code, cents, status });
    const start = day(created);
    if (start && integer(created) && created > latest) {
      latest = created;
      lagDays = Math.max(0, Math.round((Date.parse(arrival) - Date.parse(start)) / DAY));
    }
  }
  return { payouts: payouts.sort((a, b) => a.day.localeCompare(b.day)), schedule, lagDays };
}

export type StripeNet = {
  afterFees: GrossAmount[];
  afterFeesAndCollectedTax: GrossAmount[] | null;
};
export type StripeSaleReceipt = { intent: string; total: number; currency: string; collectedTax: number | null };
/** A conservative same-currency reconciliation: blocked by refunds, disputes, FX, or ambiguous balance fees. */
export async function stripeVerifiedSalesNet(fetchImpl: typeof fetch, readKey: string | undefined, receipts: StripeSaleReceipt[]): Promise<StripeNet | null> {
  const keyed = new Map(receipts.map((x) => [x.intent, x]));
  if (keyed.size !== receipts.length) return null;
  if (!keyed.size) return { afterFees: [], afterFeesAndCollectedTax: [] };
  if (receipts.some(({ intent, total }) => !/^pi_[a-zA-Z0-9_]+$/.test(intent) || !integer(total) || total <= 0)) return null;
  const read = getReader(fetchImpl, readKey);
  const query = new URLSearchParams({ limit: "100", "expand[]": "data.latest_charge.balance_transaction" });
  const found = new Map<string, Row>();
  // Stop as soon as every ledger receipt is matched; never use an incomplete page scan as a lifetime total.
  for (let page = 0; page < 6; page++) {
    const response = await read("payment_intents", query);
    if (!Array.isArray(response?.data) || typeof response?.has_more !== "boolean") return null;
    for (const entry of response.data) {
      const row = object(entry), id = row?.id;
      if (row && typeof id === "string" && keyed.has(id)) {
        if (found.has(id)) return null;
        found.set(id, row);
      }
    }
    if (found.size === keyed.size) break;
    const cursor = object(response.data.at(-1))?.id;
    if (!response.has_more || typeof cursor !== "string" || !/^pi_[a-zA-Z0-9_]+$/.test(cursor) || query.get("starting_after") === cursor) return null;
    query.set("starting_after", cursor);
  }
  if (found.size !== keyed.size) return null;
  const checked = receipts.map(({ intent, total, currency: code, collectedTax }) => {
    const pi = found.get(intent);
    const charge = object(pi?.latest_charge), txn = object(charge?.balance_transaction);
    if (!pi || pi.id !== intent || pi.livemode !== true || pi.status !== "succeeded" ||
        !charge || charge.paid !== true || charge.captured !== true || charge.disputed !== false ||
        charge.amount_refunded !== 0 || charge.amount_captured !== total || currency(charge.currency) !== code ||
        !txn || txn.amount !== total || currency(txn.currency) !== code || txn.exchange_rate != null ||
        !integer(txn.fee) || txn.fee < 0 || !integer(txn.net) || txn.net !== total - txn.fee || txn.net < 0 ||
        !Array.isArray(txn.fee_details) || txn.fee_details.some((x: unknown) => {
          const fee = object(x);
          return !fee || (fee.type !== "stripe_fee" && fee.type !== "payment_method_passthrough_fee" && fee.type !== "withheld_tax") ||
            !integer(fee.amount) || fee.amount < 0 || currency(fee.currency) !== code;
        }) || txn.fee_details.reduce((sum: number, x: Row) => sum + (x.amount as number), 0) !== txn.fee) return null;
    // Managed or tax-withheld checkouts already deduct withheld_tax from txn.net.
    const withheld = txn.fee_details.reduce((sum: number, x: Row) =>
      sum + (x.type === "withheld_tax" ? x.amount as number : 0), 0);
    const afterFees = txn.net + withheld;
    const afterTax = collectedTax != null && collectedTax >= withheld && collectedTax <= afterFees
      ? afterFees - collectedTax : null;
    return {
      fees: { currency: code, cents: afterFees },
      tax: afterTax === null ? null : { currency: code, cents: afterTax },
    };
  });
  if (checked.some((x) => x === null)) return null;
  const values = checked.flatMap((x) => x ? [x] : []);
  const afterFees = grossByCurrency(values.map((x) => x.fees));
  return afterFees === null ? null : {
    afterFees,
    afterFeesAndCollectedTax: values.every((x) => x.tax !== null) ? grossByCurrency(values.flatMap((x) => x.tax ? [x.tax] : [])) : null,
  };
}
