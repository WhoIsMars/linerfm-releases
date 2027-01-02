import { messages, type Locale } from "../i18n";

// Hero acquisition copy only. Download routes, installer links, checkout and
// the existing preview eligibility are intentionally unchanged.
const copy = {
  en: { action: "Download LinerFM", email: "Email download link", paid: "No free version: LinerFM needs a one-time paid license." },
  it: { action: "Scarica LinerFM", email: "Invia link di download", paid: "Nessuna versione gratuita: LinerFM richiede una licenza a pagamento, una volta sola." },
  es: { action: "Descargar LinerFM", email: "Enviar enlace de descarga", paid: "No hay versión gratuita: LinerFM requiere una licencia de pago, una sola vez." },
  fr: { action: "Télécharger LinerFM", email: "Envoyer le lien de téléchargement", paid: "Pas de version gratuite : LinerFM nécessite une licence payante, une seule fois." },
  de: { action: "LinerFM herunterladen", email: "Download-Link per E-Mail", paid: "Keine Gratisversion: LinerFM benötigt eine einmalig bezahlte Lizenz." },
} satisfies Record<Locale, {action: string; email: string; paid: string}>;

export function previewCopy(locale: Locale) {
  const text = copy[locale];
  return {
    ...text,
    installer: {
      ...messages(locale).installer,
      product: text.action,
      mac: `${text.action} · Mac`,
      windows: `${text.action} · Windows`,
    },
  };
}
