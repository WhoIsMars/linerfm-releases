import { describe, expect, it } from "vitest";
import { locales, messages } from "../i18n";
import { previewCopy } from "./preview-copy";
import { heroChoice } from "./hero-download";
import { MS_STORE_URL, RELEASES_LATEST_URL } from "../config/links";

describe("paid acquisition labels", () => {
  for (const locale of locales) {
    it(`${locale}: download label, paid license without trial promise, unchanged installers and Store routing`, () => {
      const p = previewCopy(locale);
      expect(p.action).toBe(messages(locale).installer.product);
      expect(p.paid.toLowerCase()).not.toMatch(/preview|d[eé]mo/);
      expect(p.paid.toLowerCase()).toMatch(/license|licen[csz]|lizenz/);
      expect(p.email.toLowerCase()).not.toMatch(/d[eé]mo/);
      expect(p.paid).not.toBe(messages(locale).hero.fullLicense);
      const previous = messages(locale).installer;
      expect(p.installer).toEqual({ ...previous, product:p.action, mac:`${p.action} · Mac`, windows:`${p.action} · Windows` });
      const dmgs = { appleSilicon: null, intel: null };
      const before = heroChoice(true,dmgs,null,previous);
      const after = heroChoice(true,dmgs,null,p.installer);
      expect(after.primary.href).toBe(before.primary.href);
      expect(after.primary.href).toBe(MS_STORE_URL);
      expect(after.primary.label).toContain(p.action);
      expect(p.installer.fallback).toBe(previous.fallback);
      expect(RELEASES_LATEST_URL).toMatch(/^https:\/\/github\.com\//);
    });
  }
});
