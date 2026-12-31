import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { mediaSize } from "./media-dimensions";

// Ogni video in public/video e public/media deve avere le sue dimensioni censite: senza, la
// pagina non dichiara width e height e il layout salta quando il file arriva.
const dir = (d: string) => fileURLToPath(new URL(`../../public/${d}/`, import.meta.url));
const mp4s = ["video", "media"].flatMap((d) => readdirSync(dir(d)).filter((f) => f.endsWith(".mp4")).map((f) => `${d}/${f}`));

// Larghezza e altezza della traccia video, dal box "tkhd" dell'mp4 (16.16 a virgola fissa negli
// ultimi 8 byte del box): niente ffprobe, così il test gira ovunque.
function trackSize(file: string): { width: number; height: number } {
  const buf = readFileSync(fileURLToPath(new URL(`../../public/${file}`, import.meta.url)));
  for (let i = buf.indexOf("tkhd"); i > 0; i = buf.indexOf("tkhd", i + 4)) {
    const end = i - 4 + buf.readUInt32BE(i - 4);
    const width = Math.round(buf.readUInt32BE(end - 8) / 65536), height = Math.round(buf.readUInt32BE(end - 4) / 65536);
    if (width > 0 && height > 0) return { width, height };
  }
  throw new Error(`no video track in ${file}`);
}

describe("mediaSize", () => {
  it.each(mp4s)("knows the size of %s", (file) => {
    const size = mediaSize(file);
    expect(size?.width).toBeGreaterThan(0);
    expect(size?.height).toBeGreaterThan(0);
  });

  // Un video ritagliato con le misure vecchie: la cornice avrebbe il rapporto sbagliato.
  // Tolleranza di 1 px: ai.mp4 ha pixel appena non quadrati (2431:2432), 1279,47 px a schermo.
  it.each(mp4s)("declares the real size of %s", (file) => {
    const real = trackSize(file), size = mediaSize(file);
    expect(Math.abs((size?.width ?? 0) - real.width), `width ${size?.width} vs ${real.width}`).toBeLessThanOrEqual(1);
    expect(Math.abs((size?.height ?? 0) - real.height), `height ${size?.height} vs ${real.height}`).toBeLessThanOrEqual(1);
  });
});

// Le riprese della home (24/10/2026): un tetto per tutta la cartella, video, poster e immagini.
// 6 MB fino all'11/11/2026; l'owner l'ha alzato a 8 per la schermata dei quattro look (1.6.0).
// 12 MB dal 28/11/2026: clip nitide a scala 2 chieste dall'owner (copertine, stili, widget, Copy/Align).
// 13 MB dal 25/12/2026: sezione degli stili di testo della 2.2.0.
describe("public/media", () => {
  it("stays under 13 MB in total", () => {
    const total = readdirSync(dir("media")).reduce((sum, f) => sum + statSync(dir("media") + f).size, 0);
    console.log(`public/media: ${(total / 1e6).toFixed(2)} MB`);
    expect(total).toBeLessThan(13_000_000);
  });
});

// The second hero film is a deferred optional feature video, not another initial
// home media request. Keep the four thumbnails and proof film within a separate
// 900 KB budget rather than silently raising the existing home media ceiling.
describe("deferred hero proofs", () => {
  it("keeps the secondary clip, poster and four stills under 900 KB", () => {
    const files = readdirSync(dir("video")).filter(f => /^(hero-proof-2026-12-31|hero-chapter-)/.test(f));
    expect(files).toHaveLength(6);
    expect(files.reduce((sum,f)=>sum+statSync(dir("video")+f).size,0)).toBeLessThan(900_000);
  });
});
