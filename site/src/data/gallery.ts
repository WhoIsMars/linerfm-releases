const shot = (label: string, image = label.toLowerCase().replaceAll(" ", "")) => ({ label, image });

export const galleries = {
  launch: [shot("LinerFM 2.0", "desktop"), shot("Claude", "both0"), shot("ChatGPT", "both1"), shot("Drafts", "settings-drafts"), shot("Scenes", "saved"), shot("Sound · Mac", "sound")],
  widget: [shot("Click wheel", "widget-clickwheel"), shot("Mini TV", "widget-tv")],
  colors: ["White", "Cover", "Gradient", "Neon", "Contrast", "Iridescent", "Chrome", "Outline", "Retro", "Glitch", "Fire", "Aurora", "Holo", "Long shadow", "Frost", "Duotone"]
    .map(label => shot(label, label === "Contrast" ? "complement" : undefined)),
  lyrics: [shot("Stack"), shot("Wheel"), shot("Word"), shot("Fill"), shot("Cascade"), shot("Slam", "lyrics-slam"), shot("Dust", "lyrics-dust")],
  styles: [shot("Horizon", "ambient-horizon"), shot("Orbit", "ambient-orbit"), shot("Warp", "ambient-warp"), shot("VHS"), shot("Punch")],
  screensaver: [shot("Flip", "screensaver-flip")],
};
