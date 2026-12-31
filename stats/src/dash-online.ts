// Dashboard online (dal 28/11/2026): la pagina di casa dell'owner (~/LinerFM-Social/review/index.html, copiata in
// src/dash/page.ts da scripts/copy-dash-page.mjs) servita a /dashboard, dietro lo stesso cancello della vecchia.
//   /dashboard            la pagina (le vecchie schede restano a /dashboard?tab=...)
//   /dashboard/api/*      le stesse risposte di review/server.py: dati del Mac da dash_snapshot, numeri calcolati qui
//   /dashboard/f/<file>   anteprime dei video e copertine dal KV MEDIA_KV, mai pubbliche, a pezzi per Safari
//   /dashboard/sync/*     solo per review/push.py, con DASH_SYNC_SECRET: spinta dei dati, righe nuove, video
// Le scritture dal telefono (voti, decisioni, scelte) vanno in dash_actions già nel formato di feedback.jsonl;
// push.py le copia in feedback.jsonl. Spostare una data è una richiesta: push.py la applica a calendar.json (con
// backup, come la pagina di casa) e intanto la pagina online la mostra già. Mandare su Discord resta sul Mac.
import { dashAccess, passwordRequired, DAY, type Env as DashEnv, type AccessRow, type Row } from "./dashboard";
import { cachedJson, loadGithub, readDevices, readLedger, readOrders, type GhRelease, type SocialRow } from "./admin";
import { stripeCashFlow, stripeVerifiedSalesNet, type StripeSaleReceipt } from "./stripe-finance";
import { STRIPE_SALES_SQL, stripeSaleTimes, stripeCheckoutGross, stripeAccountBalance, grossByCurrency, type GrossAmount } from "./stripe-sales";
import { dashData, type FirstRunRow, type SocialFiles } from "./dash-data";
import { readCheckoutFunnel } from "./checkout-funnel";
import { metricoolInstagram, recordInstagram, type IgReading } from "./social-snapshots";
import { PAGE } from "./dash/page";
import { todayData } from "./dash-today";
import { saveWallet, walletData } from "./dash-wallet";

export interface Env extends DashEnv { DASH_SYNC_SECRET?: string; MEDIA_KV?: KVNamespace; DASH_MEDIA_CAP?: string; DASH_TEST_WRITES?: string; DASH_STRIPE_READ_KEY?: string }

type J = Record<string, unknown>;
const OPEN = ["pronto", "da creare", "bloccato", "da rifare"];
const PIECES = ["ids", "items", "montaggio", "unlinked", "published", "decisions", "feedback", "local", "discord", "audio", "social", "stripe-gross-snapshot", "contests"] as const;
const SETTABLE = ["pronto", "saltato", "da rifare", "pubblicato"];
// KV gratis: 1 GB, 25 MB per valore, 1.000 scritture e 1.000 list al giorno. Chiavi "f:<percorso>" più "manifest"
// ({percorso: byte}), così l'elenco costa una lettura e non una list. push.py carica solo i file nuovi o cambiati.
const MEDIA_CAP = 300_000_000;
const MEDIA_MAX_FILE = 25_000_000;
const MANIFEST = "manifest";
// le copertine dei post (log/covers/<id>.jpg, dal giro Metricool) sono le sole cose di log/ che vanno online
const MEDIA_KEY = /^(?:(queue|montaggio)\/(?:[^/]+\/)*[^/]+\.(mp4|jpg|jpeg|png)|log\/covers\/[^/]+\.(jpg))$/;
const TYPES: Record<string, string> = { mp4: "video/mp4", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

const json = (v: unknown, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const err = (msg: string, status = 400) => json({ error: msg }, status);

/** fid e ts di una riga di feedback.jsonl, come App._append di server.py: ora di Roma con l'offset. */
export function romeStamp(ms: number, hex: string): { fid: string; ts: string } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23", timeZoneName: "longOffset",
  }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const off = p.timeZoneName === "GMT" ? "+00:00" : p.timeZoneName.slice(3);
  return { fid: `${p.year}${p.month}${p.day}-${p.hour}${p.minute}${p.second}-${hex}`, ts: `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${off}` };
}
const romeNow = (ms: number) => { const t = romeStamp(ms, "").ts; return `${t.slice(0, 10)} ${t.slice(11, 16)}`; };
const hex4 = () => [...crypto.getRandomValues(new Uint8Array(2))].map((b) => b.toString(16).padStart(2, "0")).join("");

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const syncAllowed = (req: Request, env: Env) =>
  !!env.DASH_SYNC_SECRET && env.DASH_SYNC_SECRET.length >= 32 && sameText(req.headers.get("Authorization") ?? "", "Bearer " + env.DASH_SYNC_SECRET);

// ── dati del Mac ─────────────────────────────────────────────────────────────
async function piece<T>(env: Env, name: string, fallback: T): Promise<T> {
  try {
    const r = await env.DB.prepare("SELECT json FROM dash_snapshot WHERE name = ?").bind(name).first<{ json: string }>();
    return r ? (JSON.parse(r.json) as T) : fallback;
  } catch { return fallback; }
}
async function pendingRows(env: Env): Promise<J[]> {
  try {
    // solo le non confermate: una confermata è già in feedback.jsonl, o il Mac non l'ha scritta (data già così, o rifiutata)
    const { results } = await env.DB.prepare("SELECT row FROM dash_actions WHERE synced = 0 ORDER BY ts").all<{ row: string }>();
    return (results ?? []).map((r) => JSON.parse(r.row) as J);
  } catch { return []; }
}
/** Le righe di feedback.jsonl spinte dal Mac più quelle fatte online e non ancora arrivate là (per fid). */
async function feedbackRows(env: Env): Promise<J[]> {
  const rows = await piece<J[]>(env, "feedback", []);
  const seen = new Set(rows.map((r) => r.fid).filter(Boolean));
  return [...rows, ...(await pendingRows(env)).filter((r) => !seen.has(r.fid))];
}
// come App.feedback_list e App.decisions di server.py
function feedbackList(rows: J[]): J[] {
  const acks = new Map<unknown, J[]>();
  for (const r of rows) if (r.kind === "ack") acks.set(r.ref, [...(acks.get(r.ref) ?? []), r]);
  return rows.filter((r) => r.kind !== "ack").map((r) => ({ ...r, acks: acks.get(r.fid) ?? [] })).reverse();
}
// sull'anteprima (DASH_TEST_WRITES) le righe di prova contano, o una scelta fatta lì sembrerebbe persa
function decisionsOf(list: J[], rows: J[], withTest = false): J[] {
  const last = new Map<unknown, J>();
  for (const r of rows) if (r.kind === "decision" && (withTest || !r.test)) last.set(r.decision, { fid: r.fid, ts: r.ts, choice: r.choice, note: r.note });
  return list.map((d) => ({ ...d, decided: last.get(d.id) ?? null }));
}
/** Le voci spinte dal Mac con sopra le date spostate online e non ancora applicate dal Mac. */
async function itemsNow(env: Env): Promise<J[]> {
  const moved = new Map<unknown, J>();
  for (const r of await pendingRows(env)) if (r.kind === "schedule") moved.set(r.item, r.after as J);
  return (await piece<J[]>(env, "items", [])).map((i) => (moved.has(i.id) ? { ...i, ...moved.get(i.id) } : i));
}
const reviewCutoff = (env: Env, name: string) => env.DB.prepare("SELECT ts FROM dash_snapshot WHERE name = ?")
  .bind(name).first<{ ts: number }>().then((r) => r ? Math.floor(r.ts / 1000) * 1000 : Infinity).catch(() => Infinity);

function newReviews(rows: J[], cutoff: number, withTest: boolean): Map<string, J> {
  const out = new Map<string, J>();
  for (const r of rows) {
    if (r.kind !== "review" || (!withTest && r.test) || typeof r.file !== "string" ||
      !(r.vote != null || r.good || r.bad || r.todo)) continue;
    const t = Date.parse(String(r.ts));
    if (!Number.isFinite(t) || t < cutoff || t < Number(out.get(r.file)?.t ?? 0) * 1000) continue;
    out.set(r.file, { t: t / 1000, ts: r.ts, vote: r.vote, good: r.good, bad: r.bad, todo: r.todo, file: r.file });
  }
  return out;
}

function applyItemReviews(items: J[], reviews: Map<string, J>): J[] {
  return items.map((i) => {
    if (!i.to_review || i.reviewed) return i;
    const files = [i.video, i.fonte, ...(Array.isArray(i.slides) ? i.slides : [])];
    const review = files.flatMap((f) => typeof f === "string" && reviews.has(f) ? [reviews.get(f)!] : [])
      .sort((a, b) => Number(b.t) - Number(a.t))[0];
    return review ? { ...i, reviewed: review, to_review: false } : i;
  });
}
function applyEditReviews(edits: J[], reviews: Map<string, J>): J[] {
  return edits.map((g) => {
    const changed = (g.variants as string[] ?? []).flatMap((f) =>
      reviews.has(f) && Number(reviews.get(f)?.t) >= Number(g.mtime ?? 0) ? [[f, reviews.get(f)]] : []);
    return changed.length ? { ...g, reviewed: { ...(g.reviewed as J ?? {}), ...Object.fromEntries(changed) } } : g;
  });
}

function pendingEdits(groups: J[], now: number): number {
  const hook = /\/reel-(k\d+)-(.+?)-hook-(.+?)(?:-v(\d+))?\.mp4$/;
  let count = 0;
  for (const g of groups) {
    if (Number(g.mtime) < now / 1000 - 7 * 86400) continue;
    const latest = new Map<string, [number, string]>(), plain: string[] = [];
    for (const file of g.variants as string[] ?? []) {
      const match = hook.exec(file);
      if (!match) { plain.push(file); continue; }
      const key = match[1] + "|" + match[3], v = Number(match[4] ?? 0);
      if (!latest.has(key) || v >= latest.get(key)![0]) latest.set(key, [v, file]);
    }
    const reviewed = g.reviewed as J ?? {};
    if (plain.length && !reviewed[plain.includes(String(g.latest)) ? String(g.latest) : plain.at(-1)!]) count++;
    for (const [, file] of latest.values()) if (!reviewed[file]) count++;
  }
  return count;
}

async function reviewQueue(env: Env, rowsPromise = feedbackRows(env)) {
  const [items, edits, rows, itemDate, editDate] = await Promise.all([
    itemsNow(env), piece<J[]>(env, "unlinked", []), rowsPromise, reviewCutoff(env, "items"), reviewCutoff(env, "unlinked"),
  ]);
  const withTest = env.DASH_TEST_WRITES === "1";
  return { items: applyItemReviews(items, newReviews(rows, itemDate, withTest)),
    edits: applyEditReviews(edits, newReviews(rows, editDate, withTest)) };
}
function itemsOf(all: J[], statuses: string[], now: number): J[] {
  const stamp = romeNow(now);
  return all.filter((i) => statuses.includes(String(i.status)))
    .map((i): J => ({ ...i, overdue: i.status === "pronto" && !!i.date && `${i.date} ${i.time || "00:00"}` < stamp }))
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || String(a.date || "9999").localeCompare(String(b.date || "9999")) || String(a.time || "").localeCompare(String(b.time || "")));
}
/** File che si possono votare: quelli che la pagina mostra (video delle voci, varianti, montaggi nuovi). */
function knownFiles(items: J[], unlinked: J[], montaggio: J[]): Set<string> {
  const s = new Set<string>();
  for (const g of montaggio) for (const v of (g.variants as string[]) ?? []) s.add(v);
  for (const i of items) { if (i.video) s.add(String(i.video)); for (const v of (i.variants as string[]) ?? []) s.add(v);
    for (const f of (i.slides as string[]) ?? []) s.add(f); }
  for (const g of unlinked) for (const v of (g.variants as string[]) ?? []) s.add(v);
  return s;
}

// ── numeri: le schede della vecchia dashboard, calcolate qui (al massimo ogni 5 minuti) ──
async function numbers(env: Env, now: number, force: boolean, fetchImpl: typeof fetch) {
  const since = now - 30 * DAY;
  const load = async () => {
    const all = <T>(sql: string, ...b: unknown[]) => env.DB.prepare(sql).bind(...b).all<T>().then((r) => r.results ?? []);
    const [hits, access, devices, social, ledger, orders, stripeRows, gh, firstRun, checkoutFunnel] = await Promise.all([
      all<Row>("SELECT ts, kind, ref, src, arch, sid, country FROM hits WHERE ts > ? ORDER BY ts", since),
      all<AccessRow>("SELECT rowid AS id, ts, kind, outcome, reason, device, key, country, os FROM access WHERE ts > ? AND rowid NOT IN (SELECT id FROM dismissed) ORDER BY ts", since),
      readDevices(env.DB),
      all<SocialRow>("SELECT ts, platform, item, title, views, likes, comments FROM social WHERE ts > ? ORDER BY ts", now - 60 * DAY).catch(() => [] as SocialRow[]),
      readLedger(env.TRIAL_LEDGER),
      readOrders(fetchImpl, env.LS_API_KEY, env.LS_STORE_ID ?? "406309"),
      all<{ created_at: number; sale_ref: string }>(STRIPE_SALES_SQL).catch(() => null),
      cachedJson<GhRelease[]>(env.DB, "github-releases", now, 30 * 60_000, () => loadGithub(fetchImpl)),
      all<FirstRunRow>("SELECT device, step, secs, ts, os, country FROM first_run WHERE ts > ? ORDER BY ts", since).catch(() => [] as FirstRunRow[]),
      readCheckoutFunnel(env.DB, now),
    ]);
    let stripeSales: number[] | null = null;
    try { if (stripeRows !== null) stripeSales = stripeSaleTimes(stripeRows); } catch { /* unreadable Stripe ledger */ }
    let stripeStatus = stripeSales === null ? "ledger-unavailable" : "ok";
    const receipts: StripeSaleReceipt[] = [];
    let matched = false;
    const [gross, stripeBalance] = await Promise.all([
      stripeSales === null ? null : stripeCheckoutGross(fetchImpl, env.DASH_STRIPE_READ_KEY, stripeRows,
        (reason) => { stripeStatus = reason; }, (rows) => { matched = true; receipts.push(...rows); }),
      stripeAccountBalance(fetchImpl, env.DASH_STRIPE_READ_KEY),
    ]);
    const [stripeNet, cashFlow] = await Promise.all([
      matched ? stripeVerifiedSalesNet(fetchImpl, env.DASH_STRIPE_READ_KEY, receipts) : null,
      stripeCashFlow(fetchImpl, env.DASH_STRIPE_READ_KEY, now, stripeBalance),
    ]);
    let stripeGross = gross;
    let stripeGrossAsOf: number | null = null;
    if (stripeGross === null && stripeSales?.length && !env.DASH_STRIPE_READ_KEY) {
      const reading = await piece<{ at?: number; count?: number; lastTs?: number; amounts?: GrossAmount[] } | null>(env, "stripe-gross-snapshot", null);
      if (reading && typeof reading.at === "number" && Number.isSafeInteger(reading.at) && now >= reading.at && now - reading.at < 7 * DAY &&
        reading.count === stripeSales.length && reading.lastTs === stripeSales.at(-1) && Array.isArray(reading.amounts) &&
        reading.amounts.length && reading.amounts.every((e) => e && typeof e.currency === "string" && Number.isSafeInteger(e.cents) && e.cents > 0)) {
        stripeGross = grossByCurrency(reading.amounts);
        if (stripeGross !== null) stripeGrossAsOf = reading.at;
      }
    }
    const socialFiles = await piece<SocialFiles | null>(env, "social", null);
    if (socialFiles) socialFiles.igHistory = await piece<IgReading[]>(env, "instagram-metricool-history", []);
    return { readAt: new Date(now).toISOString(), stripeStatus, dash: { ...dashData({ hits, access: access.map((r) => ({ ...r, os: r.os ?? "" })), devices, social, ledger, orders, stripeSales, stripeGross, stripeGrossAsOf, stripeBalance, stripeNet, stripeCashFlow: cashFlow, gh, firstRun, socialFiles }, now), checkoutFunnel } };
  };
  let data: Awaited<ReturnType<typeof load>> | null = null, error: string | null = null;
  try { data = await cachedJson(env.DB, "dash-numbers-v11", now, force ? 0 : 5 * 60_000, load); } catch (e) { error = String(e); }
  if (!data) error ??= "numbers not read";
  const discord = await piece<unknown>(env, "discord", { err: "not pushed from the Mac yet" });
  const at = data ? romeStamp(Date.parse(String(data.readAt)), "").ts : null;
  const payout = await piece<{ at?: number; day?: string; cents?: number; currency?: string; status?: string; usdPerEur?: number; fxDay?: string } | null>(env, "lemon-payout-reading", null);
  const recent = payout && typeof payout.at === "number" && payout.at <= now && now - payout.at < 7 * DAY &&
    typeof payout.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(payout.day) && !Number.isNaN(Date.parse(payout.day)) &&
    typeof payout.cents === "number" && Number.isSafeInteger(payout.cents) && payout.cents > 0 &&
    payout.currency === "USD" && payout.status === "pending" && typeof payout.usdPerEur === "number" &&
    Number.isFinite(payout.usdPerEur) && payout.usdPerEur > 0.1 && payout.usdPerEur < 10 &&
    typeof payout.fxDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(payout.fxDay) && !Number.isNaN(Date.parse(payout.fxDay)) ? payout : null;
  return { data: data && { ...data, discord }, at, err: error, loading: false, lemonPayout: recent };
}

// ── video nel KV ─────────────────────────────────────────────────────────────
const manifest = async (env: Env) => ((await env.MEDIA_KV!.get(MANIFEST, "json")) ?? {}) as Record<string, number>;
async function comparePreviews(env: Env) {
  if (!env.MEDIA_KV) return [];
  const [groups, files] = await Promise.all([piece<J[]>(env, "montaggio", []), manifest(env)]);
  return groups.flatMap((group) => {
    const variants = [...new Set((Array.isArray(group.variants) ? group.variants : []).filter(
      (file): file is string => typeof file === "string" && Object.hasOwn(files, file) && files[file] > 0,
    ))];
    return typeof group.dir === "string" && variants.length >= 2 ? [{ dir: group.dir, variants }] : [];
  });
}
async function serveMedia(req: Request, env: Env, key: string): Promise<Response> {
  if (!env.MEDIA_KV || !MEDIA_KEY.test(key) || key.split("/").includes("..")) return err("not found", 404);
  const buf = await env.MEDIA_KV.get("f:" + key, "arrayBuffer");
  if (!buf) return err("not found", 404);
  const size = buf.byteLength, type = TYPES[key.split(".").pop()!.toLowerCase()];
  const base = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("Range") ?? "");
  if (!m || (m[1] === "" && m[2] === "")) return new Response(buf, { headers: { ...base, "Content-Length": String(size) } });
  let start: number, end: number;
  if (m[1] === "") { start = Math.max(0, size - Number(m[2])); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  return new Response(buf.slice(start, end + 1), { status: 206, headers: { ...base, "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${size}` } });
}

// ── instradamento ────────────────────────────────────────────────────────────
/** null = non è una rotta della pagina nuova (ci pensa handleDashboard, le vecchie schede). */
export async function handleDashOnline(req: Request, env: Env, now: number, fetchImpl: typeof fetch = fetch): Promise<Response | null> {
  const url = new URL(req.url), path = url.pathname;
  if (path === "/dashboard" && !(req.method === "GET" && !url.searchParams.has("tab") && !url.searchParams.has("k"))) return null;
  if (path !== "/dashboard" && !path.startsWith("/dashboard/")) return null;

  if (path.startsWith("/dashboard/sync/")) {
    if (!syncAllowed(req, env)) return err("sync secret required", 401);
    return sync(req, env, path.slice("/dashboard/sync/".length));
  }
  if (!(await dashAccess(req, env))) return passwordRequired();

  if (path === "/dashboard") {
    // This online-only inbox link is added at the server boundary, rather than editing
    // the generated shared dashboard template that the Mac periodically overwrites.
    const marker = '<div class="grp">Business</div>';
    const link = '<a class="private-feedback-inbox-link" href="/dashboard/feedback-inbox"><svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>Website feedback</a>';
    const css = '<style>nav a.private-feedback-inbox-link{display:flex;align-items:center;gap:10px;width:100%;text-align:left;color:var(--dim);text-decoration:none;border-radius:8px;padding:8px 10px;font:inherit}nav a.private-feedback-inbox-link:hover{color:var(--text);background:var(--panel)}@media(max-width:760px){nav a.private-feedback-inbox-link{white-space:nowrap;min-height:44px;width:auto}nav a.private-feedback-inbox-link .ic{display:none}}</style>';
    const page = (PAGE.includes(marker) ? PAGE.replace(marker, marker + link) : PAGE.replace("</nav>", link + "</nav>")).replace("</head>", css + "</head>");
    return new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" } });
  }
  if (path.startsWith("/dashboard/f/")) return serveMedia(req, env, decodeURIComponent(path.slice("/dashboard/f/".length)));
  if (!path.startsWith("/dashboard/api/")) return err("not found", 404);
  const api = path.slice("/dashboard/api/".length);

  if (req.method === "POST") {
    // Basic auth e cookie viaggiano anche da altri siti: valgono solo le fetch JSON della pagina stessa
    if (!(req.headers.get("Content-Type") ?? "").startsWith("application/json")) return err("Content-Type: application/json required", 415);
    const same = req.headers.get("Sec-Fetch-Site") === "same-origin" || req.headers.get("Origin") === url.origin;
    if (!same) return err("forbidden", 403);
    if (api === "discord") return err("Sending to Discord works only on the Mac page.", 409);
    let b: J;
    try { b = (await req.json()) as J; } catch { return err("bad JSON"); }
    if (api === "wallet") {
      const own = await saveWallet(env, b ?? {}, now);
      return own ? json(own) : err("Amounts must be between 0 and 1,000,000 euros, goal above zero");
    }
    return write(env, api, b ?? {}, now);
  }
  if (req.method !== "GET") return err("not found", 404);
  switch (api) {
    case "items": {
      const st = url.searchParams.get("status")?.split(",") ?? OPEN;
      return json(itemsOf((await reviewQueue(env)).items, st, now));
    }
    case "unlinked": return json((await reviewQueue(env)).edits);
    case "published": return json(await piece(env, "published", []));
    case "contests": return json(await piece(env, "contests", []));  // contest e giveaway, come review/server.py (19/12)
    case "montaggio": return json((await comparePreviews(env)).map((g) => g.dir));
    case "variants": return json((await comparePreviews(env)).find((g) => g.dir === url.searchParams.get("dir"))?.variants ?? []);
    case "feedback": return json(feedbackList(await feedbackRows(env)));
    // come review/server.py App.has_audio: letto dal Mac con ffprobe sull'originale (l'anteprima tiene la stessa traccia)
    case "audio": { const m = await piece<Record<string, boolean | null>>(env, "audio", {});
      return json(Object.fromEntries(url.searchParams.getAll("f").slice(0, 200).map((f) => [f, m[f] ?? null]))); }
    case "decisions": return json(decisionsOf(await piece<J[]>(env, "decisions", []), await feedbackRows(env), env.DASH_TEST_WRITES === "1"));
    case "today": return json(await todayData(env, fetchImpl, now, url.searchParams.has("refresh"), url.searchParams.get("since")));
    case "wallet": return json(await walletData(env, fetchImpl, now, url.searchParams.has("refresh")));
    case "overview-history": {
      const reading = await numbers(env, now, url.searchParams.has("refresh"), fetchImpl);
      const dash = reading.data?.dash;
      if (!dash) return err("Historical metrics are unavailable", 503);
      const { paid, money, byProvider } = dash.overview.sales;
      const { stripeCashFlow: _salesOnly, ...overviewMoney } = money;
      return json({ sales: { paid, money: overviewMoney, byProvider }, activeComputers7: dash.users.active7,
        websiteDownloaders30: dash.overview.downloaders30 });
    }
    case "overview": {
      const rows = await feedbackRows(env), list = feedbackList(rows), withTest = env.DASH_TEST_WRITES === "1";
      const queue = await reviewQueue(env, Promise.resolve(rows));
      const open = itemsOf(queue.items, OPEN, now);
      const local = {
        ...(await piece<J>(env, "local", {})),
        overdue: open.filter((i) => i.overdue).length,
        to_review: open.filter((i) => i.to_review).length + pendingEdits(queue.edits, now),
        unread: list.filter((r) => r.kind === "review" && !(r.acks as J[]).length && (withTest || !r.test)).length,
        decisions_open: decisionsOf(await piece<J[]>(env, "decisions", []), rows, withTest).filter((d) => !d.decided).length,
        synced: await env.DB.prepare("SELECT MAX(ts) AS ts FROM dash_snapshot").first<{ ts: number | null }>().then((r) => r?.ts ?? null).catch(() => null),
      };
      if (url.searchParams.has("lite")) return json({ local });
      return json({ local, numbers: await numbers(env, now, url.searchParams.has("refresh"), fetchImpl) });
    }
    default: return err("not found", 404);
  }
}

// come App.feedback / decide / pick / schedule di server.py, validati sui dati spinti dal Mac
async function write(env: Env, api: string, b: J, now: number): Promise<Response> {
  let row: J;
  const test = env.DASH_TEST_WRITES === "1" || !!b.test;
  if (api === "feedback") {
    const items = await piece<J[]>(env, "items", []), ids = new Set(await piece<string[]>(env, "ids", []));
    const item = (b.item as string) || null, file = (b.file as string) || null;
    if (item !== null && !ids.has(item)) return err(`unknown item: ${item}`);
    if (file !== null && !knownFiles(items, await piece<J[]>(env, "unlinked", []), await piece<J[]>(env, "montaggio", [])).has(file)) return err(`file not on the page: ${file}`);
    if (item === null && file === null) return err("an item or a file is required");
    const vote = b.vote ?? null;
    if (vote !== null && ![1, 2, 3, 4, 5].includes(vote as number)) return err("vote from 1 to 5");
    const txt = Object.fromEntries(["good", "bad", "todo"].map((k) => [k, String(b[k] ?? "").trim()]));
    if (vote === null && !Object.values(txt).some(Boolean)) return err("a vote or a text is required");
    row = { kind: "review", item, file, vote, scale: "1-5", ...txt, test };
  } else if (api === "decision") {
    const d = (await piece<J[]>(env, "decisions", [])).find((x) => x.id === b.id);
    if (!d) return err(`unknown decision: ${String(b.id)}`);
    if (!((d.options as unknown[]) ?? []).includes(b.choice)) return err("choice not among the options");
    row = { kind: "decision", decision: d.id, choice: b.choice, note: String(b.note ?? "").trim(), test };
  } else if (api === "pick") {
    const dir = String(b.dir ?? ""), items = await piece<J[]>(env, "items", []);
    const owner = items.find((i) => i.montaggio && (dir === String(i.montaggio).replace(/\/$/, "") || dir.startsWith(String(i.montaggio).replace(/\/$/, "") + "/")));
    const v = new Set<string>(((await piece<J[]>(env, "montaggio", [])).find((g) => g.dir === dir)?.variants as string[]) ?? []);
    const winner = b.winner as string, out = (b.eliminated as string[]) ?? [];
    if (!v.size || !v.has(winner) || !out.length || out.includes(winner) || !out.every((x) => v.has(x))) return err("winner and eliminated must be different edits of the folder");
    row = { kind: "pick", dir, item: owner?.id ?? null, winner, eliminated: out, test };
  } else if (api === "schedule") {
    const date = String(b.date ?? ""), time = String(b.time ?? ""), status = b.status;
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return err("date YYYY-MM-DD");
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return err("time HH:MM");
    const it = (await itemsNow(env)).find((i) => i.id === b.id);
    if (!it) return err(`unknown item: ${String(b.id)}`);
    if (!SETTABLE.includes(status as string) && status !== it.status) return err(`status among ${SETTABLE.join(", ")}`);
    const before = { date: it.date ?? "", time: it.time ?? "", status: it.status }, after = { date, time, status };
    if (JSON.stringify(before) === JSON.stringify(after)) return json({ changed: false });
    row = { kind: "schedule", item: it.id, before, after, test };
  } else return err("not found", 404);
  const full = { ...romeStamp(now, hex4()), ...row };
  await env.DB.prepare("INSERT INTO dash_actions (fid, ts, row) VALUES (?, ?, ?)").bind(full.fid, now, JSON.stringify(full)).run();
  return json(api === "schedule" ? { changed: true, pending: true, row: full } : full);
}

async function sync(req: Request, env: Env, what: string): Promise<Response> {
  if (what === "snapshot" && req.method === "PUT") {
    let b: J;
    try { b = (await req.json()) as J; } catch { return err("bad JSON"); }
    const names = Object.keys(b ?? {});
    if (!names.length || names.some((n) => !(PIECES as readonly string[]).includes(n))) return err(`pieces: ${PIECES.join(", ")}`);
    const ts = Date.now();
    const pending = names.map((n) => env.DB.prepare("INSERT OR REPLACE INTO dash_snapshot (name, ts, json) VALUES (?, ?, ?)").bind(n, ts, JSON.stringify(b[n])));
    const reading = metricoolInstagram((b.social as SocialFiles | undefined)?.metricool);
    if (reading) {
      const history = await piece<IgReading[]>(env, "instagram-metricool-history", []);
      const next = recordInstagram(history, reading);
      if (next !== history) pending.push(env.DB.prepare("INSERT OR REPLACE INTO dash_snapshot (name, ts, json) VALUES (?, ?, ?)").bind("instagram-metricool-history", ts, JSON.stringify(next)));
    }
    await env.DB.batch(pending);
    return json({ ok: true, pieces: names });
  }
  if (what === "actions" && req.method === "GET") {
    const { results } = await env.DB.prepare("SELECT fid, row FROM dash_actions WHERE synced = 0 ORDER BY ts").all<{ fid: string; row: string }>();
    return json((results ?? []).map((r) => ({ fid: r.fid, row: JSON.parse(r.row) })));
  }
  if (what === "ack" && req.method === "POST") {
    const fids = (((await req.json().catch(() => ({}))) as J).fids as unknown[]) ?? [];
    const ok = fids.filter((f): f is string => typeof f === "string");
    if (ok.length) await env.DB.batch(ok.map((f) => env.DB.prepare("UPDATE dash_actions SET synced = 1 WHERE fid = ?").bind(f)));
    return json({ ok: true, acked: ok.length });
  }
  if (what === "media" && req.method === "GET") {
    if (!env.MEDIA_KV) return err("KV not bound", 503);
    return json(Object.entries(await manifest(env)).map(([key, size]) => ({ key, size })));
  }
  if (what.startsWith("media/")) {
    const key = decodeURIComponent(what.slice("media/".length));
    if (!MEDIA_KEY.test(key) || key.split("/").includes("..")) return err("key must be a video or image under queue/ or montaggio/");
    if (!env.MEDIA_KV) return err("KV not bound", 503);
    const man = await manifest(env);
    if (req.method === "DELETE") {
      await env.MEDIA_KV.delete("f:" + key); delete man[key];
      await env.MEDIA_KV.put(MANIFEST, JSON.stringify(man));
      return json({ ok: true });
    }
    if (req.method !== "PUT") return err("not found", 404);
    const body = await req.arrayBuffer();
    if (body.byteLength > MEDIA_MAX_FILE) return err("file too large for one KV value (25 MB)", 413);
    const cap = Number(env.DASH_MEDIA_CAP) || MEDIA_CAP;
    const used = Object.entries(man).filter(([k]) => k !== key).reduce((n, [, v]) => n + v, 0);
    if (used + body.byteLength > cap) return err(`media would go over ${cap} bytes`, 507);
    await env.MEDIA_KV.put("f:" + key, body);
    man[key] = body.byteLength;
    await env.MEDIA_KV.put(MANIFEST, JSON.stringify(man));
    return json({ ok: true, key, size: body.byteLength });
  }
  return err("not found", 404);
}
