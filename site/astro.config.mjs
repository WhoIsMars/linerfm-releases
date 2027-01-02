// @ts-check
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { sitemapLastmod } from "./src/lib/sitemap-lastmod.mjs";
import tailwindcss from "@tailwindcss/vite";

// GitHub Pages project site: SITE=https://whoismars.github.io BASE=/linerfm-releases
// Custom domain (live):      SITE=https://linerfm.xyz        BASE=/  (set in deploy-pages.yml)
const SITE = process.env.PUBLIC_SITE_URL || "https://whoismars.github.io";
const BASE = process.env.PUBLIC_BASE_PATH || "/linerfm-releases";

export default defineConfig({
  site: SITE,
  base: BASE,
  // Match the noindex pages for social redirects, uninstall and purchase confirmation.
  integrations: [react(), sitemap({ filter: (page) => !/\/(tt|bye|thanks|feedback|pay)\/?$/.test(page) && !/\/pay\/(apple|google)\/?$/.test(page) && !/\/newsletter\/(confirm|unsubscribe)\/?$/.test(page) && !/\/dodo\/v[0-9]+\/(terms|privacy|refunds)(?:\/index\.html)?\/?$/.test(page) && !/\/[a-z0-9]\/?$/.test(page), serialize: (item) => {
    const lastmod = sitemapLastmod(item.url, BASE);
    return lastmod ? { ...item, lastmod } : item;
  } })],
  // lenis va pre-ottimizzato: scoperto a meta' caricamento, il dev server ricaricava la pagina e i test
  // in browser andavano in timeout sul primo goto.
  // assetsInlineLimit 0: gli script piccoli (video, consenso) vanno in file a parte invece che dentro
  // l'HTML, che per la home ha un tetto di 60 KB (seconda passata, 24/10/2026: era a 59,9 KB).
  vite: { plugins: [tailwindcss()], optimizeDeps: { include: ["lenis"] }, build: { assetsInlineLimit: 0 } },
});
