import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import InstallHint from "./InstallHint";
import { locales, messages } from "../i18n";
import { CHECKOUT_URL } from "../config/links";

it("shows how to try a song before purchase for each installer and locale", () => {
  for (const locale of locales) {
    for (const arch of ["windows-store", "windows", "apple-silicon", "intel"]) {
      const html = renderToStaticMarkup(createElement(InstallHint, { arch, labels: messages(locale).installer }));
      const [instructions, purchase] = html.split('href="' + CHECKOUT_URL + '"');
      expect(instructions, locale + " " + arch).toContain("See it with your song");
      expect(instructions).toMatch(/3.min/i);
      expect(purchase).toBeTruthy();
    }
  }
});
