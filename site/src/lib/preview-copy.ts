import { messages, type Locale } from "../i18n";

// Hero acquisition copy only. Download routes, installer links, checkout and
// the existing preview eligibility are intentionally unchanged.
const copy = {
  en: { action: "Download LinerFM", email: "Email download link", paid: "3-minute preview · Paid lifetime license required for the full app." },
  it: { action: "Scarica LinerFM", email: "Invia link di download", paid: "Demo di 3 minuti · Per l’app completa serve una licenza a vita a pagamento." },
  es: { action: "Descargar LinerFM", email: "Enviar enlace de descarga", paid: "Demo de 3 minutos · La aplicación completa requiere una licencia de por vida de pago." },
  fr: { action: "Télécharger LinerFM", email: "Envoyer le lien de téléchargement", paid: "Démo de 3 minutes · La version complète nécessite une licence à vie payante." },
  de: { action: "LinerFM herunterladen", email: "Download-Link per E-Mail", paid: "3-Minuten-Demo · Für die Vollversion ist eine kostenpflichtige Dauerlizenz erforderlich." },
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
