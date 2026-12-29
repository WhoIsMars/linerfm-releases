// Astro's shared public client entry. Static import, exactly one module-level init.
import { analytics } from "@heycatch/sdk";
import { bindNamedClicks } from "../lib/heycatch-clicks";
import { allowsHeyCatch, HEYCATCH_CONSENT_EVENT, sanitizeHeyCatchEvent } from "../lib/heycatch-privacy";

function consentAllowed(): boolean {
  let storage: Storage | null = null; try { storage = localStorage; } catch { /* no consent */ }
  const dnt = navigator.doNotTrack === "1" || (navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl === true;
  return allowsHeyCatch(storage, location.search, dnt);
}
// SDK 0.8.6's shared production PostHog token is public in the npm artifact.
// Opt-out can leave a sessionStorage record; remove only this SDK's own record.
const SDK_STORAGE_PREFIX = "ph_phc_oiDt6uXiBiEA2aT43SMzMAFE9D4gMVkRP3BtvYRsmHqe";
function clearSdkStorage() {
  try { for (const suffix of ["_posthog", "_window_id", "_primary_window_exists"]) sessionStorage.removeItem(SDK_STORAGE_PREFIX + suffix); } catch { /* unavailable */ }
}
if (!consentAllowed()) clearSdkStorage();
analytics.init({
  projectKey: "hck_pk_LiF28ivea7h3QOiSNqWJbKYI_jVr05KR",
  install: { framework: "astro", frameworkVersion: "6", agent: "codex" },
  site: "landing", // Native Mac/Windows product is separate from this marketing website.
  requestBatching: false, // Full page navigations, including iOS Safari.
  optOutCapturingByDefault: true,
  collectIp: false,
  respectDnt: true,
  persistence: "sessionStorage",
  maskAllElementAttributes: true,
  beforeSend: (event) => consentAllowed() ? sanitizeHeyCatchEvent(event) : null,
});
// No identity or payment events: the website has no authenticated account, and the
// independent license Worker owns actual payments. Named click intent below is not a sale.
let capturing: boolean | undefined;
function reconcileConsent() {
  const allowed = consentAllowed();
  if (allowed === capturing) return;
  capturing = allowed;
  if (allowed) analytics.optInCapturing();
  else {
    analytics.optOutCapturing();
    clearSdkStorage();
  }
}
reconcileConsent();
window.addEventListener(HEYCATCH_CONSENT_EVENT, reconcileConsent);
window.addEventListener("storage", reconcileConsent);
window.addEventListener("pageshow", reconcileConsent);

// SDK documents analytics.trackEvent(name, boundedProperties); same consent gate
// and beforeSend scrubber as all other captures. No extra storage or identities.
bindNamedClicks(document, consentAllowed, (name, properties) => analytics.trackEvent(name, properties));
