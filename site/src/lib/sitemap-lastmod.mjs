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
  // Post-2.3.5 release: no-demo acquisition and activation copy (publish-date gate).
  "/windows/": "2027-01-02",
  "/de/windows/": "2027-01-02",
  "/es/windows/": "2027-01-02",
  "/fr/windows/": "2027-01-02",
  "/it/windows/": "2027-01-02",
  // Post-2.3.5 release: replace current preview promises in guides.
  "/live-wallpaper/": "2027-01-02",
  "/lyrics/": "2027-01-02",
  "/now-playing-widget/": "2027-01-02",
  "/playlist-transfer/": "2027-01-02",
  // Post-2.3.5 release: updated paid-license explanations across comparison pages.
  "/aesthetic-desktop-setup/": "2027-01-02",
  "/music-visualizer-mac/": "2027-01-02",
  "/notch/": "2027-01-02",
  "/screensaver/": "2027-01-02",
  "/vs/boring-notch/": "2027-01-02",
  "/vs/ibaila/": "2027-01-02",
  "/vs/lumn/": "2027-01-02",
  "/vs/notchnook/": "2027-01-02",
  "/vs/rainmeter/": "2027-01-02",
  "/vs/verci/": "2027-01-02",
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
