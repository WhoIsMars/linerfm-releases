// Named funnel events are deliberate website click intents, never downloads
// completed, actual app demos, license activations or paid orders.
// Only bounded values are transmitted. No link, text, ID, or arbitrary DOM data.
import { CHECKOUT_LINK_SELECTOR, CHECKOUT_URL, MS_STORE_URL } from "../config/links";

type Placement = "nav" | "hero" | "pricing" | "download" | "works_with" | "install_hint";
type Platform = "macos_apple_silicon" | "macos_intel" | "windows";
type NamedClick =
  | { name: "buy_clicked"; properties: { placement: Placement; provider: "choice" | "stripe" | "lemon"; price_shown?: 9.99 | 13.49; currency?: "EUR" } }
  | { name: "download_clicked"; properties: { platform: Platform; destination: "microsoft_store" | "github_installer" } };

function buyPlacement(a: HTMLAnchorElement): Placement {
  if (a.closest("[data-nav]")) return "nav";
  if (a.closest("[data-offer-managed]")) return "install_hint";
  if (a.closest("#pricing")) return "pricing";
  if (a.closest("#download")) return "download";
  if (a.closest("#works-with")) return "works_with";
  return "hero"; // shared hero on home, Windows, versus and search landings
}

function visiblePrice(a: HTMLAnchorElement): 9.99 | 13.49 | undefined {
  // For a direct payment shortcut the current amount is on the adjacent Buy
  // control. Ignore crossed-out prior prices and any arbitrary checkout params.
  const source = a.hasAttribute("data-direct-checkout")
    ? (a.closest("[data-offer-managed]") ?? a.closest("section"))?.querySelector<HTMLAnchorElement>("a.lemonsqueezy-button")
    : a;
  if (!source || !source.getClientRects().length) return;
  const amount = source.querySelector(".purchase-amount span") ?? source.querySelector(":scope > span");
  const label = amount?.textContent ?? source.textContent ?? "";
  const number = label.match(/€\s*(9[.,]99|13[.,]49)|(9[.,]99|13[.,]49)\s*€/);
  const price = (number?.[1] ?? number?.[2])?.replace(",", ".");
  return price === "9.99" ? 9.99 : price === "13.49" ? 13.49 : undefined;
}

function downloadProperties(arch: string | null, url: URL): Extract<NamedClick, {name:"download_clicked"}>["properties"] | undefined {
  if (arch === "windows-store" && url.origin + url.pathname === MS_STORE_URL)
    return { platform: "windows", destination: "microsoft_store" };
  // Only actual installer links: a generic releases page is not a selected platform/download.
  if (url.origin !== "https://github.com" ||
      !/^\/WhoIsMars\/linerfm-releases\/releases\/download\//.test(url.pathname)) return;
  const platform = arch === "apple-silicon" && /_aarch64\.dmg$/i.test(url.pathname) ? "macos_apple_silicon"
    : arch === "intel" && /_(?:x64|x86_64)\.dmg$/i.test(url.pathname) ? "macos_intel"
    : arch === "windows" && /\.exe$/i.test(url.pathname) ? "windows" : undefined;
  if (platform) return { platform, destination: "github_installer" };
}

export function namedClick(target: EventTarget | null): NamedClick | undefined {
  if (!(target instanceof Element)) return;
  const a = target.closest<HTMLAnchorElement>(`${CHECKOUT_LINK_SELECTOR}, a[data-heycatch-download]`);
  if (!a || a.closest("[hidden],[aria-disabled='true'],.ph-no-capture") || !a.getClientRects().length) return;
  let url: URL;
  try { url = new URL(a.href); } catch { return; }
  if (a.matches(CHECKOUT_LINK_SELECTOR) && url.origin + url.pathname === CHECKOUT_URL) {
    const price = visiblePrice(a);
    const provider = url.searchParams.get("provider");
    return { name: "buy_clicked", properties: {
      placement: buyPlacement(a),
      provider: provider === "stripe" || provider === "lemon" ? provider : "choice",
      ...(price === undefined ? {} : { price_shown: price, currency: "EUR" as const }),
    } };
  }
  const properties = downloadProperties(a.getAttribute("data-heycatch-download"), url);
  if (properties) return { name: "download_clicked", properties };
}

/** Installed only by the already-consent-gated SDK entry, never by noindex pages. */
export function bindNamedClicks(root: Pick<Document,"addEventListener">, allowed: () => boolean, capture: (name: NamedClick["name"], properties: NamedClick["properties"]) => void) {
  root.addEventListener("click", (event) => {
    // Programmatic .click() / synthetic dispatch isn't an actual user intent.
    if (!event.isTrusted || !allowed()) return;
    const named = namedClick(event.target);
    if (!named) return;
    try { capture(named.name, named.properties); } catch { /* never block navigation */ }
  }, true);
}
