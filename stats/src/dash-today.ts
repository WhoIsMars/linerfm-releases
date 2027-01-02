import { dodoToday, dodoOrderTotals } from "./dash-dodo";
import { cachedJson } from "./admin";
import { DAY, TEST_SOURCES, type Env } from "./dashboard";
import { growthData, type GrowthHit } from "./dash-growth";
import { grossByCurrency, STRIPE_SALES_SQL, stripeCheckoutGross, stripeSaleTimes, type GrossAmount } from "./stripe-sales";

const ZONE = "Europe/Rome";
const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const OFFSET_FORMAT = new Intl.DateTimeFormat("en", { timeZone: ZONE, timeZoneName: "longOffset" });
const SALES_TTL = 2 * 60_000;
const CHART_DAYS = 30;
const romeDay = (ts: number) => DAY_FORMAT.format(ts);

function romeMidnight(day: string): number {
  // At UTC midnight Rome is still on the same offset as its preceding midnight,
  // including the days that switch offset at 01:00 UTC.
  const offset = OFFSET_FORMAT.formatToParts(Date.parse(day)).find((p) => p.type === "timeZoneName")!.value.slice(3);
  return Date.parse(day + "T00:00:00" + offset);
}

type Reading = { value: number | null; state: "complete" | "partial" | "unavailable" };
type Provider = { orders: number | null; gross: GrossAmount[] | null };
type PaidLemon = { ts: number; cents: number; currency: unknown };
type Sales = {
  day: string; at: number; stripe: Provider; lemon: Provider; orders: Record<string, Reading>;
};

function combined(a: number | null, b: number | null): Reading {
  if (a === null && b === null) return { value: null, state: "unavailable" };
  return { value: (a ?? 0) + (b ?? 0), state: a === null || b === null ? "partial" : "complete" };
}

function grossEur(...providers: Provider[]): Reading {
  const values = (amounts: GrossAmount[] | null) => amounts?.find((a) => a.currency === "EUR")?.cents ?? (amounts ? 0 : null);
  const amounts=providers.map(p=>values(p.gross));
  const known=amounts.filter((a):a is number=>a!==null);
  const gross:Reading=known.length ? {value:known.reduce((n,a)=>n+a,0),state:known.length===amounts.length?"complete":"partial"} : combined(null,null);
  if (gross.value !== null && !Number.isSafeInteger(gross.value)) return combined(null, null);
  if (gross.value!==null && providers.some(p => p.gross?.some(a => a.currency !== "EUR"))) gross.state = "partial";
  return gross;
}

function lemonGross(orders: PaidLemon[]): GrossAmount[] | null {
  const money: GrossAmount[] = [];
  for (const { currency, cents } of orders) {
    if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) return null;
    money.push({ currency, cents });
  }
  return grossByCurrency(money);
}

/** The API sorts newest first. Stop once it reaches older orders and discard buyer fields at the source. */
async function readPaidLemon(fetchImpl: typeof fetch, apiKey: string | undefined, store: string, start: number, now: number) {
  if (!apiKey) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  const paid = new Map<string, PaidLemon>();
  try {
    for (let page = 1; page <= 10; page++) {
      const query = new URLSearchParams({ "filter[store_id]": store, "page[number]": String(page), "page[size]": "100" });
      const response = await fetchImpl("https://api.lemonsqueezy.com/v1/orders?" + query, {
        headers: { Authorization: "Bearer " + apiKey, Accept: "application/vnd.api+json" },
        redirect: "manual", signal: controller.signal,
      });
      if (!response.ok) return null;
      const body = await response.json() as { data?: { id?: string; attributes?: Record<string, unknown> }[];
        meta?: { page?: { lastPage?: number } } };
      const last = body?.meta?.page?.lastPage;
      if (!Array.isArray(body?.data) || typeof last !== "number" || !Number.isSafeInteger(last) || last < 1) return null;
      let reachedStart = false;
      for (const row of body.data) {
        const a = row?.attributes;
        if (!a || typeof a.created_at !== "string") return null;
        const ts = Date.parse(a.created_at);
        if (!Number.isFinite(ts)) return null;
        if (ts < start) { reachedStart = true; continue; }
        if (ts > now || a.test_mode === true || a.refunded === true) continue;
        if (["pending", "failed", "refunded", "fraudulent"].includes(String(a.status))) continue;
        if (a.test_mode !== false || (a.status !== "paid" && a.status !== "partial_refund")) return null;
        if (!row.id || typeof a.total !== "number" || !Number.isSafeInteger(a.total) || a.total < 0) return null;
        if (a.total > 0) paid.set(row.id, { ts, cents: a.total, currency: a.currency });
      }
      if (page >= last || reachedStart) return [...paid.values()];
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function readSales(env: Env & { DASH_STRIPE_READ_KEY?: string }, fetchImpl: typeof fetch,
  now: number, dates: string[], force: boolean) {
  const day = dates.at(-1)!;
  const first = romeMidnight(dates[0]), midnight = romeMidnight(day);
  const load = async (): Promise<Sales> => {
    const stripeRows = env.DB.prepare(STRIPE_SALES_SQL).all<{ created_at: number; sale_ref: string }>()
      .then(({ results }) => (results ?? []).filter((row) => row.created_at * 1000 <= now))
      .catch(() => null);
    const [lemons, stripeResult] = await Promise.all([
      readPaidLemon(fetchImpl, env.LS_API_KEY, env.LS_STORE_ID ?? "406309", first, now),
      stripeRows.then(async (rows) => {
        if (!rows) return null;
        try {
          const times = stripeSaleTimes(rows);
          const today = rows.filter((_, i) => times[i] >= midnight);
          return { times, gross: await stripeCheckoutGross(fetchImpl, env.DASH_STRIPE_READ_KEY, today) };
        } catch { return null; }
      }),
    ]);
    const lemonToday = lemons?.filter((o) => o.ts >= midnight);
    const stripe = { orders: stripeResult ? stripeResult.times.filter((ts) => ts >= midnight).length : null,
      gross: stripeResult?.gross ?? null };
    const lemon = { orders: lemonToday?.length ?? null, gross: lemonToday ? lemonGross(lemonToday) : null };
    const tally = (times: number[] | undefined) => {
      const byDay = new Map<string, number>();
      for (const ts of times ?? []) {
        if (ts < first) continue;
        const date = romeDay(ts);
        byDay.set(date, (byDay.get(date) ?? 0) + 1);
      }
      return (date: string) => times ? byDay.get(date) ?? 0 : null;
    };
    const stripeCount = tally(stripeResult?.times), lemonCount = tally(lemons?.map((row) => row.ts));
    return { day, at: now, stripe, lemon, orders: Object.fromEntries(dates.map((date) =>
      [date, combined(stripeCount(date), lemonCount(date))])) };
  };
  // Review data, GitHub releases and balances have independent reads and do not gate Today.
  // At Rome midnight expire the previous day's cache even inside the normal TTL.
  const maxAge = force ? 0 : Math.min(SALES_TTL, now - midnight + 1);
  const reading = await cachedJson(env.DB, "dashboard-today-sales-v2", now, maxAge, load).catch(() => null);
  return reading?.day === day && now - reading.at < SALES_TTL ? reading : null;
}

export async function todayData(env: Env & { DASH_STRIPE_READ_KEY?: string }, fetchImpl: typeof fetch,
  now: number, force: boolean, requestedSince: string | null) {
  const day = romeDay(now);
  const anchor = Date.parse(day);
  const dates = Array.from({ length: CHART_DAYS }, (_, index) =>
    new Date(anchor - (CHART_DAYS - 1 - index) * DAY).toISOString().slice(0, 10));
  const first = romeMidnight(dates[0]), midnight = romeMidnight(day);
  const acquisitionStart = romeMidnight(dates.at(-7)!);
  const nextMidnight = romeMidnight(new Date(anchor + DAY).toISOString().slice(0, 10));
  const cutoff = Number(requestedSince);
  const since = Number.isSafeInteger(cutoff) && cutoff >= first && cutoff < midnight
    ? { at: cutoff, visits: 0, downloads: 0 } : null;
  const tags = [...TEST_SOURCES];
  // Same read and explicit test-tag exclusion as Today. The optional client
  // migration may be absent on an older DB; those view tabs stay unknown.
  const hitQuery = (client: string) => env.DB.prepare(`SELECT ts, kind, sid, src, ref, arch, ${client} FROM hits WHERE ts >= ? AND ts <= ?
      AND (kind IN ('view', 'download') OR (ts >= ? AND kind IN ('checkout', 'pricing_view')))
    AND src NOT IN (${tags.map(() => "?").join(",")}) ORDER BY ts`)
    .bind(first, now, acquisitionStart, ...tags).all<GrowthHit>();
  const [hits, sales, refusals, dodo, dodoTotals] = await Promise.all([
    hitQuery("client").catch(() => hitQuery("'' AS client")).then((r) => r.results ?? []).catch(() => null),
    readSales(env, fetchImpl, now, dates, force),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM access WHERE ts >= ? AND ts <= ?
      AND kind = 'activate' AND outcome = 'refused' AND rowid NOT IN (SELECT id FROM dismissed)`)
      .bind(midnight, now).first<{ n: number }>().then((r) => r?.n ?? null).catch(() => null),
    env.DASH_DODO_BOOK === "1" ? dodoToday(env.DB, midnight, now,env.DASH_DODO_RECONCILE==="1"?(env.DASH_DODO_DELIVERY_SLA_MINUTES??""):undefined) : undefined,
    env.DASH_DODO_BOOK === "1" ? dodoOrderTotals(env.DB,first,midnight,now,romeDay) : undefined,
  ]);

  const counts = new Map(dates.map((date) => [date, { visits: new Set<string>(), downloads: new Set<string>() }]));
  for (const hit of hits ?? []) {
    if (hit.kind !== "view" && hit.kind !== "download") continue;
    const date = counts.get(romeDay(hit.ts));
    if (!date) continue;
    const metric = hit.kind === "view" ? "visits" : "downloads";
    const sessions = date[metric];
    if (since && hit.ts > cutoff && !sessions.has(hit.sid)) since[metric]++;
    sessions.add(hit.sid);
  }
  const ordersFor=(date:string):Reading=>{
    const base=sales?.orders[date]??combined(null,null);
    if(dodoTotals===undefined)return base;
    const eligible=dodoTotals ? dodoTotals.counts[date]??0 : null;
    const added=combined(base.value,eligible);
    if(added.value!==null&&(base.state!=="complete"||!dodoTotals||dodoTotals.undated>0))added.state="partial";
    return added;
  };
  const days = dates.map((date) => ({
    day: date, visits: hits ? counts.get(date)!.visits.size : null, downloads: hits ? counts.get(date)!.downloads.size : null,
    orders: ordersFor(date),
  }));
  const unavailable = { orders: null, gross: null };
  const providers = { stripe: sales?.stripe ?? unavailable, lemon: sales?.lemon ?? unavailable,
    ...(dodoTotals===undefined?{}:{dodo:{orders:dodoTotals&&dodoTotals.undated===0?(dodoTotals.counts[day]??0):null,gross:dodoTotals?.gross??null}}) };
  return { ...days.at(-1)!, at: now, nextMidnight, salesAt: sales?.at ?? null, gross: grossEur(...Object.values(providers)),
    ...(dodo === undefined ? {} : { dodo }), providers, days, since: hits ? since : null, refusals,
    growth: growthData(hits, days, acquisitionStart, midnight) };
}
