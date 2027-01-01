// Aggregate existing first-party website events. A tab is not a person; a Buy
// click is not an opened payment form or a paid order. No identifiers leave here.
export type GrowthHit = {
  ts: number; sid: string; kind: "view" | "download" | "checkout" | "pricing_view";
  src: string; ref: string; arch: string; client?: string;
};
type Reading = { value: number | null; state: "complete" | "partial" | "unavailable" };
type Day = { day: string; orders: Reading };
const DAILY_TARGET = 10;

// Explicit tags took precedence over referrers at ingestion. Keep unknown
// direct traffic distinct, and do not display a raw arbitrary campaign tag.
function sourceName(src: string, ref: string): string {
  const key = (src || ref).toLowerCase();
  if (!key) return "Direct / unknown";
  if (/^payment[-_]return$/.test(key)) return "Checkout return";
  const names: [RegExp, string][] = [
    [/^(?:(?:www|m)\.)?youtube(?:\.com|[-_]|$)|^youtu\.be$/, "YouTube"],
    [/^(?:www\.)?tiktok(?:\.com|[-_]|$)/, "TikTok"],
    [/^(?:(?:www|l)\.)?instagram(?:\.com|[-_]|$)|^ig(?:[-_]|$)/, "Instagram"],
    [/^(?:(?:www|old)\.)?reddit(?:\.com|[-_]|$)/, "Reddit"],
    [/^(?:www\.)?facebook(?:\.com|[-_]|$)|^fb(?:[-_]|$)/, "Facebook"],
    [/^(?:www\.)?google(?:\.[a-z.]+|[-_]|$)/, "Google"],
    [/^(?:www\.)?bing(?:\.com|[-_]|$)/, "Bing"],
    [/^duckduckgo(?:\.com|[-_]|$)/, "DuckDuckGo"],
    [/^(?:t\.co|x\.com|twitter\.com)$|^(?:x|twitter)(?:[-_]|$)/, "X"],
    [/^news\.ycombinator\.com$|^hn(?:[-_]|$)/, "Hacker News"],
    [/^(?:www\.)?alternativeto(?:\.net|[-_]|$)|^altto(?:[-_]|$)/, "AlternativeTo"],
    [/^(?:forums\.)?macrumors(?:\.com|[-_]|$)/, "MacRumors"],
    [/^discord(?:\.com|[-_]|$)/, "Discord"],
    [/^github(?:\.com|[-_]|$)/, "GitHub"],
  ];
  return names.find(([re]) => re.test(key))?.[1] ?? (src ? "Other tagged sources" : "Other referrals");
}

type Tab = {
  firstView: GrowthHit | null; pricing: boolean; buy: boolean;
  download: boolean; store: boolean; macFile: boolean; windowsFile: boolean; otherDownload: boolean;
};
function acquisition(hits: readonly GrowthHit[], from: string, through: string, start: number, todayStart: number) {
  const tabs = new Map<string, Tab>();
  const todayBuy = new Set<string>();
  for (const hit of hits) {
    if (hit.ts < start) continue;
    if (hit.kind === "checkout" && hit.ts >= todayStart) todayBuy.add(hit.sid);
    const tab = tabs.get(hit.sid) ?? { firstView: null, pricing: false, buy: false, download: false, store: false, macFile: false, windowsFile: false, otherDownload: false };
    if (hit.kind === "view" && (!tab.firstView || hit.ts < tab.firstView.ts)) tab.firstView = hit;
    if (hit.kind === "pricing_view") tab.pricing = true;
    if (hit.kind === "checkout") tab.buy = true;
    if (hit.kind === "download") {
      tab.download = true;
      if (hit.arch === "windows-store") tab.store = true;
      else if (hit.arch === "apple-silicon" || hit.arch === "intel") tab.macFile = true;
      else if (hit.arch === "windows") tab.windowsFile = true;
      else tab.otherDownload = true;
    }
    tabs.set(hit.sid, tab);
  }
  const clients = { desktop: 0, mobile: 0, unknown: 0 };
  const sources = new Map<string, { name: string; viewed: number; buy: number }>();
  const counts = { viewed: 0, pricing: 0, buy: 0, downloads: 0, store: 0, macFile: 0, windowsFile: 0, otherDownload: 0 };
  for (const tab of tabs.values()) {
    const first = tab.firstView;
    if (!first) continue;
    counts.viewed++;
    if (tab.pricing) counts.pricing++;
    if (tab.buy) counts.buy++;
    if (tab.download) counts.downloads++;
    if (tab.store) counts.store++;
    if (tab.macFile) counts.macFile++;
    if (tab.windowsFile) counts.windowsFile++;
    if (tab.otherDownload) counts.otherDownload++;
    clients[first.client === "desktop" || first.client === "mobile" ? first.client : "unknown"]++;
    const label = sourceName(first.src, first.ref);
    const source = sources.get(label) ?? { name: label, viewed: 0, buy: 0 };
    source.viewed++;
    if (tab.buy) source.buy++;
    sources.set(label, source);
  }
  return { from, through, ...counts, todayBuyClicks: todayBuy.size, clients,
    sources: [...sources.values()].sort((a, b) => b.viewed - a.viewed || a.name.localeCompare(b.name)) };
}

export function growthData(hits: readonly GrowthHit[] | null, days: Day[], acquisitionStart: number, todayStart: number) {
  const prior = days.slice(-8, -1), known = prior.filter((d) => d.orders.value !== null);
  const state = prior.length === 7 && prior.every((d) => d.orders.state === "complete" && d.orders.value !== null) ? "complete"
    : known.length ? "partial" : "unavailable";
  const orders: Reading = { state, value: known.length ? known.reduce((n, d) => n + (d.orders.value ?? 0), 0) : null };
  return { dailyTarget: DAILY_TARGET,
    priorWeek: { from: prior[0]?.day, through: prior.at(-1)?.day, target: DAILY_TARGET * 7, orders },
    acquisition: hits === null ? null : acquisition(hits, days.at(-7)!.day, days.at(-1)!.day, acquisitionStart, todayStart) };
}
