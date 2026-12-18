// Schede del pannello admin oltre alla Panoramica: Utenti, Attività, Download, Vendite, Sicurezza.
// Stesso accesso della dashboard (link segreto o password), stesso guscio grafico (shell).
import {
  C, BRAND, DAY, osSplit, osByDevice, esc, rome, ago, countryName, flag, money, icon, eventLine, reasonText, dayOf, archName, clicksText, personFeed, prettySource,
  type AccessRow, type Session,
} from "./dashboard";

const TRIAL_DAYS = 5;
const HASH = /^[0-9a-f]{64}$/;

// ── Dati ──────────────────────────────────────────────────────────────────────
export interface LedgerEntry { hash: string; started_at: number }

/** Scheda di un computer (tabella devices, migrations/0005_devices.sql), scritta dal worker licenze. */
export interface DeviceRow {
  device: string; first_ts: number; last_ts: number; checks: number; state: string; trial_day: number | null; key: string; country: string;
  os: string; os_version: string; arch: string; locale: string; app_version: string; players: string; launches: number;
  app_first_seen: number; discord_id: string; discord_name: string;
}

/** Le schede dei computer; prima della migrazione 0005 una lista vuota, e la pagina resta quella di prima. */
export async function readDevices(db: D1Database): Promise<DeviceRow[]> {
  try { return (await db.prepare("SELECT * FROM devices ORDER BY last_ts DESC LIMIT 1000").all<DeviceRow>()).results ?? []; } catch { return []; }
}

export interface User {
  device: string; os: string; state: "trial" | "expired" | "license"; key: string; daysLeft: number; activeDays: number;
  country: string; firstSeen: number; lastSeen: number; started: number;
  /** Dalla scheda in devices (vuoti per i computer che non hanno un'app 1.2.8 o per un D1 senza la 0005). */
  discordName: string; discordId: string; appVersion: string; osVersion: string; arch: string; locale: string;
  players: string; launches: number; checks: number; trialDay: number;
}

/** Una riga per computer: il registro delle prove (da sempre), il registro accessi (dal 17/10) e le schede di devices (dalla 1.2.8). */
export function summarizeUsers(ledger: LedgerEntry[], access: AccessRow[], now: number, devices: DeviceRow[] = []): User[] {
  const users = new Map<string, User & { days: Set<string>; lastTrial: string; real: boolean }>();
  const get = (device: string) => {
    let u = users.get(device);
    if (!u) {
      u = { device, os: "", state: "trial", key: "", daysLeft: 0, activeDays: 0, country: "", firstSeen: 0, lastSeen: 0, started: 0,
        discordName: "", discordId: "", appVersion: "", osVersion: "", arch: "", locale: "", players: "", launches: 0, checks: 0, trialDay: 0,
        days: new Set(), lastTrial: "", real: false };
      users.set(device, u);
    }
    return u;
  };
  for (const l of ledger) {
    if (!HASH.test(l.hash)) continue; // probe-diag, testdevice… non sono Mac
    const u = get(l.hash.slice(0, 8));
    u.started = l.started_at * 1000; u.real = true;
    u.firstSeen = u.firstSeen ? Math.min(u.firstSeen, u.started) : u.started;
    u.lastSeen = Math.max(u.lastSeen, u.started);
  }
  for (const r of access) {
    if (!r.device || r.outcome === "refused") continue; // un rifiuto non è un utente
    if (r.kind === "sale" || r.kind === "refund") continue;
    const u = get(r.device);
    u.real = true;
    u.firstSeen = u.firstSeen ? Math.min(u.firstSeen, r.ts) : r.ts;
    u.lastSeen = Math.max(u.lastSeen, r.ts);
    u.days.add(dayOf(r.ts));
    if (r.country) u.country = r.country;
    if ((r.kind === "validate" || r.kind === "activate") && r.outcome === "ok" && r.key) u.key = r.key;
    if (r.kind === "trial") u.lastTrial = r.outcome;
    if (r.os) u.os = r.os;
  }
  for (const d of devices) {
    if (!d.device) continue;
    const u = get(d.device);
    u.real = true;
    u.firstSeen = u.firstSeen ? Math.min(u.firstSeen, d.first_ts) : d.first_ts;
    u.lastSeen = Math.max(u.lastSeen, d.last_ts);
    if (d.country && !u.country) u.country = d.country;
    if (d.os && !u.os) u.os = d.os;
    if (d.key && (d.state === "validate:ok" || d.state === "activate:ok")) u.key = u.key || d.key;
    if (d.state === "trial:expired") u.lastTrial = "expired";
    Object.assign(u, {
      discordName: d.discord_name ?? "", discordId: d.discord_id ?? "", appVersion: d.app_version ?? "", osVersion: d.os_version ?? "",
      arch: d.arch ?? "", locale: d.locale ?? "", players: d.players ?? "", launches: d.launches ?? 0, checks: d.checks ?? 0, trialDay: d.trial_day ?? 0,
    });
  }
  return [...users.values()].filter((u) => u.real).map((u) => {
    const ends = u.started + TRIAL_DAYS * DAY;
    const state: User["state"] = u.key ? "license"
      : u.started ? (now < ends ? "trial" : "expired")
      : u.lastTrial === "expired" ? "expired" : "trial";
    const { days, lastTrial, real, ...rest } = u;
    return { ...rest, state, daysLeft: state === "trial" && u.started ? Math.ceil((ends - now) / DAY) : 0, activeDays: days.size };
  }).sort((a, b) => b.lastSeen - a.lastSeen);
}

/** Mac distinti al giorno (qualsiasi accesso riuscito) e nuove prove, ultimi 30 giorni. */
export function activeByDay(access: AccessRow[], now: number) {
  const days = Array.from({ length: 30 }, (_, i) => ({ day: dayOf(now - (29 - i) * DAY), active: 0, newTrials: 0 }));
  const by = new Map(days.map((d) => [d.day, { d, macs: new Set<string>() }]));
  for (const r of access) {
    const slot = by.get(dayOf(r.ts));
    if (!slot || r.outcome === "refused" || !r.device) continue;
    slot.macs.add(r.device);
    if (r.kind === "trial" && r.outcome === "new") slot.d.newTrials++;
  }
  for (const { d, macs } of by.values()) d.active = macs.size;
  return days;
}

export interface GhRelease { tag_name: string; published_at: string; assets: { name: string; download_count: number }[] }
/** Per release: installazioni nuove (DMG), installer Windows (-setup.exe: anche gli aggiornamenti Windows, latest.json punta lì),
 *  aggiornamenti Mac scaricati (.app.tar.gz), controlli dell'updater (latest.json). */
export function githubReleases(list: GhRelease[]) {
  const n = (r: GhRelease, re: RegExp) => r.assets.filter((a) => re.test(a.name)).reduce((s, a) => s + a.download_count, 0);
  return list.map((r) => ({
    tag: r.tag_name, date: (r.published_at ?? "").slice(0, 10),
    dmgArm: n(r, /aarch64\.dmg$/), dmgIntel: n(r, /x64\.dmg$/), win: n(r, /-setup\.exe$/), updates: n(r, /\.app\.tar\.gz$/), checks: n(r, /^latest\.json$/),
  }));
}

/** Copia in D1 (tabella cache) di una risposta esterna: GitHub limita le chiamate che arrivano da Cloudflare. */
export async function cachedJson<T>(db: D1Database, key: string, now: number, maxAgeMs: number, load: () => Promise<T>): Promise<T | null> {
  let row: { ts: number; value: string } | null = null;
  try { row = await db.prepare("SELECT ts, value FROM cache WHERE k = ?").bind(key).first<{ ts: number; value: string }>(); } catch { /* tabella assente */ }
  if (row && now - row.ts < maxAgeMs) return JSON.parse(row.value) as T;
  try {
    const fresh = await load();
    try { await db.prepare("INSERT OR REPLACE INTO cache (k, ts, value) VALUES (?, ?, ?)").bind(key, now, JSON.stringify(fresh)).run(); } catch { /* la copia è facoltativa */ }
    return fresh;
  } catch {
    return row ? (JSON.parse(row.value) as T) : null;
  }
}

export async function loadGithub(fetchImpl: typeof fetch): Promise<GhRelease[]> {
  const r = await fetchImpl("https://api.github.com/repos/WhoIsMars/linerfm-releases/releases?per_page=15", { headers: { "User-Agent": "linerfm-site-stats", Accept: "application/vnd.github+json" } });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return (await r.json()) as GhRelease[];
}

export async function readLedger(kv: KVNamespace | undefined): Promise<LedgerEntry[]> {
  if (!kv) return [];
  try {
    const { keys } = await kv.list({ limit: 1000 });
    const real = keys.map((k) => k.name).filter((k) => HASH.test(k)).slice(0, 500);
    const values = await Promise.all(real.map((k) => kv.get(k)));
    return real.map((hash, i) => { try { return { hash, started_at: Number(JSON.parse(values[i] ?? "{}").started_at) || 0 }; } catch { return { hash, started_at: 0 }; } });
  } catch { return []; }
}

export const maskEmail = (e: string) => { const [u, d] = String(e).split("@"); return d ? `${u.slice(0, 1)}••••@${d}` : "••••"; };

export interface Order { ts: number; number: number; cents: number; tax?: number; rate?: number; discount: number; currency: string; email: string; state: "pagato" | "rimborsato" | "regalato" }
export async function readOrders(fetchImpl: typeof fetch, apiKey: string | undefined, storeId: string): Promise<Order[] | null> {
  if (!apiKey) return null;
  try {
    const out: Order[] = [];
    for (let n = 1, last = 1; n <= last && n <= 10; n++) {
      const r = await fetchImpl(`https://api.lemonsqueezy.com/v1/orders?filter[store_id]=${storeId}&page[number]=${n}&page[size]=100`,
        { headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/vnd.api+json" } });
      if (!r.ok) return null;
      const body = (await r.json()) as { data?: { attributes: Record<string, any> }[]; meta?: { page?: { lastPage?: number } } };
      last = body.meta?.page?.lastPage ?? 1;
      for (const { attributes: a } of body.data ?? []) {
        if (a.test_mode) continue;
        out.push({ ts: Date.parse(a.created_at), number: a.order_number, cents: a.total, tax: a.tax ?? 0, rate: Number(a.currency_rate) || 0, discount: a.discount_total ?? 0, currency: a.currency,
          email: a.user_email ?? "", state: a.refunded ? "rimborsato" : a.total > 0 ? "pagato" : "regalato" });  // email intera: chi la mostra sta dietro la password (owner, 28/11)
      }
    }
    return out.sort((a, b) => b.ts - a.ts);
  } catch { return null; }
}

// ── Pezzi grafici ─────────────────────────────────────────────────────────────
export const TABS: [string, string][] = [["panoramica", "Panoramica"], ["eventi", "Eventi"], ["utenti", "Utenti"], ["attivita", "Attività"], ["download", "Download"], ["social", "Social"], ["vendite", "Vendite"], ["sicurezza", "Sicurezza"]];
export const navHtml = (active: string) =>
  `<nav class="nav" aria-label="Sezioni">${TABS.map(([k, label]) => `<a href="/dashboard${k === "panoramica" ? "" : `?tab=${k}`}"${k === active ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>`;

function kpi(color: string, ic: string, label: string, value: string | number, foot = "", why = ""): string {
  return `<article class="tile" style="--c:${color};min-height:118px"><header><span class="ico">${icon(ic)}</span>${esc(label)}</header><b class="num" data-n="${typeof value === "number" ? value : ""}">${esc(value)}</b>${foot || why ? `<footer>${esc(foot)}${why ? `<small class="why">${esc(why)}</small>` : ""}</footer>` : ""}</article>`;
}
const card = (span: string, title: string, sub: string, inner: string) => `<section class="card ${span}"><h2>${esc(title)}${sub ? ` <small>${esc(sub)}</small>` : ""}</h2>${inner}</section>`;
const empty = (text: string) => `<p class="muted">${esc(text)}</p>`;

function bars30(values: number[], days: string[], color: string, marks: number[] = [], unit = ""): string {
  const max = Math.max(1, ...values);
  return `<div class="chart">${values.map((v, i) => `<div class="col"><div class="stack" style="height:${Math.round((v / max) * 100)}%"><i class="v" style="background:${color}"></i>${marks[i] ? `<i class="d" style="height:${Math.round((marks[i] / Math.max(1, v)) * 100)}%;background:${C.orange}"></i>` : ""}</div><em>${esc(days[i].slice(8))}/${esc(days[i].slice(5, 7))}<br>${v} ${esc(unit)}${marks[i] ? `, ${marks[i]} nuove prove` : ""}</em>${i % 7 === 2 || i === values.length - 1 ? `<span>${esc(days[i].slice(8))}/${esc(days[i].slice(5, 7))}</span>` : ""}</div>`).join("")}</div>`;
}

// funzione e non costante: i colori arrivano da dashboard.ts, che importa questo file (import circolare)
const stateOf = (st: User["state"]): [string, string] => ({ trial: ["In prova", C.orange], expired: ["Prova finita", C.gray], license: ["Licenza", C.green] } as Record<User["state"], [string, string]>)[st];

// ── Schede ────────────────────────────────────────────────────────────────────
const PLAYER_NAME: Record<string, string> = {
  spotify: "Spotify", "apple-music": "Apple Music", youtube: "YouTube Music", "linerfm-player": "Player LinerFM", soundcloud: "SoundCloud",
};
const playersText = (p: string) => p.split(",").filter(Boolean).map((k) => PLAYER_NAME[k] ?? k).join(", ");
/** "macOS 26.1 · Apple Silicon", come la scheda Discord del worker (devices.ts systemText). */
export function systemText(os: string, osVersion: string, arch: string): string {
  const name = os === "macos" ? "macOS" : os === "windows" ? "Windows" : "";
  const chip = arch === "aarch64" ? (os === "windows" ? "ARM" : "Apple Silicon") : arch === "x86_64" ? (os === "windows" ? "x64" : "Intel") : "";
  return [[name, osVersion].filter(Boolean).join(" "), chip].filter(Boolean).join(" · ");
}

export function tabUsers(users: User[], now: number): string {
  const n = (st: User["state"]) => users.filter((u) => u.state === st).length;
  const active7 = users.filter((u) => now - u.lastSeen < 7 * DAY).length;
  const system = (os: string) => (os === "macos" ? "Mac" : os === "windows" ? "Windows" : "");
  const unknown = '<span class="muted">non noto</span>';
  const rows = users.map((u) => {
    const [label, color] = stateOf(u.state);
    const trial = u.state === "license" ? "" : u.state === "trial" ? (u.trialDay ? `giorno ${u.trialDay} di ${TRIAL_DAYS}` : u.daysLeft ? `${u.daysLeft} ${u.daysLeft === 1 ? "giorno" : "giorni"} rimasti` : "in corso") : u.started ? `finita il ${rome(u.started + TRIAL_DAYS * DAY).slice(0, 5)}` : "finita";
    // chi è: l'account Discord se la licenza è legata, se no paese e sistema
    const where = [u.country ? `${flag(u.country)} ${countryName(u.country)}` : "", system(u.os)].filter(Boolean).join(" · ");
    const person = u.discordName ? `<b>${esc(u.discordName)}</b>` : where ? esc(where) : unknown;
    const sys = systemText(u.os, u.osVersion, u.arch);
    return `<tr><td>${person}</td><td class="mono">${esc(u.device)}</td><td>${sys ? esc(sys) : unknown}</td><td>${u.appVersion ? esc(u.appVersion) : unknown}</td><td><span class="state" style="--c:${color}">${label}</span></td><td>${u.key ? `<span class="mono">····${esc(u.key)}</span>` : `<span class="muted">${esc(trial)}</span>`}</td><td>${u.players ? esc(playersText(u.players)) : unknown}</td><td>${esc(u.launches || "")}</td><td>${esc(u.activeDays || "")}</td><td>${esc(rome(u.firstSeen))}</td><td>${esc(ago(u.lastSeen, now))}</td><td>${u.locale ? esc(u.locale) : unknown}</td></tr>`;
  }).join("");
  return `<section class="kpis" style="margin-top:16px">${kpi(C.blue, "mac", "Computer in tutto", users.length, `${active7} attivi negli ultimi 7 giorni`, osSplit(users.map((u) => u.os)))}${kpi(C.orange, "mac", "In prova", n("trial"))}${kpi(C.gray, "mac", "Prova finita, senza licenza", n("expired"))}${kpi(C.green, "key", "Con licenza", n("license"))}</section>
<div class="grid">${card("s12", "Tutti i computer", "dal più recente", users.length ? `<div class="scroll"><table class="table"><thead><tr><th>Persona</th><th>Computer</th><th>Sistema</th><th>App</th><th>Stato</th><th>Licenza o prova</th><th>Player</th><th>Avvii</th><th>Giorni attivi</th><th>Primo accesso</th><th>Ultimo accesso</th><th>Lingua</th></tr></thead><tbody>${rows}</tbody></table></div>` : empty("Ancora nessun computer ha aperto l'app."))}</div>
<p class="foot">Mac e PC Windows chiedono la prova allo stesso server. Il sistema lo scrive il registro accessi dal 21/10, quando l'app lo manda: "non noto" vuol dire un'app uscita prima, o un computer che non ha più aperto l'app da allora. Un computer è il suo identificativo anonimo (8 caratteri). Le prove partono dal registro delle prove gratuite (TRIAL_LEDGER, da sempre); giorni attivi, paese e licenza dal registro accessi, attivo dal 17/10. "Giorni attivi" vuoto vuol dire che il computer non ha più aperto l'app da quando c'è il registro. Persona, versione, player, avvii e lingua arrivano dall'app dalla 1.2.8 (tabella devices): "non noto" vuol dire un'app più vecchia. La persona è l'account Discord quando la licenza è legata, altrimenti paese e sistema; niente email, niente IP.</p>`;
}

export function tabActivity(access: AccessRow[], now: number): string {
  const days = activeByDay(access, now);
  const macs = (ms: number) => new Set(access.filter((r) => r.device && r.outcome !== "refused" && now - r.ts < ms).map((r) => r.device)).size;
  const newTrials7 = access.filter((r) => r.kind === "trial" && r.outcome === "new" && now - r.ts < 7 * DAY).length;
  const events = access.filter((r) => !(r.kind === "validate" && r.outcome === "ok")).slice(-100).reverse();
  const feed = events.length ? `<ul class="feed">${events.map((r) => { const e = eventLine(r); const col = e.tone === "ok" ? C.green : e.tone === "bad" ? C.red : e.tone === "warn" ? C.orange : C.blue;
    return `<li style="--c:${col}"><i class="badge"></i><div><b>${esc(e.title)}</b><span>${esc(e.detail)}${r.country ? ` · ${flag(r.country)} ${esc(countryName(r.country))}` : ""}</span></div><time title="${esc(ago(r.ts, now))}">${esc(rome(r.ts))}</time></li>`; }).join("")}</ul>` : empty("Nessun evento registrato finora.");
  return `<section class="kpis" style="margin-top:16px">${kpi(C.teal, "mac", "Mac attivi oggi", macs(DAY))}${kpi(C.blue, "mac", "Mac attivi, 7 giorni", macs(7 * DAY))}${kpi(C.orange, "mac", "Nuove prove, 7 giorni", newTrials7)}${kpi(C.indigo, "shield", "Eventi, 30 giorni", access.length)}</section>
<div class="grid">${card("s12", "Mac attivi al giorno", "in arancione le nuove prove", bars30(days.map((d) => d.active), days.map((d) => d.day), C.teal, days.map((d) => d.newTrials), "Mac attivi"))}
${card("s12", "Cronologia", "ultimi 100 eventi, senza i controlli orari riusciti", feed)}</div>
<p class="foot">Un Mac con licenza contatta il server ogni ora, uno in prova a ogni avvio dell'app: "attivo" vuol dire che l'app era aperta quel giorno.</p>`;
}

export function tabDownloads(site: { downloads: number; downloaders: number; people: Session[] }, rel: ReturnType<typeof githubReleases> | null, now: number): string {
  const dmg = rel ? rel.reduce((s, r) => s + r.dmgArm + r.dmgIntel, 0) : 0;
  const win = rel ? rel.reduce((s, r) => s + r.win, 0) : 0;
  const upd = rel ? rel.reduce((s, r) => s + r.updates, 0) : 0;
  const latest = rel?.[0];
  const siteList = site.people.length ? personFeed(site.people, now) : empty("Nessun download dal sito negli ultimi 30 giorni.");
  const table = rel ? `<div class="scroll"><table class="table"><thead><tr><th>Release</th><th>Uscita</th><th>DMG Apple Silicon</th><th>DMG Intel</th><th>Installer Windows</th><th>Aggiornamenti Mac</th><th>Controlli updater</th></tr></thead><tbody>${rel.map((r) => `<tr><td><b>${esc(r.tag)}</b></td><td>${esc(r.date.split("-").reverse().join("/"))}</td><td>${esc(r.dmgArm)}</td><td>${esc(r.dmgIntel)}</td><td>${esc(r.win)}</td><td>${esc(r.updates)}</td><td>${esc(r.checks)}</td></tr>`).join("")}</tbody></table></div>` : empty("GitHub non raggiungibile e nessuna copia salvata.");
  return `<section class="kpis" style="margin-top:16px">${kpi(C.indigo, "down", "Persone che hanno scaricato dal sito", site.downloaders, `${site.downloads} clic sui pulsanti, 30 giorni`, "una persona = una scheda del browser; più clic della stessa persona contano uno")}${kpi(C.blue, "down", "DMG scaricati da GitHub", dmg, "tutte le release", "file scaricati davvero: contano anche i tuoi download e quelli di prova, e chi arriva dal sito")}${kpi(C.purple, "down", "Installer Windows da GitHub", win, "tutte le release", "come i DMG, più gli aggiornamenti delle app Windows, che scaricano lo stesso file")}${kpi(C.teal, "down", "Aggiornamenti Mac scaricati", upd, "tutte le release", "vengono da app già installate che si aggiornano da sole, non da persone nuove")}${kpi(C.orange, "mac", `Controlli updater ${latest ? latest.tag : ""}`, latest ? latest.checks : 0, "volte che un'app ha cercato aggiornamenti", "ogni app aperta controlla più volte al giorno: non sono persone")}</section>
<div class="grid">${card("s5", "Chi ha scaricato dal sito", "una riga per persona", siteList)}${card("s7", "Per release", "da GitHub", table)}</div>
<p class="foot">I numeri di GitHub sono totali dall'uscita di ogni release e si aggiornano ogni 30 minuti. Il download dal sito conta chi preme il pulsante; GitHub conta i file scaricati davvero, anche da chi non passa dal sito.</p>`;
}

export function tabSales(orders: Order[] | null, now: number): string {
  if (!orders) return `<div class="grid">${card("s12", "Vendite", "", empty("Lemon Squeezy non leggibile in questo momento."))}</div>`;
  const paid = orders.filter((o) => o.state === "pagato");
  const cur = paid[0]?.currency ?? "EUR";
  const total = paid.reduce((s, o) => s + o.cents, 0);
  const week = paid.filter((o) => now - o.ts < 7 * DAY).length;
  const COLOR = { pagato: C.green, rimborsato: C.red, regalato: C.gray } as const;
  const rows = orders.map((o) => `<tr><td>${esc(rome(o.ts))}</td><td>#${esc(o.number)}</td><td><span class="state" style="--c:${COLOR[o.state]}">${o.state}</span></td><td><b>${esc(money(o.cents, o.currency))}</b></td><td>${o.discount ? esc(money(o.discount, o.currency)) : '<span class="muted">nessuno</span>'}</td><td class="mono">${esc(o.email)}</td></tr>`).join("");
  return `<section class="kpis" style="margin-top:16px">${kpi(C.green, "money", "Vendite", paid.length, paid[0] ? `ultima ${ago(paid[0].ts, now)}` : "")}${kpi(C.green, "money", "Incassato", money(total, cur), "IVA compresa")}${kpi(C.blue, "money", "Vendite, 7 giorni", week)}${kpi(C.gray, "key", "Licenze regalate", orders.filter((o) => o.state === "regalato").length, "ordini a 0 €, sconto 100%")}</section>
<div class="grid">${card("s12", "Ordini", "da Lemon Squeezy, ordini di prova esclusi", orders.length ? `<div class="scroll"><table class="table"><thead><tr><th>Quando</th><th>Ordine</th><th>Stato</th><th>Totale</th><th>Sconto</th><th>Cliente</th></tr></thead><tbody>${rows}</tbody></table></div>` : empty("Ancora nessun ordine."))}</div>
<p class="foot">L'email del cliente è mascherata anche qui; quella completa è su Lemon Squeezy, Orders.</p>`;
}

export function tabSecurity(access: AccessRow[], now: number): string {
  const refused = access.filter((r) => r.outcome === "refused");
  const n = (ms: number) => refused.filter((r) => now - r.ts < ms).length;
  const by = new Map<string, number>();
  for (const r of refused) { const k = `${r.kind}:${r.reason || "?"}`; by.set(k, (by.get(k) ?? 0) + 1); }
  const KIND: Record<string, string> = { trial: "Prova", activate: "Attivazione", validate: "Controllo licenza", reset: "Reset", deactivate: "Disattivazione" };
  const top = [...by.entries()].sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...top.map(([, v]) => v));
  const reasons = top.length ? `<ul class="hbars">${top.map(([k, v]) => { const [kind, reason] = k.split(":"); return `<li style="--c:${C.red}"><span>${esc(KIND[kind] ?? kind)}: ${esc(reasonText(reason))}</span><b>${esc(v)}</b><div class="track"><i style="width:${Math.max(3, Math.round((v / max) * 100))}%"></i></div></li>`; }).join("")}</ul>` : empty("Nessun rifiuto negli ultimi 30 giorni.");
  const list = refused.length ? `<ul class="feed">${refused.slice(-50).reverse().map((r) => { const e = eventLine(r); return `<li style="--c:${C.red}"><i class="badge"></i><div><b>${esc(e.title)}</b><span>${esc(e.detail)}${r.country ? ` · ${flag(r.country)} ${esc(countryName(r.country))}` : ""}</span></div><time>${esc(rome(r.ts))}</time>${r.id ? `<form method="post" action="/dashboard?tab=sicurezza" class="dismiss"><button name="dismiss" value="${esc(r.id)}" title="Togli: era una prova">Togli</button></form>` : ""}</li>`; }).join("")}</ul>` : empty("Nessun tentativo rifiutato.");
  const fake = refused.filter((r) => r.reason === "bad_device").length;
  const shared = refused.filter((r) => r.reason === "device_mismatch").length;
  return `<section class="kpis" style="margin-top:16px">${kpi(n(DAY) ? C.red : C.green, n(DAY) ? "alert" : "shield", "Rifiuti, 24 ore", n(DAY))}${kpi(n(7 * DAY) ? C.red : C.green, "shield", "Rifiuti, 7 giorni", n(7 * DAY))}${kpi(fake ? C.orange : C.green, "mac", "Prove finte bloccate", fake, "identificativo del Mac non valido")}${kpi(shared ? C.orange : C.green, "key", "Chiavi copiate su un altro Mac", shared, "bloccate dal controllo del Mac")}</section>
<div class="grid">${card("s5", "Motivi", "ultimi 30 giorni", reasons)}${card("s7", "Tentativi rifiutati", "più recenti in alto", list)}</div>
<p class="foot">Dal 17/10 il server lega ogni risposta al Mac che la chiede, rifiuta identificativi non validi e chiavi usate su un Mac diverso da quello attivato. Le protezioni dentro l'app (orologio, server finto, identità del Mac) arrivano con la prossima release.</p>`;
}

// ── Eventi: tutto quello che è successo, in ordine di tempo ──────────────────
const PEOPLE_RULE = "una persona = una scheda del browser";

export function tabEvents(sessions: Session[], access: AccessRow[], orders: Order[] | null, now: number): string {
  type Ev = { ts: number; color: string; title: string; detail: string };
  const evs: Ev[] = [];
  for (const p of sessions) {
    const where = `da ${prettySource(p.from)} · ${flag(p.country)} ${countryName(p.country)}`;
    if (p.clicks) evs.push({ ts: p.views ? p.first : p.firstClick, color: C.indigo, title: p.views ? "Visita e download" : "Download dal sito",
      detail: `${p.arches.map(archName).join(", ")} · ${where} · ${clicksText(p)}` });
    else if (p.views) evs.push({ ts: p.first, color: C.blue, title: "Visita al sito", detail: `${where}${p.views > 1 ? ` · ${p.views} pagine` : ""}` });
  }
  for (const r of access) {
    // i controlli orari e le riaperture in prova sono battito, non eventi; le vendite arrivano da Lemon Squeezy
    if ((r.kind === "validate" && r.outcome === "ok") || (r.kind === "trial" && r.outcome === "active")) continue;
    if (orders && (r.kind === "sale" || r.kind === "refund")) continue;
    const e = eventLine(r);
    evs.push({ ts: r.ts, color: e.tone === "ok" ? C.green : e.tone === "bad" ? C.red : e.tone === "warn" ? C.orange : C.orange,
      title: e.title, detail: `${e.detail}${r.country ? ` · ${flag(r.country)} ${countryName(r.country)}` : ""}` });
  }
  for (const o of orders ?? []) {
    const [title, color] = o.state === "pagato" ? ["Vendita", C.green] : o.state === "rimborsato" ? ["Rimborso", C.red] : ["Licenza regalata", C.gray];
    evs.push({ ts: o.ts, color, title, detail: `ordine #${o.number} · ${money(o.cents, o.currency)} · ${o.email}` });
  }
  evs.sort((a, b) => b.ts - a.ts);
  const week = (ts: number) => now - ts < 7 * DAY;
  const visits7 = sessions.filter((p) => p.views && week(p.first)).length;
  const people7 = sessions.filter((p) => p.clicks && week(p.firstClick)).length;
  const newTrials = access.filter((r) => r.kind === "trial" && r.outcome === "new" && week(r.ts));
  const trials7 = newTrials.length;
  const osOf = osByDevice(access);
  const sales7 = (orders ?? []).filter((o) => o.state === "pagato" && week(o.ts)).length;
  const list = evs.length
    ? `<ul class="feed">${evs.slice(0, 200).map((e) => `<li style="--c:${e.color}"><i class="badge"></i><div><b>${esc(e.title)}</b><span>${esc(e.detail)}</span></div><time title="${esc(ago(e.ts, now))}">${esc(rome(e.ts))}</time></li>`).join("")}</ul>`
    : empty("Nessun evento negli ultimi 30 giorni.");
  return `<section class="kpis" style="margin-top:16px">${kpi(C.blue, "eye", "Visite, 7 giorni", visits7, "", PEOPLE_RULE)}${kpi(C.indigo, "down", "Persone che hanno scaricato, 7 giorni", people7, "", "più clic della stessa persona contano uno")}${kpi(C.orange, "mac", "Prove nuove, 7 giorni", trials7, "", `server licenze: ${osSplit(newTrials.map((r) => osOf.get(r.device) ?? ""))}`)}${kpi(C.green, "money", "Vendite, 7 giorni", sales7, "", orders ? "ordini veri su Lemon Squeezy" : "Lemon Squeezy non leggibile ora")}</section>
<div class="grid">${card("s12", "Cosa è successo", "ultimi 30 giorni, più recente in alto, ora di Roma", list)}</div>
<p class="foot">Visite e download vengono dal sito (${PEOPLE_RULE}: una riga anche se ha premuto più pulsanti). Le tue visite contano anche qui, se non apri il sito una volta con ?notrack=1 da ogni browser che usi. Prove e licenze dal registro accessi del server licenze, attivo dal 17/10, senza i controlli orari riusciti. Vendite, rimborsi e licenze regalate da Lemon Squeezy, ordini di prova esclusi.</p>`;
}

// ── Social: views per reel e piattaforma, scritte in D1 da ~/LinerFM-Social/bin/metrics.mjs ──
export interface SocialRow { ts: number; platform: string; item: string; title: string; views: number; likes: number; comments: number }
const PLATFORM: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", "youtube-shorts": "YouTube Shorts" };
const platformName = (p: string) => PLATFORM[p] ?? p;

/** Ultima lettura per (piattaforma, video), con la differenza dalla lettura precedente (null alla prima). */
export function latestSocial(rows: SocialRow[]): (SocialRow & { change: number | null })[] {
  const by = new Map<string, SocialRow[]>();
  for (const r of [...rows].sort((a, b) => a.ts - b.ts)) {
    const k = `${r.platform}|${r.item}`;
    by.set(k, [...(by.get(k) ?? []), r]);
  }
  return [...by.values()].map((list) => {
    const last = list[list.length - 1], prev = list[list.length - 2];
    return { ...last, change: prev ? last.views - prev.views : null };
  }).sort((a, b) => b.views - a.views);
}

export function tabSocial(rows: SocialRow[], now: number): string {
  if (!rows.length) return `<div class="grid">${card("s12", "Social", "", empty("Ancora nessuna lettura. Le views arrivano da ~/LinerFM-Social/bin/metrics.mjs, ogni mattina alle 09:25 e ogni 6 ore."))}</div>`;
  const latest = latestSocial(rows);
  const total = latest.reduce((s, r) => s + r.views, 0);
  const lastRead = Math.max(...rows.map((r) => r.ts));
  const platforms = [...new Set(latest.map((r) => r.platform))];
  const kpis = platforms.map((p) => {
    const mine = latest.filter((r) => r.platform === p);
    const name = platformName(p);
    return kpi(BRAND[name] ?? BRAND[name.split(" ")[0]] ?? C.gray, "eye", name, mine.reduce((s, r) => s + r.views, 0), `${mine.length} ${mine.length === 1 ? "video" : "video"}`, "views dell'ultima lettura, sommate");
  }).join("");
  const change = (c: number | null) => (c === null ? '<span class="muted">prima lettura</span>' : c === 0 ? '<span class="muted">uguale</span>' : `<span class="delta ${c > 0 ? "up" : "down"}">${c > 0 ? "+" : ""}${esc(c)}</span>`);
  const table = `<div class="scroll"><table class="table"><thead><tr><th>Video</th><th>Dove</th><th>Views</th><th>Dalla lettura prima</th><th>Like</th><th>Commenti</th><th>Letto</th></tr></thead><tbody>${latest.map((r) => `<tr><td>${esc(r.title)}</td><td>${esc(platformName(r.platform))}</td><td><b>${esc(r.views)}</b></td><td>${change(r.change)}</td><td>${esc(r.likes)}</td><td>${esc(r.comments)}</td><td>${esc(rome(r.ts))}</td></tr>`).join("")}</tbody></table></div>`;
  return `<section class="kpis" style="margin-top:16px">${kpi(C.purple, "eye", "Views in tutto", total, `ultima lettura ${ago(lastRead, now)}`, "somma dell'ultima lettura di ogni video, tutte le piattaforme")}${kpis}</section>
<div class="grid">${card("s12", "Per video", "più visti in alto", table)}</div>
<p class="foot">Le letture le fa il Mac (sessione Instagram, token TikTok, pagina pubblica di YouTube) con ~/LinerFM-Social/bin/metrics.mjs, ogni mattina alle 09:25 e ogni 6 ore, e le scrive qui. Le views sono quelle che dice la piattaforma: non sono persone e non portano per forza al sito.</p>`;
}
