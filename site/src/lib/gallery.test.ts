import { expect, it } from "vitest";
import { existsSync } from "node:fs";
import { lyricColors, lyricStyles } from "../data/gallery";
import { FEATURE_SCREENS } from "../data/home";

it("lists all colors and lyric styles and ships video for every demo", () => {
  expect(new Set(lyricColors).size).toBe(16);
  expect(new Set(lyricStyles).size).toBe(7);
  for (const {media} of FEATURE_SCREENS) {
    if (!media) continue;
    expect(media.video).toMatch(/\.mp4$/);
    expect(existsSync("public/" + media.video), media.video).toBe(true);
    expect(existsSync("public/" + media.video!.replace(".mp4", ".jpg"))).toBe(true);
  }
});
