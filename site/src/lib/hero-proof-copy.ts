import type { Locale } from "../i18n";

export const heroProofCopy = {
  en: {
    lead: "Change the track, change your desktop. Live lyrics, individual display looks and playlist tools for Mac and Windows.",
    chaptersLabel: "Watch real LinerFM features",
    chapters: ["Overview", "Find & play", "Different screens", "Playlist tools"],
    description: "On Windows, a real track search changes the desktop artwork. A physical two-screen setup shows different looks. In the native playlist tool, the user selects tracks.",
    caption: "Real recordings · AI playlist tools require your own key and a supported music account.",
  },
  it: {
    lead: "Cambia brano, cambia desktop. Testi live, stili per ogni schermo e strumenti per playlist su Mac e Windows.",
    chaptersLabel: "Guarda le funzioni reali di LinerFM",
    chapters: ["Panoramica", "Cerca e ascolta", "Schermi diversi", "Playlist"],
    description: "Su Windows, la ricerca di un brano cambia la grafica del desktop. Due schermi reali mostrano stili diversi. Nell’app, l’utente seleziona i brani della playlist.",
    caption: "Riprese reali · Le playlist AI richiedono una chiave personale e un account musicale supportato.",
  },
  es: {
    lead: "Cambia de canción, cambia tu escritorio. Letras en directo, estilos para cada pantalla y herramientas de listas en Mac y Windows.",
    chaptersLabel: "Ve las funciones reales de LinerFM",
    chapters: ["Vista general", "Busca y escucha", "Pantallas distintas", "Listas"],
    description: "En Windows, buscar una canción cambia la imagen del escritorio. Dos pantallas reales muestran estilos diferentes. En la app, el usuario selecciona canciones.",
    caption: "Grabaciones reales · Las listas con IA requieren tu propia clave y una cuenta musical compatible.",
  },
  fr: {
    lead: "Changez de morceau, changez de bureau. Paroles en direct, styles par écran et outils de playlists sur Mac et Windows.",
    chaptersLabel: "Découvrez les fonctions réelles de LinerFM",
    chapters: ["Vue d’ensemble", "Chercher et écouter", "Écrans distincts", "Playlists"],
    description: "Sous Windows, une recherche de morceau change l’image du bureau. Deux écrans réels montrent des styles différents. Dans l’application, l’utilisateur sélectionne des titres.",
    caption: "Captures réelles · Les playlists IA nécessitent votre propre clé et un compte musical compatible.",
  },
  de: {
    lead: "Neuer Song, neuer Desktop. Live-Songtexte, eigene Looks je Bildschirm und Playlist-Tools für Mac und Windows.",
    chaptersLabel: "Echte LinerFM-Funktionen ansehen",
    chapters: ["Überblick", "Suchen & hören", "Zwei Bildschirme", "Playlist-Tools"],
    description: "Unter Windows wechselt eine Titelsuche das Desktopbild. Zwei reale Bildschirme zeigen unterschiedliche Looks. In der App wählt der Nutzer Playlist-Titel aus.",
    caption: "Echte Aufnahmen · KI-Playlists benötigen einen eigenen Schlüssel und ein unterstütztes Musikkonto.",
  },
} satisfies Record<Locale, {lead: string; chaptersLabel: string; chapters: string[]; description: string; caption: string}>;
