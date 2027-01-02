// Dates are the last verified substantial change to page content, structured data,
// or a meaningful page-level link. Never derive them from build time, incidental
// shared footer changes, mtime, or shallow checkout history. Update this reviewed
// map alongside meaningful edits; unknown/dynamic pages intentionally omit lastmod.
export const PAGE_LASTMOD = Object.freeze({
  // 2 Jan: mandatory consumer-rights and gift-refund corrections on the home pages.
  "/": "2027-01-02",
  // Translated consumer-rights and gift-refund corrections.
  "/de/": "2027-01-02",
  "/es/": "2027-01-02",
  "/fr/": "2027-01-02",
  "/it/": "2027-01-02",
  // 31 Dec: explicit paid-demo CTA on Windows (previous 5a31999 real footage and demo content).
  "/windows/": "2026-12-31",
  "/de/windows/": "2026-12-31",
  "/es/windows/": "2026-12-31",
  "/fr/windows/": "2026-12-31",
  "/it/windows/": "2026-12-31",
  // 47370c6 / 8af87a5 / e796be3 / 574fe89: new practical guide or hero proof.
  "/live-wallpaper/": "2026-12-31",
  "/lyrics/": "2026-12-31",
  "/now-playing-widget/": "2026-12-31",
  "/playlist-transfer/": "2026-12-31",
  // 8e596f2 main content + 04fdf5c payment-help link on these buying pages.
  "/aesthetic-desktop-setup/": "2026-12-30",
  "/music-visualizer-mac/": "2026-12-30",
  "/notch/": "2026-12-30",
  "/screensaver/": "2026-12-30",
  "/vs/boring-notch/": "2026-12-30",
  "/vs/ibaila/": "2026-12-30",
  "/vs/lumn/": "2026-12-30",
  "/vs/notchnook/": "2026-12-30",
  "/vs/rainmeter/": "2026-12-30",
  "/vs/verci/": "2026-12-30",
  // 2 Jan: statutory-rights correction and conditional Dodo disclosure.
  "/eula/": "2027-01-02",
  "/privacy/": "2027-01-02",
  // /changelog/ intentionally omitted: release feed is fetched in the browser,
  // can change independently of the website build, and has no static source date.
});

/** @param {string} url @param {string} [basePath] */
export function sitemapRoute(url, basePath = "/") {
  const prefix = basePath.replace(/\/?$/, "/");
  const path = new URL(url).pathname;
  return path.startsWith(prefix) ? "/" + path.slice(prefix.length) : undefined;
}

/** @param {string} url @param {string} [basePath] */
export function sitemapLastmod(url, basePath = "/") {
  const route = sitemapRoute(url, basePath);
  return route === undefined ? undefined : PAGE_LASTMOD[route];
}
