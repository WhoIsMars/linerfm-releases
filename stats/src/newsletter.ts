// Optional marketing consent; deliberately unrelated to /lead, purchases, and app usage.
// All data is kept in its own D1 tables. Confirmation and unsubscribe GETs never mutate state.
import { normalizeEmail } from "./lead";
import { NEWSLETTER_LOGO } from "./newsletter-logo";

export const NEWSLETTER_VERSION = "2026-12-28-v1";
export const NEWSLETTER_ORIGIN = "https://linerfm-site-stats.piccoletto.workers.dev";
const WEBSITE_ORIGINS = new Set(["https://linerfm.xyz", "https://www.linerfm.xyz"]);
const FROM = "LinerFM <hello@linerfm.xyz>";
const PRIVACY = "https://linerfm.xyz/privacy/#newsletter";
const DAY = 86_400_000, HOUR = 3_600_000;
const TOKEN = /^[a-f0-9]{64}$/;
export const DAILY_MAX = 20; // reserve capacity for transactional license/download messages
export const newsletterCopy = {
  en: {
    subject: "Confirm your LinerFM newsletter subscription", intro: "You asked to receive occasional LinerFM news, new styles and offers. Confirm your choice here:",
    expiry: "The confirmation link is valid for 48 hours. If you did not ask for this, ignore this email or cancel here:", expiryShort: "This link expires in 48 hours.", ignore: "Didn’t request this? You can ignore this email.", cancel: "Cancel this request", eyebrow: "LinerFM updates", privacy: "Privacy policy:",
    confirmTitle: "Confirm your subscription", confirmText: "Receive occasional LinerFM updates, new styles and offers. You may unsubscribe at any time.", confirm: "Confirm subscription",
    done: "You're subscribed. You can unsubscribe any time using the link in your emails.", invalid: "This confirmation link is no longer valid. If you already confirmed, no action is needed; otherwise request a new link.",
    unsubTitle: "Unsubscribe from LinerFM updates", unsubText: "Stop receiving LinerFM news and offers.", unsub: "Unsubscribe", unsubDone: "You are unsubscribed. We will not send you LinerFM updates or offers.", unavailable: "This service is temporarily unavailable. Please try again later.", home: "Back to LinerFM",
  },
  it: {
    subject: "Conferma gli aggiornamenti di LinerFM", intro: "Hai chiesto di ricevere occasionalmente notizie, nuovi stili e offerte di LinerFM. Conferma la tua scelta qui:",
    expiry: "Il link di conferma è valido per 48 ore. Se non hai fatto questa richiesta, ignora l'email oppure annulla qui:", expiryShort: "Il link scade tra 48 ore.", ignore: "Non hai fatto questa richiesta? Puoi ignorare l’email.", cancel: "Annulla la richiesta", eyebrow: "Novità LinerFM", privacy: "Informativa sulla privacy:",
    confirmTitle: "Conferma l'iscrizione", confirmText: "Ricevi occasionalmente aggiornamenti, nuovi stili e offerte di LinerFM. Puoi disiscriverti in qualsiasi momento.", confirm: "Conferma iscrizione",
    done: "Iscrizione completata. Puoi disiscriverti quando vuoi dal link nelle email.", invalid: "Il link di conferma non è più valido. Se hai già confermato, non serve altro; altrimenti richiedi un nuovo link.",
    unsubTitle: "Disiscriviti dagli aggiornamenti di LinerFM", unsubText: "Non ricevere più notizie e offerte di LinerFM.", unsub: "Disiscriviti", unsubDone: "Iscrizione annullata. Non riceverai più aggiornamenti e offerte di LinerFM.", unavailable: "Il servizio è temporaneamente non disponibile. Riprova più tardi.", home: "Torna a LinerFM",
  },
  es: {
    subject: "Confirma las novedades de LinerFM", intro: "Has solicitado recibir ocasionalmente noticias, nuevos estilos y ofertas de LinerFM. Confirma tu elección aquí:",
    expiry: "El enlace de confirmación es válido durante 48 horas. Si no has solicitado esto, ignora el correo o cancela aquí:", expiryShort: "El enlace caduca en 48 horas.", ignore: "¿No has solicitado esto? Puedes ignorar este correo.", cancel: "Cancelar esta solicitud", eyebrow: "Novedades de LinerFM", privacy: "Política de privacidad:",
    confirmTitle: "Confirma tu suscripción", confirmText: "Recibe ocasionalmente noticias, nuevos estilos y ofertas de LinerFM. Puedes darte de baja en cualquier momento.", confirm: "Confirmar suscripción",
    done: "Tu suscripción está confirmada. Puedes darte de baja con el enlace de los correos.", invalid: "El enlace ya no es válido. Si ya confirmaste, no tienes que hacer nada; si no, solicita otro enlace.",
    unsubTitle: "Cancelar suscripción de LinerFM", unsubText: "Deja de recibir novedades y ofertas de LinerFM.", unsub: "Cancelar suscripción", unsubDone: "Suscripción cancelada. No recibirás más novedades ni ofertas de LinerFM.", unavailable: "Servicio no disponible temporalmente. Inténtalo más tarde.", home: "Volver a LinerFM",
  },
  fr: {
    subject: "Confirmez les nouveautés LinerFM", intro: "Vous avez demandé à recevoir occasionnellement les nouveautés, les nouveaux styles et les offres de LinerFM. Confirmez votre choix ici :",
    expiry: "Le lien de confirmation est valable 48 heures. Si vous n'avez rien demandé, ignorez cet e-mail ou annulez ici :", expiryShort: "Ce lien expire dans 48 heures.", ignore: "Vous n’avez rien demandé ? Vous pouvez ignorer cet e-mail.", cancel: "Annuler la demande", eyebrow: "Nouveautés LinerFM", privacy: "Politique de confidentialité :",
    confirmTitle: "Confirmez votre inscription", confirmText: "Recevez occasionnellement les nouveautés, les nouveaux styles et les offres de LinerFM. Désinscription à tout moment.", confirm: "Confirmer l'inscription",
    done: "Votre inscription est confirmée. Désinscription possible via le lien dans les e-mails.", invalid: "Ce lien n'est plus valide. Si vous avez déjà confirmé, aucune action n'est nécessaire ; sinon, demandez un nouveau lien.",
    unsubTitle: "Se désinscrire des nouveautés LinerFM", unsubText: "Ne recevez plus les nouveautés et les offres de LinerFM.", unsub: "Se désinscrire", unsubDone: "Vous êtes désinscrit. Vous ne recevrez plus les nouveautés ni les offres de LinerFM.", unavailable: "Service temporairement indisponible. Réessayez plus tard.", home: "Retour à LinerFM",
  },
  de: {
    subject: "Bestätige die LinerFM-Updates", intro: "Du möchtest gelegentlich Neuigkeiten, neue Stile und Angebote von LinerFM erhalten. Bestätige deine Auswahl hier:",
    expiry: "Der Bestätigungslink gilt 48 Stunden. Wenn du das nicht angefordert hast, ignoriere die E-Mail oder melde dich hier ab:", expiryShort: "Dieser Link läuft in 48 Stunden ab.", ignore: "Nicht angefordert? Du kannst diese E-Mail ignorieren.", cancel: "Anfrage abbrechen", eyebrow: "LinerFM-Updates", privacy: "Datenschutzerklärung:",
    confirmTitle: "Bestätige dein Abonnement", confirmText: "Erhalte gelegentlich Neuigkeiten, neue Stile und Angebote von LinerFM. Du kannst dich jederzeit abmelden.", confirm: "Abonnement bestätigen",
    done: "Du bist angemeldet. Du kannst dich jederzeit über den Link in den E-Mails abmelden.", invalid: "Dieser Link ist nicht mehr gültig. Falls du schon bestätigt hast, ist nichts weiter nötig; andernfalls fordere einen neuen Link an.",
    unsubTitle: "Von LinerFM-Updates abmelden", unsubText: "Keine Neuigkeiten und Angebote von LinerFM mehr erhalten.", unsub: "Abmelden", unsubDone: "Du bist abgemeldet. Du erhältst keine Neuigkeiten oder Angebote von LinerFM mehr.", unavailable: "Der Dienst ist vorübergehend nicht verfügbar. Bitte versuche es später erneut.", home: "Zurück zu LinerFM",
  },
} as const;
export type NewsletterLocale = keyof typeof newsletterCopy;
type Locale = NewsletterLocale;
const strings = newsletterCopy;
const locale = (v: unknown): Locale | null => typeof v === "string" && Object.prototype.hasOwnProperty.call(strings, v) ? v as Locale : null;
export interface NewsletterEnv {
  DB: D1Database; RESEND_API_KEY?: string; NEWSLETTER_ENABLED?: string;
  LEAD_LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> };
}
const hex = (b: Uint8Array) => Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
const escape = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow" };
const reply = (status: number, origin: string) => new Response(null, { status, headers: { ...headers, "Access-Control-Allow-Origin": origin, Vary: "Origin", ...(status === 429 ? { "Retry-After": "3600" } : {}) } });

async function readSmall(req: Request): Promise<string | null> {
  const size = Number(req.headers.get("Content-Length"));
  if (size > 1024 || !req.body) return null;
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let total = 0, out = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return out + decoder.decode();
      total += value.byteLength;
      if (total > 1024) { await reader.cancel(); return null; }
      out += decoder.decode(value, { stream: true });
    }
  } catch { return null; }
}

/** Visible links stay on the branded website and the token is never transmitted in its URL.
 * The email client one-click header is a direct Worker capability (RFC 8058).
 * All images are embedded CID data; no remote image or tracking pixel is authored. */
export function newsletterMail(l: Locale, confirmation: string, unsubscribe: string, workerOrigin = NEWSLETTER_ORIGIN) {
  const c = strings[l];
  const branded = (action: string, t: string) => "https://linerfm.xyz/newsletter/" + action + "/#token=" + t + "&lang=" + l;
  const confirmUrl = branded("confirm", confirmation), unsubscribeUrl = branded("unsubscribe", unsubscribe);
  const oneClick = workerOrigin + "/newsletter/unsubscribe?token=" + unsubscribe + "&lang=" + l;
  const html = `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>@media (prefers-color-scheme: dark) { .lf-bg{background-color:#0a0a0a!important;color:#f5f6f5!important}.lf-card{background-color:#141514!important;border-color:#333733!important}.lf-title{color:#f5f6f5!important}.lf-body-copy{color:#d0d4d0!important}.lf-accent{color:#52e67c!important}.lf-muted{color:#a6afa6!important}.lf-divider{border-color:#333733!important}.lf-link{color:#e0e5e0!important}.lf-cta-bg{background-color:#42dc75!important}.lf-cta-link{color:#07160b!important} }</style><title>${escape(c.subject)}</title></head>
<body class="lf-bg" style="margin:0;padding:0;background:#f2f4f2;color:#171b18;-webkit-text-size-adjust:100%;font-family:-apple-system,BlinkMacSystemFont,Arial,sans-serif;">
<table class="lf-bg" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2f4f2;"><tr><td align="center" style="padding:32px 16px;">
<table class="lf-card" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;background:#ffffff;border:1px solid #d5ded5;border-radius:20px;overflow:hidden;">
<tr><td style="padding:28px 28px 14px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle"><img src="cid:linerfm-logo" width="44" height="44" alt="LinerFM logo" style="display:block;width:44px;height:44px;border:0;border-radius:10px;"></td><td class="lf-title" valign="middle" style="padding-left:12px;font-size:23px;font-weight:750;letter-spacing:-.7px;color:#171b18;white-space:nowrap;">Liner<span class="lf-accent" style="color:#137b3b;">FM</span></td></tr></table>
</td></tr>
<tr><td style="padding:6px 28px 32px;">
<p class="lf-accent" style="margin:0 0 11px;font-size:12px;line-height:1.6;font-weight:700;letter-spacing:1px;color:#137b3b;text-transform:uppercase;">${escape(c.eyebrow)}</p>
<h1 class="lf-title" style="margin:0 0 16px;font-size:30px;line-height:1.17;font-weight:750;letter-spacing:-.65px;color:#171b18;">${escape(c.confirmTitle)}</h1>
<p class="lf-body-copy" style="margin:0 0 24px;font-size:16px;line-height:1.65;color:#47534b;">${escape(c.confirmText)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="lf-cta-bg" align="center" bgcolor="#137b3b" style="background:#137b3b;border-radius:999px;mso-padding-alt:15px 25px;"><a class="lf-cta-link" href="${escape(confirmUrl)}" style="display:inline-block;padding:15px 25px;font-size:16px;line-height:22px;font-weight:750;color:#ffffff;text-decoration:none;border-radius:999px;">${escape(c.confirm)}</a></td></tr></table>
<p class="lf-muted" style="margin:16px 0 0;color:#526158;font-size:13px;line-height:1.55;">${escape(c.expiryShort)}</p>
</td></tr><tr><td class="lf-divider lf-muted" style="border-top:1px solid #d5ded5;padding:22px 28px 26px;color:#526158;font-size:13px;line-height:1.65;">
<p style="margin:0 0 12px;">${escape(c.ignore)} <a class="lf-link" href="${escape(unsubscribeUrl)}" style="color:#25342a;text-decoration:underline;">${escape(c.cancel)}</a>.</p>
<p style="margin:0;"><a class="lf-link" href="${PRIVACY}" style="color:#25342a;text-decoration:underline;">${escape(c.privacy.replace(/\s*:\s*$/,""))}</a> &nbsp;·&nbsp; <a class="lf-link" href="https://linerfm.xyz/" style="color:#25342a;text-decoration:underline;">linerfm.xyz</a></p>
</td></tr></table></td></tr></table></body></html>`;
  return {
    subject: c.subject, html,
    text: c.intro + "\n" + confirmUrl + "\n\n" + c.expiry + "\n" + unsubscribeUrl + "\n\n" + c.privacy + "\n" + PRIVACY + "\n\nLinerFM",
    attachments: [{ filename: "linerfm-logo.png", content_type: "image/png", content_id: "linerfm-logo", content: NEWSLETTER_LOGO }],
    headers: { "List-Unsubscribe": "<" + oneClick + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

const signup = async (req: Request, env: NewsletterEnv, now: number, fetchImpl: typeof fetch, linkOrigin: string): Promise<Response> => {
  const origin = req.headers.get("Origin") ?? "";
  if (!WEBSITE_ORIGINS.has(origin)) return reply(403, "https://linerfm.xyz");
  // No form ever reports success or stores addresses if the sender or limiter is not configured.
  if (env.NEWSLETTER_ENABLED !== "1" || !env.RESEND_API_KEY || !env.LEAD_LIMIT) return reply(503, origin);
  const ip = req.headers.get("CF-Connecting-IP");
  if (!ip || !(await env.LEAD_LIMIT.limit({ key: "newsletter:" + ip })).success) return reply(429, origin);
  const raw = await readSmall(req);
  if (!raw) return reply(400, origin);
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw); } catch { return reply(400, origin); }
  if (!b || typeof b !== "object" || Array.isArray(b)) return reply(400, origin);
  const email = typeof b.email === "string" ? normalizeEmail(b.email) : null;
  const l = locale(b.locale);
  if (!email || !l || b.consent !== true || b.version !== NEWSLETTER_VERSION) return reply(400, origin);
  const confirmation = token(), confirmHash = await digest(confirmation), unsubscribe = token();
  // One pending record per address. No reminders/resends before expiry, except a send that failed
  // (after a full hour). Atomic claim prevents concurrent email bombs.
  const claim = await env.DB.prepare(
    `INSERT INTO newsletter_signups (email, locale, consent_version, request_ts, expires_ts, confirm_hash, unsubscribe_token, delivery)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'reserved')
     ON CONFLICT(email) DO UPDATE SET locale=excluded.locale, consent_version=excluded.consent_version,
       request_ts=excluded.request_ts, expires_ts=excluded.expires_ts, confirm_hash=excluded.confirm_hash,
       unsubscribe_token=excluded.unsubscribe_token, delivery='reserved'
     WHERE newsletter_signups.confirmed_ts IS NULL AND (newsletter_signups.expires_ts <= ?
       OR (newsletter_signups.delivery='failed' AND newsletter_signups.request_ts <= ?))
     RETURNING confirm_hash`
  ).bind(email, l, NEWSLETTER_VERSION, now, now + 2 * DAY, confirmHash, unsubscribe, now, now - HOUR).first<{ confirm_hash: string }>();
  if (!claim) {
    const row = await env.DB.prepare("SELECT confirmed_ts, delivery FROM newsletter_signups WHERE email = ?").bind(email).first<{ confirmed_ts: number | null; delivery: string }>();
    return reply(row && (row.confirmed_ts !== null || row.delivery === "sent") ? 202 : 503, origin);
  }
  // Strong shared UTC-day limit, independent of POP-local rate limiting. No address or IP in this table.
  const day = Math.floor(now / DAY);
  const budget = await env.DB.prepare(
    `INSERT INTO newsletter_send_budget (day, sends) VALUES (?, 1)
     ON CONFLICT(day) DO UPDATE SET sends=sends+1 WHERE newsletter_send_budget.sends < ?
     RETURNING sends`
  ).bind(day, DAILY_MAX).first<{ sends: number }>();
  if (!budget) {
    await env.DB.prepare("DELETE FROM newsletter_signups WHERE confirm_hash = ? AND confirmed_ts IS NULL").bind(confirmHash).run();
    return reply(429, origin);
  }
  let sent = false;
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(10000),
      headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [email], reply_to: "hello@linerfm.xyz", ...newsletterMail(l, confirmation, unsubscribe, linkOrigin) }),
    });
    sent = res.ok;
  } catch { /* No address, token, or provider error body in logs. */ }
  await env.DB.prepare("UPDATE newsletter_signups SET delivery = ? WHERE confirm_hash = ?").bind(sent ? "sent" : "failed", confirmHash).run();
  return reply(sent ? 202 : 503, origin);
};

function page(l: Locale, title: string, body: string, status = 200): Response {
  const c = strings[l];
  return new Response(`<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)} · LinerFM</title><style>body{margin:0;background:#101012;color:#f5f5f7;font-family:system-ui,sans-serif;line-height:1.55}main{max-width:34rem;margin:10vh auto;padding:1.5rem}h1{line-height:1.2}button{background:#f5f5f7;color:#101012;border:0;border-radius:99px;padding:.8rem 1.25rem;font:inherit;font-weight:650;cursor:pointer}a{color:inherit;text-underline-offset:.2em}</style></head><body><main><h1>${escape(title)}</h1>${body}<p><a href="https://linerfm.xyz/">${escape(c.home)}</a></p><p><a href="${PRIVACY}">${escape(c.privacy)}</a></p></main></body></html>`, {
    status, headers: { ...headers, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" },
  });
}

async function action(req: Request, env: NewsletterEnv, now: number, url: URL, subscribe: boolean): Promise<Response> {
  let l = locale(url.searchParams.get("lang")) ?? "en";
  let t = url.searchParams.get("token") ?? "";
  const endpoint = subscribe ? "/newsletter/confirm" : "/newsletter/unsubscribe";
  // A GET is deliberately non-mutating: previewers and security scanners follow links.
  if (req.method === "GET") {
    const c = strings[l];
    const title = subscribe ? c.confirmTitle : c.unsubTitle;
    if (!TOKEN.test(t)) return page(l, title, "<p>" + escape(c.invalid) + "</p>", 400);
    return page(l, title, `<p>${escape(subscribe ? c.confirmText : c.unsubText)}</p><form action="${endpoint}" method="post"><input type="hidden" name="token" value="${t}"><input type="hidden" name="lang" value="${l}"><button type="submit">${escape(subscribe ? c.confirm : c.unsub)}</button></form>`);
  }
  if (req.method !== "POST") return new Response(null, { status: 405, headers });
  const raw = await readSmall(req);
  if (raw === null) return new Response(null, { status: 400, headers });
  const f = new URLSearchParams(raw);
  if (!t) t = f.get("token") ?? "";
  l = locale(f.get("lang")) ?? l;
  const c = strings[l], title = subscribe ? c.confirmTitle : c.unsubTitle;
  if (!TOKEN.test(t)) return page(l, title, "<p>" + escape(c.invalid) + "</p>", 400);
  if (!subscribe) {
    // Includes RFC 8058 one-click POSTs, which supply the token in the URL.
    // No origin restriction for a valid random capability; deletion is idempotent.
    await env.DB.prepare("DELETE FROM newsletter_signups WHERE unsubscribe_token = ?").bind(t).run();
    return page(l, title, "<p>" + escape(c.unsubDone) + "</p>");
  }
  const updated = await env.DB.prepare(
    `UPDATE newsletter_signups SET confirmed_ts = ?, confirm_hash = NULL, expires_ts = NULL
     WHERE confirm_hash = ? AND confirmed_ts IS NULL AND expires_ts > ? RETURNING confirmed_ts`
  ).bind(now, await digest(t), now).first<{ confirmed_ts: number }>();
  return page(l, title, "<p>" + escape(updated ? c.done : c.invalid) + "</p>", updated ? 200 : 400);
}

function actionCors(req: Request, response: Response): Response {
  const origin = req.headers.get("Origin") ?? "";
  if (req.method !== "POST" || !WEBSITE_ORIGINS.has(origin)) return response;
  const h = new Headers(response.headers);
  h.set("Access-Control-Allow-Origin", origin);
  h.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, headers: h });
}

export async function handleNewsletter(req: Request, env: NewsletterEnv, now: number, fetchImpl: typeof fetch = fetch, linkOrigin = NEWSLETTER_ORIGIN): Promise<Response> {
  const url = new URL(req.url);
  try {
    if (url.pathname === "/newsletter" && req.method === "POST") return await signup(req, env, now, fetchImpl, linkOrigin);
    if (url.pathname === "/newsletter/confirm") return actionCors(req, await action(req, env, now, url, true));
    if (url.pathname === "/newsletter/unsubscribe") return actionCors(req, await action(req, env, now, url, false));
    return new Response(null, { status: 404, headers });
  } catch {
    // Includes missing migration or unavailable D1, without leaking PII in logs or responses.
    if (url.pathname === "/newsletter") return reply(503, WEBSITE_ORIGINS.has(req.headers.get("Origin") ?? "") ? req.headers.get("Origin")! : "https://linerfm.xyz");
    const l = locale(url.searchParams.get("lang")) ?? "en", c = strings[l];
    return actionCors(req, page(l, url.pathname.endsWith("/confirm") ? c.confirmTitle : c.unsubTitle, "<p>" + escape(c.unavailable) + "</p>", 503));
  }
}

export async function cleanupNewsletter(env: Pick<NewsletterEnv, "DB">, now: number): Promise<void> {
  await env.DB.prepare("DELETE FROM newsletter_signups WHERE confirmed_ts IS NULL AND expires_ts <= ?").bind(now).run().catch(() => undefined);
  await env.DB.prepare("DELETE FROM newsletter_send_budget WHERE day < ?").bind(Math.floor(now / DAY) - 1).run().catch(() => undefined);
}

