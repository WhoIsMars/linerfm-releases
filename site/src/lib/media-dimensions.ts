// Dimensioni native dei media di public/. Servono a dichiarare width e height
// in pagina: senza, il layout salta quando il file arriva (CLS).
//
// Per rigenerare dopo aver rigirato un video o uno screenshot:
//   ffprobe -v error -select_streams v:0 -show_entries stream=width,height \
//           -of csv=p=0 public/video/<file>.mp4
//   sips -g pixelWidth -g pixelHeight public/screenshots/<file>.png

export type MediaSize = { width: number; height: number };

const SIZES: Record<string, MediaSize> = {
  "media/lyrics.mp4": { width: 960, height: 624 },
  // Riprese vere del telefono dell'owner (24/10/2026), ritagliate in verticale per la home.
  "media/hero.mp4": { width: 720, height: 1000 },
  "video/hero-proof-2026-12-31.mp4": { width: 960, height: 720 },
  "media/colors.mp4": { width: 720, height: 1000 },
  "media/lyric-styles.mp4": { width: 864, height: 728 },
  "media/light.mp4": { width: 720, height: 1000 },
  // search: inquadratura che segue la casella di ricerca (il telefono si muove), 24/10.
  "media/search.mp4": { width: 600, height: 440 },
  // notch: striscia sul pannello, ripresa vera (IMG_8758.MOV) e poi i cinque temi dalla UI (25/10).
  "media/notch.mp4": { width: 960, height: 426 },
  // Catture della UI vera (24/10/2026, .planning/site-v2/site-takes.cjs nel repo dell'app).
  "media/widget.mp4": { width: 1416, height: 1080 },
  // covers e styles: il desktop vero della 1.9.0 (desktop-harness.cjs) a scala 2 (28/11/2026).
  "media/covers.mp4": { width: 1152, height: 672 },
  "media/styles.mp4": { width: 1152, height: 720 },
  "media/screensaver.mp4": { width: 1280, height: 800 },
  "media/ai.mp4": { width: 1140, height: 840 },
  "video/clip-playlist-transfer.mp4": { width: 1140, height: 840 },
  "video/clip-notch.mp4": { width: 1200, height: 900 },
  "video/clip-screensaver.mp4": { width: 1200, height: 900 },
  "video/clip-search.mp4": { width: 1200, height: 900 },
  "video/clip-live-desktop.mp4": { width: 960, height: 960 },
  // Desktop intero registrato su un PC Windows con la 2.3.1 (28/12/2026), senza la barra di Windows.
  "video/clip-windows.mp4": { width: 1280, height: 684 },
  // Owner footage 30 Dec, Windows taskbar and complete widget Look changes.
  "video/windows-hero-2026-12-30.mp4": { width: 960, height: 540 },
  "screenshots/gatekeeper-1.png": { width: 1320, height: 800 },
  "screenshots/gatekeeper-2.png": { width: 586, height: 572 },
  "screenshots/gatekeeper-3.png": { width: 584, height: 702 },
};

/** Dimensioni native di un media, o undefined se non censito. */
export function mediaSize(src: string): MediaSize | undefined {
  return SIZES[src.replace(/^\//, "")];
}
