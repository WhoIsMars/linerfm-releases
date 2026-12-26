// Saldi e obiettivo dell'owner nell'Overview (/dashboard/api/wallet): quanto c'è su Stripe e Lemon Squeezy, quando si
// sblocca, quando arriva in banca. Non passa da numbers(): legge solo due righe di D1 per chiave a ogni apertura.
import { cachedJson, readOrders, type Order } from "./admin";
import { stripePayoutPlan, stripeSettlement, type DatedAmount, type Payout, type PayoutSchedule } from "./stripe-finance";
import { stripeAccountBalance, type GrossAmount } from "./stripe-sales";

export type WalletLive = {
  readAt: number;
  stripe: null | {
    available: number; pending: number; otherCurrencies: boolean;
    unlocks: { day: string; cents: number; payout: string | null; bank: string | null }[]; unlocksComplete: boolean;
    payouts: Payout[] | null; schedule: PayoutSchedule | null; lagDays: number | null;
  };
  lemon: LemonPayouts | null;
};
type LemonPayouts = { payouts: DatedAmount[]; waiting: number; missingUsd: number; nextDay: string | null };
type Own = { mine: number; goal: number; day: string };
type Env = { DB: D1Database; DASH_STRIPE_READ_KEY?: string; LS_API_KEY?: string; LS_STORE_ID?: string };

const DAY = 86_400_000;
const romeDay = (ms: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(ms);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const utc = (day: string) => Date.parse(day + "T00:00:00Z");
const euro = (rows: GrossAmount[]) => rows.reduce((n, x) => n + (x.currency === "EUR" ? x.cents : 0), 0);

/** Lemon Squeezy has no payout or balance API: rebuilt from the orders with the published rules
 * (docs.lemonsqueezy.com/help/getting-started/getting-paid): created on the 1st and 15th, paid on the 14th and 28th,
 * under 50 USD it rolls over. Checked against one real payout: 2% above it.
 * shortcut: fees as in lemon-net.ts, a refund after its payout is not deducted; ends with Lemon on 31/03/2027. */
export function lemonPayouts(orders: Pick<Order, "ts" | "cents" | "tax" | "currency" | "rate" | "state">[] | null, now: number): LemonPayouts | null {
  if (!orders) return null;
  const paid = orders.filter((o) => o.state === "pagato").sort((a, b) => a.ts - b.ts);
  if (paid.some((o) => !((o.rate ?? 0) > 0) || !Number.isFinite(o.ts))) return null;
  if (!paid.length) return { payouts: [], waiting: 0, missingUsd: 0, nextDay: null };
  const rate = paid.filter((o) => o.currency === "EUR").at(-1)?.rate;
  if (!rate) return null;
  const usd = (o: (typeof paid)[number]) => (o.cents - (o.tax ?? 0)) * o.rate! - o.cents * o.rate! * 0.065 - 50;
  const eur = (cents: number) => Math.round(cents / rate);
  const first = new Date(paid[0].ts), payouts: DatedAmount[] = [];
  let carry = 0, i = 0, created = 0;
  for (let k = 0; ; k++) {
    // k pari = il 1°, k dispari = il 15; il pagamento arriva 13 giorni dopo
    created = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + (k >> 1), k % 2 ? 15 : 1);
    if (created > now) break;
    for (; i < paid.length && paid[i].ts < created; i++) carry += usd(paid[i]);
    if (carry >= 5000) { payouts.push({ day: iso(created + 13 * DAY), cents: eur(carry), currency: "EUR" }); carry = 0; }
  }
  for (; i < paid.length; i++) carry += usd(paid[i]);
  const enough = carry >= 5000;
  return { payouts, waiting: eur(carry), missingUsd: enough || carry === 0 ? 0 : Math.ceil(5000 - carry), nextDay: enough ? iso(created + 13 * DAY) : null };
}

const WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
/** Estimated payout and bank day for funds that unlock on `day`; null when Stripe sends nothing by itself. */
export function bankDates(day: string, schedule: PayoutSchedule | null, lagDays: number | null): { payout: string; bank: string | null } | null {
  if (!schedule || schedule.interval === "manual") return null;
  let t = utc(day);
  if (schedule.interval === "weekly") {
    const target = WEEK.indexOf(schedule.weekly ?? "");
    if (target < 0) return null;
    while (new Date(t).getUTCDay() !== target) t += DAY;
  } else if (schedule.interval === "monthly") {
    if (!schedule.monthly) return null;
    const hit = (ms: number) => { const d = new Date(ms); // il 31 vale come ultimo giorno nei mesi corti
      return d.getUTCDate() === Math.min(schedule.monthly!, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()); };
    while (!hit(t)) t += DAY;
  }
  if (lagDays === null) return { payout: iso(t), bank: null };
  let bank = t + lagDays * DAY;
  while ([0, 6].includes(new Date(bank).getUTCDay())) bank += DAY;
  return { payout: iso(t), bank: iso(bank) };
}

/** Payouts dated up to the day the owner typed the figure are already inside it, so they are never added again. */
export function walletTotal(live: WalletLive, own: Own) {
  const after = (p: DatedAmount) => p.currency === "EUR" && p.day > own.day;
  const today = romeDay(live.readAt), s = live.stripe, l = live.lemon;
  const arrived = euro([...(s?.payouts ?? []).filter((p) => p.status === "paid" && after(p)),
    ...(l?.payouts ?? []).filter((p) => p.day <= today && after(p))]);
  const stripe = s && s.available + s.pending + euro((s.payouts ?? []).filter((p) => p.status !== "paid"));
  const lemon = l && l.waiting + euro(l.payouts.filter((p) => p.day > today));
  const total = own.mine + arrived + (stripe ?? 0) + (lemon ?? 0);
  return { mine: own.mine, arrived, stripe, lemon, total, missing: Math.max(0, own.goal - total),
    partial: s === null || s.payouts === null || l === null };
}

async function readLive(env: Env, fetchImpl: typeof fetch, now: number): Promise<WalletLive> {
  const key = env.DASH_STRIPE_READ_KEY;
  const [balance, plan, orders] = await Promise.all([
    stripeAccountBalance(fetchImpl, key), stripePayoutPlan(fetchImpl, key, now),
    readOrders(fetchImpl, env.LS_API_KEY, env.LS_STORE_ID ?? "406309"),
  ]);
  const flow = await stripeSettlement(fetchImpl, key, now, balance);
  return {
    readAt: now, lemon: lemonPayouts(orders, now),
    stripe: balance && {
      available: euro(balance.available), pending: euro(balance.pending),
      otherCurrencies: [...balance.available, ...balance.pending].some((x) => x.currency !== "EUR" && x.cents !== 0),
      unlocks: (flow.settlement ?? []).filter((x) => x.currency === "EUR").map(({ day, cents }) => {
        const dates = bankDates(day, plan.schedule, plan.lagDays);
        return { day, cents, payout: dates?.payout ?? null, bank: dates?.bank ?? null };
      }),
      unlocksComplete: flow.settlementComplete, ...plan,
    },
  };
}

const OWN = "wallet-goal";
export async function walletData(env: Env, fetchImpl: typeof fetch, now: number, refresh: boolean) {
  const [live, row] = await Promise.all([
    cachedJson(env.DB, "wallet-v1", now, refresh ? 0 : 5 * 60_000, () => readLive(env, fetchImpl, now)),
    env.DB.prepare("SELECT json FROM dash_snapshot WHERE name = ?").bind(OWN).first<{ json: string }>(),
  ]);
  const own = row ? JSON.parse(row.json) as Own : null;
  return { today: romeDay(now), own, live, total: own && live ? walletTotal(live, own) : null };
}

/** null = figures not valid. ts 0: MAX(ts) of dash_snapshot is the last push from the Mac and must not move. */
export async function saveWallet(env: Env, b: Record<string, unknown>, now: number): Promise<Own | null> {
  const cents = (v: unknown, min: number): v is number => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= 100_000_000;
  if (!cents(b.mine, 0) || !cents(b.goal, 1)) return null;
  const own: Own = { mine: b.mine, goal: b.goal, day: romeDay(now) };
  await env.DB.prepare("INSERT OR REPLACE INTO dash_snapshot (name, ts, json) VALUES (?, 0, ?)").bind(OWN, JSON.stringify(own)).run();
  return own;
}
