// Le schermate della home: una frase e un media ciascuna.
//
// Regole:
//  - ogni frase viene da una card di features.json (`cards`, gli id stanno in `from`), riscritta in
//    una riga; i nomi di look, temi e voci di menu sono quelli dell'app (repo linerfm):
//    look del widget src/widget.jsx:1998, menu src/widget.jsx:1042 (Play on), 1946 (Source),
//    1977 (Search), 1987-1990 (Create playlist, Find playlist, Optimize, Add tracks),
//    2007-2008 (Dynamic color, Canvas video); temi di notch e screensaver
//    sidecar/linerfm/ui/src/notch/themes.ts:82-234; ⇧⌘S src/widget.jsx:2020;
//  - due tipi di media, entrambi veri: le riprese del telefono dell'owner (`kind: "phone"`,
//    verticali, da .planning/social-v2/work/takes/ph8698|ph8700|ph8701) e, dal 24/10/2026 su
//    richiesta dell'owner, le catture della UI VERA del prodotto (`kind: "screen"`): widget,
//    notch, screensaver e finestra AI resi in Chromium dal codice dell'app con
//    .planning/site-v2/site-takes.cjs, con brani e copertine vere. Mai mockup disegnati;
//  - `glow`: i due colori della luce attorno al media, presi dalla ripresa (la luce che si vede
//    nel video, o la copertina che suona). Mai il verde: il verde e' delle azioni;
//  - `media: null` = il media non esiste ancora: la schermata e' pronta ma non va in pagina.

import type { Messages } from "../i18n";
import english from "../i18n/en.json";
import type { Cue } from "../lib/style-cues";

export interface Take {
  /** "phone": ripresa verticale del telefono; "screen": cattura orizzontale della UI vera. */
  kind?: "phone" | "screen";
  /** Video: percorso dell'mp4 in public/; il poster e' lo stesso nome in .jpg. */
  video?: string;
  /** Immagine ferma, quando c'e' solo un fotogramma buono. */
  image?: string;
  alt: string;
  caption: string;
}

export interface FeatureScreenData {
  id: string;
  /** Etichetta piccola sopra il titolo. */
  eyebrow?: string;
  title: string;
  /** Parte finale del titolo, accesa nel colore della luce. */
  halo?: string;
  /** Stili e funzioni veri, con i nomi dell'app. */
  chips?: string[];
  /** Quando lo stile di un chip entra nel video (secondi, misurati sui fotogrammi): il chip si
   *  accende mentre lo stile è in onda e un clic porta il video lì. I chip senza cue restano testo. */
  cues?: Cue[];
  /** I due colori della luce ai bordi del media. */
  glow?: [string, string];
  line: string;
  /** Id delle card di features.json da cui vengono le frasi. */
  from: string[];
  media: Take | null;
  /** Per le schermate senza media: la registrazione che serve. */
  wanted?: string;
}

export const FEATURE_SCREENS: FeatureScreenData[] = [
  {
    id: "colors",
    eyebrow: english.colors.eyebrow,
    title: english.colors.title,
    halo: english.colors.halo,
    line: english.colors.line,
    from: ["live-desktop", "dynamic-color", "desktop-cover"],
    // la luce ciano attorno al portatile nella ripresa, il rosa della copertina di Lucid Dreams
    glow: ["#5ad1ff", "#ff6fa8"],
    media: {
      kind: "phone",
      video: "media/colors.mp4",
      alt: english.colors.alt,
      caption: english.colors.caption,
    },
  },
  {
    id: "looks",
    eyebrow: english.looks.eyebrow,
    // dieci stili delle copertine: FLOW_STYLES in sidecar/linerfm/ui/src/desktop/style.ts:93 (1.9.0)
    title: english.looks.title,
    halo: english.looks.halo,
    line: english.looks.line,
    chips: ["Cover Flow", "Arc", "Artist", "Dial", "Vinyl", "Polaroid", "Jewel case", "Wall", "Tilt", "Slices"],
    // covers.mp4 (28/11/2026, 1.9.0): il desktop vero dell'app (desktop-harness.cjs, pagine /desktop e
    // /desktop-ui della 1.9.0) a 1440x900 con scala 2, ritaglio 864x504 su copertine e barra, nativo
    // 1728x1008. Uno stile ogni 2,5 s (75 fotogrammi a 30 fps), da Blinding Lights a SICKO MODE a 0,6 s di
    // ognuno. Brani, artisti e copertine veri (scratchpad desk/real.cjs: art-real/ al posto dei brani finti).
    cues: [{ label: "Cover Flow", at: 0 }, { label: "Arc", at: 2.5 }, { label: "Artist", at: 5 }, { label: "Dial", at: 7.5 },
      { label: "Vinyl", at: 10 }, { label: "Polaroid", at: 12.5 }, { label: "Jewel case", at: 15 }, { label: "Wall", at: 17.5 },
      { label: "Tilt", at: 20 }, { label: "Slices", at: 22.5 }],
    from: ["desktop-bar-buttons", "desktop-arc", "desktop-artist", "desktop-dial", "desktop-move-panels", "vinyl-covers", "desktop-covers-1-9"],
    glow: ["#ff8a3d", "#e8c25a"],
    media: {
      kind: "screen",
      video: "media/covers.mp4",
      alt: english.looks.alt,
      caption: english.looks.caption,
    },
  },
  {
    id: "styles",
    eyebrow: english.styles.eyebrow,
    title: english.styles.title,
    halo: english.styles.halo,
    line: english.styles.line,
    chips: ["Drift", "Bokeh", "Halo", "Silk", "Ticker", "Spine", "Credits", "Collage", "Warp", "Horizon", "Orbit", "VHS", "Punch"],
    // styles.mp4 (28/11/2026, 1.9.0): il desktop vero dell'app (desktop-harness.cjs) a schermo intero,
    // 1440x900 con scala 2, ridotto a 1728x1080. Uno stile ogni 2,5 s, da Blinding Lights a SICKO MODE a 1 s
    // di ognuno, brani e copertine veri.
    // Le copertine (Polaroid, Jewel case, Wall, Tilt, Slices) sono in covers.mp4, sezione "looks".
    cues: [{ label: "Drift", at: 0 }, { label: "Bokeh", at: 2.5 }, { label: "Halo", at: 5 }, { label: "Silk", at: 7.5 },
      { label: "Ticker", at: 10 }, { label: "Spine", at: 12.5 }, { label: "Credits", at: 15 }, { label: "Collage", at: 17.5 }, { label: "Warp", at: 20 }, { label: "Horizon", at: 23.5 }, { label: "Orbit", at: 27 }, { label: "VHS", at: 30.5 }, { label: "Punch", at: 34.5 }],
    from: ["desktop-ambient-light", "desktop-big-title", "screensaver-desktop"],
    glow: ["#e06f4f", "#e8c25a"],
    media: {
      kind: "screen",
      video: "media/styles.mp4",
      alt: english.styles.alt,
      caption: english.styles.caption,
    },
  },
  {
    id: "widget",
    eyebrow: english.widget.eyebrow,
    title: english.widget.title,
    halo: english.widget.halo,
    line: english.widget.line,
    chips: ["Glass", "Cinematic", "Minimal", "Compact", "Pill", "Receipt", "Tape", "Terminal", "Click wheel", "Mini TV"],
    // widget.mp4 (28/11/2026, 1.9.0): gli otto temi di THEME_CHOICES (src/widget.jsx:933) che suonano
    // brani veri, resi da site-takes.cjs (take wanim) a scala 4 su sfondo trasparente e posati al centro
    // dello stesso fondale 1888x1440. Scala uniforme chiesta dall'owner: ogni look ridotto o ingrandito
    // finché la radice della sua area fa 700 px (sempre da scala 4, quindi mai ingrandito oltre i pixel
    // resi); Terminal resta alla sua grandezza. 3 s a tema, il brano cambia a 1,2 s di ognuno. Cinematic
    // (take wcine) mostra il canvas vero di Spotify: Righteous di Juice WRLD, poi Good Morning di Kanye West
    // (url da /api/canvas della dev app il 28/11, video dal CDN canvaz.scdn.co).
    cues: [{ label: "Glass", at: 0 }, { label: "Cinematic", at: 3 }, { label: "Minimal", at: 6 },
      { label: "Compact", at: 9 }, { label: "Pill", at: 12 }, { label: "Receipt", at: 15 },
      { label: "Tape", at: 18 }, { label: "Terminal", at: 21 }, { label: "Click wheel", at: 24 }, { label: "Mini TV", at: 28 }],
    from: ["widget", "terminal-theme", "ai-playlists", "widget-themes-1-9"],
    glow: ["#69c1ea", "#ff6b8b"],
    media: {
      kind: "screen",
      video: "media/widget.mp4",
      alt: english.widget.alt,
      caption: english.widget.caption,
    },
  },
  {
    id: "edge-light",
    eyebrow: english["edge-light"].eyebrow,
    title: english["edge-light"].title,
    halo: english["edge-light"].halo,
    line: english["edge-light"].line,
    chips: ["Fireflies", "Waves"],
    cues: [{label: "Fireflies", at: 0}, {label: "Waves", at: 5.5}],
    from: ["edge-light-custom", "live-desktop"],
    // la luce gialla della ripresa
    glow: ["#ffd54a", "#ff8a5c"],
    media: {
      kind: "phone",
      video: "media/light.mp4",
      alt: english["edge-light"].alt,
      caption: english["edge-light"].caption,
    },
  },
  {
    id: "notch",
    eyebrow: english.notch.eyebrow,
    title: english.notch.title,
    halo: english.notch.halo,
    line: english.notch.line,
    chips: ["Artwork", "Onyx", "Glass", "Vinyl", "Midnight"],
    // notch.mp4 (25/10 pomeriggio, owner da iPhone: notch tagliata, temi non cliccabili): striscia
    // 960x426 larga quanto la sezione. 0-8,4 s ripresa vera (IMG_8758.MOV da 6 a 14,4 s, ritaglio sul
    // pannello, tema Artwork), poi i cinque temi dalla UI dell'app (il notch.mp4 di prima della PR #9,
    // cue verificati allora fotogramma per fotogramma, qui spostati di 8,4 s).
    cues: [{ label: "Artwork", at: 0 }, { label: "Onyx", at: 10.0 }, { label: "Glass", at: 11.4 },
      { label: "Vinyl", at: 12.8 }, { label: "Midnight", at: 14.83 }],
    from: ["notch-hover", "karaoke", "vinyl-midnight-themes"],
    glow: ["#39b0ea", "#a18cff"],
    media: {
      kind: "screen",
      video: "media/notch.mp4",
      alt: english.notch.alt,
      caption: english.notch.caption,
    },
  },
  {
    id: "screensaver",
    eyebrow: english.screensaver.eyebrow,
    title: english.screensaver.title,
    halo: english.screensaver.halo,
    line: english.screensaver.line,
    chips: ["Artwork", "Onyx", "Glass", "Vinyl", "Midnight", "Flip"],
    // screensaver.mp4 (24/10, sera): controlli visibili, i cinque stili cliccati sul selettore vero
    // ai tempi qui sotto, poi SICKO MODE a 7,1 s. Senza controlli gli stili differivano quasi solo
    // nella forma della copertina e l'owner non li vedeva.
    cues: [{ label: "Artwork", at: 0 }, { label: "Onyx", at: 1.6 }, { label: "Glass", at: 3.2 },
      { label: "Vinyl", at: 4.8 }, { label: "Midnight", at: 6.4 }, { label: "Flip", at: 8.5 }],
    from: ["screensaver", "vinyl-midnight-themes", "screensaver-desktop"],
    glow: ["#ff8a3d", "#ff4f6d"],
    media: {
      kind: "screen",
      video: "media/screensaver.mp4",
      alt: english.screensaver.alt,
      caption: english.screensaver.caption,
    },
  },
  {
    id: "ai-playlists",
    eyebrow: english["ai-playlists"].eyebrow,
    title: english["ai-playlists"].title,
    halo: english["ai-playlists"].halo,
    line: english["ai-playlists"].line,
    chips: ["ChatGPT", "Claude", "Create playlist", "Find playlist", "Add tracks", "Optimize", "Copy to…", "Align playlists"],
    cues: [{ label: "ChatGPT", at: 0 }, { label: "Claude", at: 8 },
      { label: "Create playlist", at: 16 }, { label: "Add tracks", at: 21.45 },
      { label: "Find playlist", at: 26.35 }, { label: "Optimize", at: 31.65 },
      { label: "Align playlists", at: 36.9 }, { label: "Copy to…", at: 45.9 }],
    from: ["ai-playlists", "discover", "curator", "track-stats", "skip-based-removals", "copy-playlists", "apple-music-library"],
    glow: ["#ff8a5c", "#b38cff"],
    media: {
      kind: "screen",
      video: "media/ai.mp4",
      alt: english["ai-playlists"].alt,
      caption: english["ai-playlists"].caption,
    },
  },
  {
    id: "search",
    eyebrow: english.search.eyebrow,
    // titolo con le parole dell'owner (24/10)
    title: english.search.title,
    halo: english.search.halo,
    line: english.search.line,
    from: ["search", "search-filters"],
    glow: ["#9cc8ff", "#c8b4ff"],
    media: {
      kind: "phone",
      video: "media/search.mp4",
      alt: english.search.alt,
      // scorciatoie: src-tauri/src/lib.rs:7359 nel repo dell'app
      caption: english.search.caption,
    },
  },
  {
    id: "lyrics",
    title: english.lyrics.title, line: english.lyrics.line,
    chips: ["Cascade", "Slam", "Dust"],
    cues: [{ label: "Cascade", at: 0 }, { label: "Slam", at: 5 }, { label: "Dust", at: 10 }],
    glow: ["#e6bb78", "#81b2cd"],
    from: ["lyrics-every-source", "karaoke"],
    media: { kind: "screen", video: "media/lyrics.mp4", alt: english.lyrics.alt, caption: english.lyrics.caption },
  },
  {
    id: "lyric-styles",
    eyebrow: english["lyric-styles"].eyebrow,
    title: english["lyric-styles"].title,
    halo: english["lyric-styles"].halo,
    line: english["lyric-styles"].line,
    chips: ["Stickers", "Word wall", "Symbols"],
    // riprese dell'owner del 24/12/2026 (2.2.0); tempi misurati sui fotogrammi
    cues: [{ label: "Stickers", at: 0 }, { label: "Word wall", at: 4 }, { label: "Symbols", at: 7.7 }],
    from: ["desktop-lyrics-stickers", "desktop-lyrics-wall", "desktop-lyrics-symbols"],
    // l'arancio degli adesivi, il rosa delle parole di Symbols
    glow: ["#e8916f", "#f0a0b0"],
    media: {
      kind: "phone",
      video: "media/lyric-styles.mp4",
      alt: english["lyric-styles"].alt,
      caption: english["lyric-styles"].caption,
    },
  },
  {
    id: "source",
    title: "Switch the source with one click.",
    line: "Spotify, Apple Music, YouTube Music, Amazon Music or the browser player, from the widget menu. The whole app follows.",
    from: ["youtube-music", "soundcloud"],
    media: null,
    wanted: "QuickTime, 5 s: menu del widget, riga Source, clic da Spotify a YouTube, il widget cambia.",
  },
];

/** Una riga, senza media: le cose vere che non hanno (ancora) una schermata. Nomi dalle card. */
export const ALSO = Object.values(english.also);

/** "a, b and c" */
export const listJoin = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

const localizedIds = ["lyrics", "lyric-styles", "colors", "looks", "styles", "widget", "edge-light", "notch", "screensaver", "ai-playlists", "search"] as const;

export function localizedFeatureScreens(copy: Messages): FeatureScreenData[] {
  return FEATURE_SCREENS.map((screen) => {
    const id = localizedIds.find((id) => id === screen.id);
    if (!id || !screen.media) return screen;
    const { eyebrow, title, halo, line, alt, caption } = copy[id];
    return { ...screen, eyebrow, title, halo, line, media: { ...screen.media, alt, caption } };
  });
}
