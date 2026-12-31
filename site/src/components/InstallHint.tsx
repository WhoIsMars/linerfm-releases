// Mostrato accanto ai pulsanti appena parte il download: chi non supera SmartScreen o
// Gatekeeper al primo avvio non apre mai l'app (piano crescita 2026-10). Testi presi da
// Download.astro, dove restano i passi completi con gli screenshot. Dal 25/10 sotto c'è l'invito
// su Discord: chi ha appena scaricato è chi più probabilmente ha una domanda.
import { useEffect, useState } from "react";
import { checkoutOfferHref, discountWeekPrice, isWeekOffer, weekOfferStart, weekOfferEnd } from "../lib/week-offer";
import { installer as english } from "../i18n/en.json";
import { CHECKOUT_URL, STRIPE_CHECKOUT_URL, DISCORD_URL } from "../config/links";
import { browserAnalyticsOptOut, privacyCheckoutHref } from "../lib/stats";

export function hintFor(arch: string | null): "mac" | "windows" | "store" | null {
  if (arch === "windows-store") return "store"; // dallo Store nessun avviso di sicurezza: solo la chiave
  if (arch === "windows") return "windows";
  if (arch === "apple-silicon" || arch === "intel") return "mac";
  return null;
}

export default function InstallHint({ arch, labels = english }: { arch: string | null; labels?: typeof english }) {
  const [offer, setOffer] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      const now = Date.now();
      setOffer(isWeekOffer(now));
      if (now < weekOfferEnd) timer = setTimeout(update, (now < weekOfferStart ? weekOfferStart : weekOfferEnd) - now);
    }
    update();
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", update);
    return () => { clearTimeout(timer); window.removeEventListener("pageshow", update); document.removeEventListener("visibilitychange", update); };
  }, []);
  const kind = hintFor(arch);
  const regularPrice = labels.keyBuy.match(/(?:€\s*13[.,]49|13[.,]49\s*€)/)?.[0];
  if (!kind) return null;
  const checkout = (href: string) => privacyCheckoutHref(checkoutOfferHref(href, offer), typeof window !== "undefined" && browserAnalyticsOptOut());
  return (
    <div role="status" data-offer-managed className="panel w-full max-w-md p-4 text-left text-sm text-fg-2">
      {/* Prima cosa da sapere (23/12/2026): senza chiave l'app si ferma alla schermata di sblocco. */}
      <div className={kind === "store" ? "" : "mb-3 pb-3 border-b border-hairline"}>
        <p className="font-semibold text-fg">{labels.keyTitle}</p>
        <p className="mt-1">{labels.keyText}</p>
        <a href={checkout(STRIPE_CHECKOUT_URL)} aria-label={`${offer ? discountWeekPrice(labels.keyBuy) : labels.keyBuy}. ${labels.keyPayment}`} className="lemonsqueezy-button btn-primary mt-3 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full px-5 py-2 font-semibold"><span>{offer ? discountWeekPrice(labels.keyBuy) : labels.keyBuy}</span>{offer && regularPrice && <s className="offer-old text-xs" aria-hidden="true">{regularPrice}</s>}</a>
        <a href={checkout(CHECKOUT_URL)} data-direct-checkout data-checkout-choice className="ml-3 inline-flex min-h-[44px] items-center text-xs underline underline-offset-4 hover:text-fg">{labels.keyOther}</a>
      </div>
      {kind === "store" ? null : kind === "windows" ? (
        <>
          <p className="font-semibold text-fg">{labels.windowsHint}</p>
          <ol className="mt-2 space-y-1 list-decimal list-inside">
            <li>{labels.moreInfo}</li>
            <li>{labels.runAnyway}</li>
          </ol>
          <p className="mt-2 text-xs text-fg-3">{labels.noAdmin}</p>
        </>
      ) : (
        <>
          <p className="font-semibold text-fg">{labels.macHint}</p>
          <p className="mt-2">{labels.macAllow}</p>
          <p className="mt-2 text-xs text-fg-3">
            {labels.stepsBefore} <a href="#first-launch-mac" className="underline">{labels.stepsLink}</a>.
          </p>
        </>
      )}
      <p className="mt-3 pt-3 border-t border-hairline text-xs text-fg-3">
        {labels.help} <a href={DISCORD_URL} data-discord="hint" className="underline text-fg-2 hover:text-fg">Discord</a>.
      </p>
    </div>
  );
}
