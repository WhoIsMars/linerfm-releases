// Aggregates only. A computer cohort and checkout attempts are distinct populations.
// The optional checkout_outcomes table is created by the license Worker migration.
import { OWN_DEVICES } from './dash-data';
const DAY = 86_400_000;
const own = [...OWN_DEVICES];
const excluded = own.map(() => '?').join(',');
export type Attempts = { attempts: number; created: number; paid: number; requestErrors: number; expired: number; paymentFailed: number; unresolved: number; unknown: number };
type Group = Attempts & { period: "recent" | "mature"; provider: string; source: string; os: string; appVersion: string; cohort: string };
export type DeviceFunnel = { opened: number; buy: number; choice: number; requested: number; created: number; activated: number };
export type CountryFunnel = {country:string; launches:number; buy:number};
export type CheckoutFunnel = { countries: CountryFunnel[] | null; devices: DeviceFunnel | null; outcomes: { groups: Group[]; firstTracked: number | null; distinct: {period:string; knownDevices:number; paidDevices:number}[] } | null };
const COUNT = `COUNT(*) AS attempts,
  SUM(CASE WHEN created_at IS NOT NULL OR paid_at IS NOT NULL OR expired_at IS NOT NULL OR payment_failed_at IS NOT NULL THEN 1 ELSE 0 END) AS created,
  SUM(CASE WHEN paid_at IS NOT NULL THEN 1 ELSE 0 END) AS paid,
  SUM(CASE WHEN request_failed_at IS NOT NULL AND created_at IS NULL AND paid_at IS NULL AND expired_at IS NULL AND payment_failed_at IS NULL THEN 1 ELSE 0 END) AS requestErrors,
  SUM(CASE WHEN paid_at IS NULL AND expired_at IS NOT NULL THEN 1 ELSE 0 END) AS expired,
  SUM(CASE WHEN paid_at IS NULL AND expired_at IS NULL AND payment_failed_at IS NOT NULL THEN 1 ELSE 0 END) AS paymentFailed,
  SUM(CASE WHEN created_at IS NOT NULL AND paid_at IS NULL AND expired_at IS NULL AND payment_failed_at IS NULL THEN 1 ELSE 0 END) AS unresolved,
  SUM(CASE WHEN created_at IS NULL AND request_failed_at IS NULL AND paid_at IS NULL AND expired_at IS NULL AND payment_failed_at IS NULL THEN 1 ELSE 0 END) AS unknown`;
export async function readCheckoutFunnel(db: D1Database, now: number): Promise<CheckoutFunnel> {
  const devices = async () => {
    try {
      return await db.prepare(`SELECT
        COUNT(DISTINCT l.device) AS opened,
        COUNT(DISTINCT CASE WHEN e.step='buy_click' THEN l.device END) AS buy,
        COUNT(DISTINCT CASE WHEN e.step='buy_page' THEN l.device END) AS choice,
        COUNT(DISTINCT CASE WHEN e.step IN ('checkout_attempt_stripe','checkout_attempt_lemon') THEN l.device END) AS requested,
        COUNT(DISTINCT CASE WHEN e.step IN ('pay_stripe','pay_lemon') THEN l.device END) AS created,
        COUNT(DISTINCT CASE WHEN e.step='activated' THEN l.device END) AS activated
        FROM first_run l LEFT JOIN first_run e ON l.device=e.device AND e.ts<=?
        WHERE l.step='launch' AND l.ts>=? AND l.ts<=? AND l.device NOT IN (${excluded})`).bind(now,now-DAY,now,...own).first<DeviceFunnel>();
    } catch { return null; }
  };
  const outcomes = async () => {
    try {
      const start = now-8*DAY, cut = now-DAY;
      const groups = await db.prepare(`SELECT CASE WHEN started_at>=? THEN 'recent' ELSE 'mature' END AS period,
        provider, source, os, app_version AS appVersion,
        CASE WHEN launched_at IS NULL THEN 'unknown/web' WHEN started_at-launched_at<? THEN 'first day' ELSE 'returning' END AS cohort,
        ${COUNT} FROM checkout_outcomes WHERE started_at>=? AND started_at<=? AND (device IS NULL OR device NOT IN (${excluded}))
        GROUP BY period, provider, source, os, appVersion, cohort ORDER BY attempts DESC LIMIT 501`)
        .bind(cut,DAY,start,now,...own).all<Group>();
      if ((groups.results?.length ?? 0)>500) return null; // never display a partial total
      const first = await db.prepare(`SELECT MIN(started_at) AS firstTracked FROM checkout_outcomes WHERE device IS NULL OR device NOT IN (${excluded})`).bind(...own).first<{firstTracked:number|null}>();
      const distinct = await db.prepare(`SELECT CASE WHEN started_at>=? THEN 'recent' ELSE 'mature' END AS period,
        COUNT(DISTINCT device) AS knownDevices, COUNT(DISTINCT CASE WHEN paid_at IS NOT NULL THEN device END) AS paidDevices
        FROM checkout_outcomes WHERE started_at>=? AND started_at<=? AND (device IS NULL OR device NOT IN (${excluded})) GROUP BY period`)
        .bind(cut,start,now,...own).all<{period:string;knownDevices:number;paidDevices:number}>();
      return {groups:groups.results??[],firstTracked:first?.firstTracked??null,distinct:distinct.results??[]};
    } catch { return null; }
  };
  const countries = async () => {
    try {
      const r = await db.prepare(`SELECT COALESCE(NULLIF(l.country,''),'unknown') AS country,
        COUNT(DISTINCT l.device) AS launches,
        COUNT(DISTINCT CASE WHEN e.step='buy_click' THEN l.device END) AS buy
        FROM first_run l LEFT JOIN first_run e ON l.device=e.device AND e.step='buy_click' AND e.ts<=?
        WHERE l.step='launch' AND l.ts>=? AND l.ts<=? AND l.device NOT IN (${excluded})
        GROUP BY COALESCE(NULLIF(l.country,''),'unknown') ORDER BY launches DESC, country LIMIT 8`)
        .bind(now,now-7*DAY,now,...own).all<CountryFunnel>();
      return r.results??[];
    } catch { return null; }
  };
  const [df, oc, cc] = await Promise.all([devices(),outcomes(),countries()]);
  return {countries:cc,devices:df,outcomes:oc};
}
