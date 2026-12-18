import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
it("quotes the checkout amount in every language and the search offer", () => {
  for (const lang of ["en", "it", "es", "fr", "de"]) {
    const copy = readFileSync("src/i18n/" + lang + ".json", "utf8");
    expect(copy).toMatch(/13[.,]49/);
    expect(copy).not.toMatch(/€\s?10\b|\b10\s?€/);
  }
  expect(readFileSync("src/layouts/BaseLayout.astro", "utf8")).toContain(
    'price: "13.49"',
  );
});
