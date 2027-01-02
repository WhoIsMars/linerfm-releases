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
it("offers a primary Buy action and keeps direct download secondary on entry pages", () => {
  const button = readFileSync("src/components/BuyCTA.astro", "utf8");
  expect(button).toContain("href={STRIPE_CHECKOUT_URL}");
  expect(button).toContain("lemonsqueezy-button btn-primary");
  expect(button).toContain("copy.hero.oneTime");
  for (const name of ["Hero", "Download", "LandingPage", "WindowsPage", "VersusPage"]) {
    const source = readFileSync("src/components/" + name + ".astro", "utf8");
    expect(source).toContain("<BuyCTA");
    expect(source).toContain("<CheckoutShortcuts");
    expect(source).toMatch(/secondary|btn-ghost/);
  }
  for (const name of ["Nav", "Pricing"]) {
    const source = readFileSync("src/components/" + name + ".astro", "utf8");
    expect(source).toContain("href={STRIPE_CHECKOUT_URL}");
    expect(source).toContain("lemonsqueezy-button btn-primary");
  }
  const hero = readFileSync("src/components/Hero.astro", "utf8");
  expect(hero.indexOf("<BuyCTA")).toBeLessThan(hero.indexOf("<DownloadButton"));
});

it("does not advertise the removed in-app preview as a current feature", () => {
  const { cards } = JSON.parse(readFileSync("src/data/features.json", "utf8"));
  expect(cards.find((card: {id:string}) => card.id === "demo")).toBeUndefined();
});
