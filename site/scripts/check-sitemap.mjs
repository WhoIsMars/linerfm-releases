// Run after the static build. Sitemap entries must agree with the rendered pages.
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { PAGE_LASTMOD, sitemapLastmod } from "../src/lib/sitemap-lastmod.mjs";
const read = path => readFileSync(new URL("../dist/" + path, import.meta.url), "utf8");
const urls = file => [...read(file).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]));
const base = new URL(".", urls("sitemap-index.xml")[0]);
const childMaps = urls("sitemap-index.xml").map(map => read(map.pathname.slice(base.pathname.length)));
const entries = childMaps.flatMap(xml => [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, entry]) => ({
  url: new URL(entry.match(/<loc>([^<]+)<\/loc>/)[1]),
  lastmods: [...entry.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(([, date]) => date),
})));
const pages = entries.map(({url}) => url);
assert.equal(new Set(pages.map(url => url.href)).size, pages.length, "Duplicate sitemap URLs");
const verifiedDates = new Set();
for (const {url, lastmods} of entries) {
  const expected = sitemapLastmod(url.href, base.pathname);
  assert.equal(lastmods.length, expected ? 1 : 0, "Missing or unexpected lastmod: " + url);
  if (expected) {
    const date = lastmods[0];
    assert(date === expected || date === new Date(expected).toISOString(), "Unreviewed lastmod: " + url);
    assert(Date.parse(date) <= Date.now(), "Future lastmod: " + url);
    verifiedDates.add("/" + url.pathname.slice(base.pathname.length));
  }
}
assert.deepEqual([...verifiedDates].sort(), Object.keys(PAGE_LASTMOD).sort(), "Reviewed routes missing from sitemap");
for (const url of pages) {
  const html = read(url.pathname.slice(base.pathname.length) + "index.html");
  assert(!/<meta[^>]*name="robots"[^>]*noindex/i.test(html), "noindex in sitemap: " + url);
  assert(html.includes('rel="canonical" href="' + url + '"'), "canonical mismatch: " + url);
}
for (const path of ["windows/", "it/windows/", "es/windows/", "de/windows/", "fr/windows/", "lyrics/", "vs/rainmeter/", "now-playing-widget/"]) {
  assert(pages.some(url => url.href === new URL(path, base).href), "Missing " + path);
}
console.log(pages.length + " canonical, indexable sitemap URLs; " + verifiedDates.size + " verified lastmod dates");
