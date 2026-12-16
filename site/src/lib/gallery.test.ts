import { expect, it } from "vitest";
import { existsSync } from "node:fs";
import { galleries } from "../data/gallery";

it("ships the 2.0 previews alongside existing video cues", () => {
  expect(galleries.widget.map(item => item.label)).toEqual(["Click wheel", "Mini TV"]);
  expect(galleries.colors).toHaveLength(16);
  expect(galleries.lyrics).toHaveLength(7);
  for (const { image } of Object.values(galleries).flat()) {
    expect(existsSync("public/media/v2/" + image + ".webp"), image).toBe(true);
  }
});
