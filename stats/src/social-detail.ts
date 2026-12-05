// Numeri della vista Social (dashboard, 01/12/2026): imbuto con l'obiettivo, Instagram, TikTok, YouTube, classifica
// della settimana e andamento. Fonti: log/metricool.json (scritto dal giro delle 09:00 sul Mac, orari già di Roma),
// log/paesi.csv, tabella social del D1 (totali cumulati a ogni lettura), visite e passi dell'app (Italia esclusa), ordini.
// Giorni e soglie sono sempre giorni di Roma: lo stesso codice gira nel worker (UTC) e sul Mac.
import { summarize, prettySource, type Row } from "./dashboard";
import type { Order, SocialRow } from "./admin";
import { instagramGains, metricoolInstagram, type IgReading } from "./social-snapshots";
import type { FirstRunRow } from "./dash-data";

export interface IgPost { id: string; shortcode?: string; link?: string; ts_roma: string; testo: string | null; views: number; reach: number | null; media_s: number | null; salti_pct: number | null; tenuta_pct: number | null; condivisioni: number | null; cover: string | null }
export interface TkPost { id: string; link?: string; ts_roma: string; testo: string | null; durata_s: number; views: number; media_s: number; ricerca_pct: number; perte_pct: number; cover: string | null }
export interface Metricool { letto: string; instagram: IgPost[]; tiktok: TkPost[] }
export interface PaeseRow { data: string; id: string; piattaforma: string; views: number; paesi: [string, number][]; usa_pct: number | null }
export interface AbTag { corpo: string; variante: string; prova: string }
export interface CalItem { id: string; title: string; tipo?: string | null; notes?: string; date?: string; time?: string; status?: string; ab?: AbTag | null }
export interface YouTubeWatch { from: string; through: string; source?: "youtube-analytics"; posts: { day: string; seconds: number }[] }
export interface SocialInput { metricool: Metricool | null; paesi: PaeseRow[]; social: SocialRow[]; hits: Row[]; firstRun: FirstRunRow[]; orders: Order[] | null; calendar: CalItem[]; igHistory?: IgReading[]; youtubeWatch?: YouTubeWatch | null; audience?: Partial<Record<string, { followers: number; at: number }>> }

const DAY = 864e5;
const GOAL = { target: 100, from: "2026-12-01", by: "2026-12-31" };
const SKIP_LINE = 48;          // % di salti nei primi 3 s oltre cui un reel di Instagram si ferma (PIANO-INSTAGRAM)
const MATURE = 3 * DAY;        // in classifica solo i video usciti da almeno 3 giorni
const OWN_DEVICES = new Set(["8a995069"]);
const D1_PLATFORM: Record<string, string> = { "youtube-shorts": "youtube" };

const ROME = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const parts = (ms: number) => Object.fromEntries(ROME.formatToParts(ms).map((p) => [p.type, p.value]));
export const romeDay = (ms: number) => { const p = parts(ms); return `${p.year}-${p.month}-${p.day}`; };
/** "2026-12-01 10:00" (o con la T) letto come ora di Roma, in ms UTC. */
export function romeMs(s: string): number {
  if (/(Z|[+-]\d\d:\d\d)$/.test(s.trim())) return Date.parse(s);
  const guess = Date.parse(s.trim().replace(" ", "T").slice(0, 16) + ":00Z");
  const p = parts(guess), shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return guess - (shown - guess);
}
const dayAdd = (day: string, n: number) => new Date(Date.parse(day + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
const sum = (a: number[]) => a.reduce((n, v) => n + v, 0);
const WATCH_LINE = 4;          // s di visione media TikTok sotto cui il video non tiene (PIANO-HOOK)
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

/** log/paesi.csv: data,id,piattaforma,views,paese1,pct1,paese2,pct2,paese3,pct3,usa_pct,nota (la nota può avere virgole). */
export function parsePaesi(csv: string): PaeseRow[] {
  return csv.trim().split("\n").slice(1).filter((l) => l.trim()).map((l) => {
    const c = l.split(",");
    const paesi = [[c[4], c[5]], [c[6], c[7]], [c[8], c[9]]].filter(([n, v]) => n && v).map(([n, v]) => [n, +v] as [string, number]);
    return { data: c[0], id: c[1], piattaforma: c[2], views: +c[3] || 0, paesi, usa_pct: c[10] ? +c[10] : null };
  });
}

/** Views guadagnate per giorno di Roma e piattaforma, dai totali cumulati: il primo giorno di ogni piattaforma è la base (0),
 * la prima lettura di un video arrivato dopo conta intera, un calo di lettura vale 0 e il conto riparte dal massimo visto. */
function viewsByDay(social: SocialRow[]) {
  const out = new Map<string, Map<string, number>>();
  const firstDay = new Map<string, string>(), top = new Map<string, number>();
  for (const r of [...social].sort((a, b) => a.ts - b.ts)) {
    const p = D1_PLATFORM[r.platform] ?? r.platform, day = romeDay(r.ts), k = `${p}|${r.item}`;
    if (!firstDay.has(p)) firstDay.set(p, day);
    const prev = top.get(k);
    const gain = prev === undefined ? (day === firstDay.get(p) ? 0 : r.views) : Math.max(0, r.views - prev);
    top.set(k, Math.max(prev ?? 0, r.views));
    const m = out.get(p) ?? new Map<string, number>();
    m.set(day, (m.get(day) ?? 0) + gain);
    out.set(p, m);
  }
  return out;
}

const LINKS: [string, RegExp][] = [["tiktok", /tiktok\.com\/@[^/\s]+\/video\/([A-Za-z0-9]+)/g], ["instagram", /instagram\.com\/(?:reel|p)\/([A-Za-z0-9_-]+)/g],
  ["youtube", /(?:youtube\.com\/shorts\/|youtu\.be\/)([A-Za-z0-9_-]+)/g]];
function calendarIndex(items: CalItem[]) {
  const m = new Map<string, CalItem>();
  for (const it of items) for (const [p, re] of LINKS) for (const x of (it.notes ?? "").matchAll(re)) m.set(`${p}|${x[1]}`, it);
  return m;
}

export function socialDetail(x: SocialInput, now: number) {
  const today = romeDay(now), weekFrom = dayAdd(today, -6);
  const inToday = (ms: number) => romeDay(ms) === today, inWeek = (ms: number) => romeDay(ms) >= weekFrom;
  const daily = viewsByDay(x.social);

  // imbuto: sito e app senza l'Italia
  const sessions = summarize(x.hits.filter((h) => h.country !== "IT"), now).sessions;
  const runs = x.firstRun.filter((r) => r.country !== "IT" && !OWN_DEVICES.has(r.device));
  const paid = x.orders?.filter((o) => o.state === "pagato") ?? null;
  const srcName = (s: string) => { const n = prettySource(s.split("_")[0]); return n === "Diretto o sconosciuto" ? "Direct or unknown" : n; };
  const funnel = (keep: (ms: number) => boolean, days: (d: string) => boolean) => {
    const visits = sessions.filter((s) => s.views && keep(s.first)), by = new Map<string, number>();
    for (const s of visits) by.set(srcName(s.from), (by.get(srcName(s.from)) ?? 0) + 1);
    const devices = (step: string) => new Set(runs.filter((r) => r.step === step && keep(r.ts)).map((r) => r.device)).size;
    return {
      views: sum([...daily.values()].flatMap((m) => [...m].filter(([d]) => days(d)).map(([, v]) => v))),
      visits: visits.length, bySource: [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
      downloads: sessions.filter((s) => s.clicks && keep(s.firstClick)).length,
      opens: devices("launch"), buy: devices("buy_click"), sales: paid ? paid.filter((o) => keep(o.ts)).length : null,
    };
  };
  const daysLeft = Math.max(1, Math.round((Date.parse(GOAL.by) - Date.parse(today)) / DAY) + 1);
  const goalSales = paid ? paid.filter((o) => romeDay(o.ts) >= GOAL.from && romeDay(o.ts) <= GOAL.by).length : null;
  const goal = { target: GOAL.target, by: GOAL.by, sales: goalSales, daysLeft, perDay: Math.ceil(Math.max(0, GOAL.target - (goalSales ?? 0)) / daysLeft) };

  const cal = calendarIndex(x.calendar);
  const join = (p: string, id: string, link?: string) => {
    const it = cal.get(`${p}|${id}`) ?? (link ? [...calendarIndex([{ id: "", title: "", notes: link }]).keys()].map((k) => cal.get(k)).find(Boolean) : undefined);
    return { tipo: it?.tipo ?? null, hook: it?.title ?? null, cal: it?.id ?? null };
  };
  const cover = (c: string | null) => (!c ? "" : /^https?:/.test(c) ? c : "log/" + c);   // il giro le salva in log/covers/
  const m = x.metricool;
  const igAll = (m?.instagram ?? []).map((p) => ({ id: p.id, ts: romeMs(p.ts_roma), testo: p.testo ?? "", views: p.views, reach: p.reach, media_s: p.media_s,
    salti: p.salti_pct, tenuta: p.tenuta_pct, condivisioni: p.condivisioni, cover: cover(p.cover), link: p.link ?? "", ...join("instagram", p.shortcode ?? p.id, p.link) }));
  const igPoints = igAll.filter((p) => p.salti !== null);   // meno di un giorno: Metricool non ha ancora i salti
  const hist = Array.from({ length: 10 }, (_, k) => ({ from: k * 10, to: k * 10 + 10, n: igPoints.filter((p) => Math.min(9, Math.floor(p.salti! / 10)) === k).length }));
  const tkVideos = (m?.tiktok ?? []).map((p) => {
    const ricerca = p.ricerca_pct, perte = p.perte_pct;
    return { id: p.id, ts: romeMs(p.ts_roma), testo: p.testo ?? "", link: p.link ?? "", views: p.views, media_s: p.media_s, durata_s: p.durata_s,
      watched: p.durata_s ? Math.min(100, (p.media_s / p.durata_s) * 100) : null, ricerca, perte, altro: Math.max(0, +(100 - ricerca - perte).toFixed(1)),
      cover: cover(p.cover), ...join("tiktok", p.id, p.link) };
  }).sort((a, b) => b.views - a.views);

  // paesi TikTok per giorno, pesati sulle views; un USA sconosciuto non pesa sulla media USA
  const tkDays = new Map<string, PaeseRow[]>();
  for (const r of x.paesi.filter((r) => r.piattaforma === "tiktok")) tkDays.set(r.data, [...(tkDays.get(r.data) ?? []), r]);
  const share = (rows: PaeseRow[], f: (r: PaeseRow) => number | null) => {
    const known = rows.filter((r) => f(r) !== null), w = sum(known.map((r) => r.views));
    return w ? +(sum(known.map((r) => f(r)! * r.views)) / w).toFixed(1) : null;
  };
  const italy = (r: PaeseRow) => r.paesi.find(([n]) => n === "Italia")?.[1] ?? 0;
  const countries = [...tkDays].sort(([a], [b]) => a.localeCompare(b)).map(([day, rows]) => ({ day, it: share(rows, italy), us: share(rows, (r) => r.usa_pct), videos: rows.length }));

  // YouTube: l'ultima lettura di ogni video (la tabella ripete il totale cumulato)
  const ytLast = new Map<string, SocialRow & { first: number }>();
  for (const r of [...x.social].filter((r) => r.platform === "youtube-shorts").sort((a, b) => a.ts - b.ts)) ytLast.set(r.item, { ...r, first: ytLast.get(r.item)?.first ?? r.ts });
  const ytPaesi = new Map(x.paesi.filter((r) => r.piattaforma === "youtube").sort((a, b) => a.data.localeCompare(b.data)).map((r) => [r.id, r]));
  const ytVideos = [...ytLast.values()].sort((a, b) => b.views - a.views).map((r) => ({ id: r.item, title: r.title, views: r.views, ts: r.first,
    countries: ytPaesi.get(r.item)?.paesi ?? [], usa: ytPaesi.get(r.item)?.usa_pct ?? null, ...join("youtube", r.item) }));

  // classifica: views su mediana della piattaforma (su tutti i suoi video), usciti negli ultimi 7 giorni
  const all = [
    ...igAll.map((v) => ({ platform: "instagram", id: v.id, title: v.testo, cover: v.cover, ts: v.ts, views: v.views, retention: v.tenuta, skip: v.salti, tipo: v.tipo, hook: v.hook })),
    ...tkVideos.map((v) => ({ platform: "tiktok", id: v.id, title: v.testo, cover: v.cover, ts: v.ts, views: v.views, retention: v.watched, skip: null, tipo: v.tipo, hook: v.hook })),
    ...ytVideos.map((v) => ({ platform: "youtube", id: v.id, title: v.title, cover: "", ts: v.ts, views: v.views, retention: null, skip: null, tipo: v.tipo, hook: v.hook })),
  ];
  const med = new Map([...new Set(all.map((v) => v.platform))].map((p) => [p, median(all.filter((v) => v.platform === p).map((v) => v.views))]));
  const week = all.filter((v) => now - v.ts < 7 * DAY).map((v) => ({ ...v, age: (now - v.ts) / DAY, score: +(v.views / Math.max(1, med.get(v.platform)!)).toFixed(2) }));
  const mature = week.filter((v) => now - v.ts >= MATURE).sort((a, b) => b.score - a.score);
  const half = Math.min(10, Math.ceil(mature.length / 2));   // con pochi video le due liste si dividono i video, senza ripetizioni
  const ranking = { best: mature.slice(0, half), worst: mature.slice(half).reverse().slice(0, 10), young: week.filter((v) => now - v.ts < MATURE).sort((a, b) => b.score - a.score) };

  // confronto per tipo: mediana dei punteggi (views su mediana della piattaforma) dei video usciti da almeno 3 giorni, i senza tipo in fondo
  const scored = all.filter((v) => now - v.ts >= MATURE).map((v) => ({ ...v, score: v.views / Math.max(1, med.get(v.platform)!) }));
  const types = [...new Set(scored.map((v) => v.tipo))].map((tipo) => { const vs = scored.filter((v) => v.tipo === tipo);
    return { tipo, videos: vs.length, score: +median(vs.map((v) => v.score)).toFixed(2) }; })
    .sort((a, b) => (a.tipo === null ? 1 : 0) - (b.tipo === null ? 1 : 0) || b.score - a.score);

  // prove A/B dal campo ab del calendario: per ogni variante i numeri del suo post, se è uscito (link nelle note)
  const igBy = new Map(igAll.filter((p) => p.cal).map((p) => [p.cal!, p])), tkBy = new Map(tkVideos.filter((p) => p.cal).map((p) => [p.cal!, p]));
  const abItems = x.calendar.filter((i) => i.ab?.prova);
  const ab = [...new Set(abItems.map((i) => i.ab!.prova))].map((prova) => {
    const mine = abItems.filter((i) => i.ab!.prova === prova);
    return { prova, corpi: [...new Set(mine.map((i) => i.ab!.corpo))].sort().map((corpo) => ({ corpo, varianti: mine.filter((i) => i.ab!.corpo === corpo)
      .sort((a, b) => (a.ab!.variante === "originale" ? -1 : 1) - (b.ab!.variante === "originale" ? -1 : 1))
      .map((i) => { const g = igBy.get(i.id), t = tkBy.get(i.id);
        return { variante: i.ab!.variante, id: i.id, date: i.date ?? "", time: i.time ?? "", status: i.status ?? "",
          ig: g ? { views: g.views, salti: g.salti } : null, tk: t ? { views: t.views, media_s: t.media_s } : null }; }) })) };
  });

  // andamento: 30 giorni di Roma per piattaforma, media mobile sui 7 giorni fino a quel giorno
  const days30 = Array.from({ length: 30 }, (_, i) => dayAdd(today, i - 29));
  const trend = [...daily].sort(([a], [b]) => a.localeCompare(b)).map(([platform, mp]) => {
    const v = days30.map((d) => mp.get(d) ?? 0);
    return { platform, days: days30.map((day, i) => ({ day, views: v[i], avg7: sum(v.slice(Math.max(0, i - 6), i + 1)) / 7 })) };
  });

  const firstDay30 = days30[0];
  const platformNames = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube" } as const;
  const traffic = summarize(x.hits, now).sessions.filter((p) => p.views && romeDay(p.first) >= firstDay30 && romeDay(p.first) <= today);
  const recentWatch = (rows: { ts: number; media_s: number | null }[]) => {
    const byDay = new Map<string, number[]>();
    for (const r of rows) {
      if (!Number.isFinite(r.ts) || r.media_s == null || !Number.isFinite(r.media_s) || r.media_s <= 0) continue;
      const day = romeDay(r.ts);
      if (day >= firstDay30 && day <= today) byDay.set(day, [...(byDay.get(day) ?? []), r.media_s]);
    }
    return byDay;
  };
  const watch = { instagram: recentWatch(igAll), tiktok: recentWatch(tkVideos), youtube: recentWatch((x.youtubeWatch?.posts ?? []).map((p) => ({
    ts: Date.parse(p.day + "T12:00:00Z"), media_s: p.seconds,
  }))) };
  const platforms = (Object.keys(platformNames) as (keyof typeof platformNames)[]).map((platform) => {
    const days = new Map(daily.get(platform) ?? []);
    const directDays = [...days.keys()].sort(), directLastDay = directDays.at(-1);
    const history = platform === "instagram" ? (x.igHistory ?? []) : [];
    for (const [day, value] of instagramGains(history)) {
      if (!directLastDay || day > directLastDay) days.set(day, value);
    }
    const postsByDay = watch[platform], watched = [...postsByDay.values()].flat();
    const watchSeries = days30.map((day, i) => {
      const current = postsByDay.get(day) ?? [];
      const recent = days30.slice(Math.max(0, i - 6), i + 1).flatMap((date) => postsByDay.get(date) ?? []);
      return { day, seconds: current.length ? sum(current) / current.length : null, sample: current.length,
        avg7: recent.length >= 2 ? sum(recent) / recent.length : null };
    });
    const series = days30.map((day) => {
      if (!days?.has(day)) return { day, views: null, avg7: null };
      const last = Array.from({ length: 7 }, (_, i) => days.get(dayAdd(day, -i))).filter((v): v is number => v !== undefined);
      return { day, views: days.get(day)!, avg7: last.length >= 2 ? sum(last) / last.length : null };
    });
    const readings = x.social.filter((r) => (D1_PLATFORM[r.platform] ?? r.platform) === platform);
    const dates = readings.map((r) => r.ts);
    const unique = new Map<string, SocialRow>();
    for (const r of readings) if (!unique.has(r.item) || unique.get(r.item)!.ts < r.ts) unique.set(r.item, r);
    const lastRead = dates.length ? Math.max(...dates) : null;
    const likes = platform === "youtube" || !lastRead ? null : sum([...unique.values()].filter((r) => romeDay(r.ts) === romeDay(lastRead)).map((r) => r.likes));
    const baselineAt = platform === "instagram" ? (metricoolInstagram(x.metricool)?.at ?? null) : null;
    return { platform, series, views30: series.some((v) => v.views != null) ? sum(series.map((v) => v.views ?? 0)) : null,
      websiteVisits: traffic.filter((p) => srcName(p.from.toLowerCase()) === platformNames[platform]).length,
      watchSeconds: watched.length ? sum(watched) / watched.length : null, watchSample: watched.length, watchSeries, watchWindow: platform === "youtube" && x.youtubeWatch ? { from: x.youtubeWatch.from, through: x.youtubeWatch.through, ...(x.youtubeWatch.source === "youtube-analytics" ? { source: "youtube-analytics" } : {}) } : null, lastRead,
      baselineAt, plottedThrough: [...days.keys()].sort().at(-1) ?? null, likes, audience: x.audience?.[platform] ?? null };
  });
  return {
    read: { metricool: m?.letto ?? null, social: x.social.length ? Math.max(...x.social.map((r) => r.ts)) : null },
    goal, funnel: { today: funnel(inToday, (d) => d === today), week: funnel(inWeek, (d) => d >= weekFrom) },
    instagram: { line: SKIP_LINE, points: igPoints, pending: igAll.length - igPoints.length, hist },
    tiktok: { videos: tkVideos, countries, watchLine: WATCH_LINE },
    byType: types, ab,
    youtube: { videos: ytVideos },
    ranking, trend, platforms,
  };
}
