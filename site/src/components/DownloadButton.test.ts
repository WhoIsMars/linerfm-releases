import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import DownloadButton from "./DownloadButton";
import { MS_STORE_URL, RELEASES_LATEST_URL } from "../config/links";
import { messages, locales } from "../i18n";

it("offers the Store first and a localized alternative before release data arrives", () => {
  for (const locale of locales) {
    const labels = messages(locale).installer;
    const html = renderToStaticMarkup(createElement(DownloadButton, { preferWindows: true, labels }));
    expect([...html.matchAll(/href="([^"]+)"/g)].map(match => match[1])).toEqual([
      MS_STORE_URL, RELEASES_LATEST_URL,
    ]);
    expect(html).toContain(labels.fallback);
    expect(html).not.toContain(labels.exe);
  }
});
