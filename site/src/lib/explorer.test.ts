import { expect, it } from "vitest";
import { FEATURE_SCREENS } from "../data/home";
import { readFileSync } from "node:fs";

it("places the new looks inside their playable families", () => {
  for (const [id, labels] of Object.entries({
    widget: ["Terminal", "Click wheel", "Mini TV"],
    screensaver: ["Midnight", "Flip"],
    styles: ["Warp", "Orbit", "Horizon", "VHS", "Punch"],
    lyrics: ["Cascade", "Slam", "Dust"],
    "lyric-styles": ["Stickers", "Word wall", "Symbols"],
    "ai-playlists": ["Claude", "ChatGPT", "Create playlist"],
  })) {
    const screen = FEATURE_SCREENS.find(s => s.id === id);
    expect(screen?.media?.video).toMatch(/\.mp4$/);
    expect(screen?.chips).toEqual(expect.arrayContaining(labels));
    expect(screen?.cues?.map(c => c.label)).toEqual(expect.arrayContaining(labels));
  }
});
it("offers checkout in each purchasing area, filled only next to the price", () => {
  for (const name of ["Nav", "Hero", "Pricing", "Download"]) {
    const source = readFileSync("src/components/" + name + ".astro", "utf8");
    expect(source).toMatch(/href=\{CHECKOUT_URL\} class="lemonsqueezy-button/);
    expect(/class="lemonsqueezy-button btn-primary/.test(source)).toBe(name === "Pricing");
  }
});
