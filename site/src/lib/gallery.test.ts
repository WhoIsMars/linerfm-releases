import { expect, it } from "vitest";
import { existsSync } from "node:fs";
import { lyricColors, lyricStyles } from "../data/gallery";
import { FEATURE_SCREENS } from "../data/home";

it("lists all colors and lyric styles and ships video for every demo", () => {
  expect(new Set(lyricColors).size).toBe(16);
  expect(new Set(lyricStyles).size).toBe(34); // LYRICS_STYLE_GROUPS dell'app, 2.2.0
  for (const {media} of FEATURE_SCREENS) {
    if (!media) continue;
    expect(media.video).toMatch(/\.mp4$/);
    expect(existsSync("public/" + media.video), media.video).toBe(true);
    expect(existsSync("public/" + media.video!.replace(".mp4", ".jpg"))).toBe(true);
  }
});

it("offers more than 100 lyric combinations and names the actual edge styles", () => {
  expect(new Set(lyricColors).size * new Set(lyricStyles).size).toBeGreaterThan(100);
  const lights = FEATURE_SCREENS.find(s => s.id === "edge-light");
  expect(lights?.cues).toEqual([{label:"Fireflies",at:0},{label:"Waves",at:5.5}]);
});
