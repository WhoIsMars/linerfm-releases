// Testi comuni alle pagine di confronto con iBaila, Lumn e Verci (VersusPage.astro).

/** Quando la pagina dell'altra app non parla di una funzione: mai "non ce l'ha". */
export const NOT_ON_PAGE = "Not on its page";

export const OUR_APPS =
  "Spotify, Apple Music, YouTube Music, SoundCloud and Amazon Music on the Mac. On Windows: Spotify, and YouTube, YouTube Music and SoundCloud playing in your browser";

export const VERSUS_FAQ = [
  { q: "Which music apps does LinerFM follow?", a: `${OUR_APPS}.` },
  { q: "Mac or Windows?", a: "Both: macOS 11 or later, and Windows 10 and 11. On Windows it installs from the Microsoft Store." },
  { q: "How much is it?", a: "€13.49 once, no subscription, with every feature. Before you buy, you can play a 3-minute demo with your own song, once per computer." },
];
