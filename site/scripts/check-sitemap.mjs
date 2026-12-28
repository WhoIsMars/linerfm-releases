// Run after the static build. Sitemap entries must agree with the rendered pages.
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
const read = path => readFileSync(new URL("../dist/" + path, import.meta.url), "utf8");
const urls = file => [...read(file).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]));
const base = new URL(".", urls("sitemap-index.xml")[0]);
const pages = urls("sitemap-index.xml").flatMap(map => urls(map.pathname.slice(base.pathname.length)));
for (const url of pages) {
  const html = read(url.pathname.slice(base.pathname.length) + "index.html");
  assert(!/<meta[^>]*name="robots"[^>]*noindex/i.test(html), "noindex in sitemap: " + url);
  assert(html.includes('rel="canonical" href="' + url + '"'), "canonical mismatch: " + url);
}
for (const path of ["windows/", "it/windows/", "es/windows/", "de/windows/", "fr/windows/", "lyrics/", "vs/rainmeter/", "now-playing-widget/"]) {
  assert(pages.some(url => url.href === new URL(path, base).href), "Missing " + path);
}
console.log(pages.length + " canonical, indexable sitemap URLs");
