import { messages, type Locale } from "../i18n";

// Hero acquisition copy only. Download routes, installer links, checkout and
// the existing preview eligibility are intentionally unchanged.
const copy = {
  en: { action: "Try the 3-minute demo", email: "Email demo link", paid: "Full app requires a paid one-time license." },
  it: { action: "Prova la demo di 3 minuti", email: "Invia link demo", paid: "L’app completa richiede una licenza a pagamento una tantum." },
  es: { action: "Prueba la demo de 3 minutos", email: "Enviar enlace de demo", paid: "La aplicación completa requiere una licencia de pago único." },
  fr: { action: "Essayer la démo de 3 min", email: "Envoyer le lien de démo", paid: "L’application complète nécessite une licence payante, à paiement unique." },
  de: { action: "3-Minuten-Demo testen", email: "Demo-Link per E-Mail", paid: "Die Vollversion erfordert eine kostenpflichtige Einmallizenz." },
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
