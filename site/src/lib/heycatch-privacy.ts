// Optional website analytics, independent from TikTok advertising consent.
export type AnalyticsConsent = "granted" | "denied";
export const HEYCATCH_CONSENT_KEY = "linerfm.heycatch-consent-v1";
export const HEYCATCH_CONSENT_EVENT = "linerfm:heycatch-consent";
export function readHeyCatchConsent(storage: Pick<Storage,"getItem"> | null): AnalyticsConsent | null {
  try { const value = storage?.getItem(HEYCATCH_CONSENT_KEY); return value === "granted" || value === "denied" ? value : null; }
  catch { return null; }
}
export function writeHeyCatchConsent(storage: Pick<Storage,"setItem"> | null, value: AnalyticsConsent): void {
  try { storage?.setItem(HEYCATCH_CONSENT_KEY, value); } catch { /* Fail closed if storage is unavailable. */ }
}
export function allowsHeyCatch(storage: Pick<Storage,"getItem"> | null, search: string, dnt: boolean): boolean {
  try {
    const opt = new URLSearchParams(search).get("notrack");
    return !dnt && opt !== "1" && (opt === "0" || storage?.getItem("lfm_notrack") !== "1") && readHeyCatchConsent(storage) === "granted";
  } catch { return false; }
}
// Keep useful attribution and which checkout was selected, not other analytics IDs or arbitrary URL data.
const SAFE_QUERY = new Set(["src","utm_source","utm_medium","utm_campaign","utm_content","utm_term","provider"]);
const SAFE_VALUE = /^[a-zA-Z0-9_.-]{1,80}$/;
const EMAIL = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const URL = /https?:\/\/[^\s"'<>]+/g;
const PRIVATE_KEY = /^(?:email|name|password|token|access_token|refresh_token|token_hash|ttclid|ttp|sid|checkout\[custom\].*)$/i;
function safeUrl(raw: string): string {
  try {
    const url = new globalThis.URL(raw);
    url.username = ""; url.password = ""; url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (!SAFE_QUERY.has(key) || !url.searchParams.getAll(key).every(v=>SAFE_VALUE.test(v))) url.searchParams.delete(key);
    }
    // External referrers may contain account or private paths. Only retain their origin,
    // except our documented, public checkout path for provider comparison.
    if (!["linerfm.xyz","www.linerfm.xyz","whoismars.github.io","localhost","127.0.0.1"].includes(url.hostname) &&
      !(url.hostname === "linerfm-license.piccoletto.workers.dev" && url.pathname === "/buy")) {
      return url.origin;
    }
    return url.toString();
  } catch { return "[redacted-url]"; }
}
function scrub(value: unknown): unknown {
  if (typeof value === "string") return value.replace(URL, safeUrl).replace(EMAIL, "[redacted]");
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([key])=>!PRIVATE_KEY.test(key)).map(([key,v])=>[key,scrub(v)]));
  return value;
}
export function sanitizeHeyCatchEvent<T extends {event:string; properties:Record<string,unknown>}>(event: T | null): T | null {
  if (!event) return null;
  return {...event, properties: scrub(event.properties) as Record<string,unknown>};
}
