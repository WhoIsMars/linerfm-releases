import { describe, expect, it } from "vitest";
import { PAGE_LASTMOD, sitemapLastmod, sitemapRoute } from "./sitemap-lastmod.mjs";

describe("reviewed sitemap modification dates", () => {
  it("only contains canonical route shapes and real, non-future calendar dates", () => {
    for (const [route, date] of Object.entries(PAGE_LASTMOD)) {
      expect(route).toMatch(/^\/(?:[a-z0-9-]+\/)*$/);
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(date).toISOString().slice(0, 10)).toBe(date);
      expect(Date.parse(date)).toBeLessThanOrEqual(Date.now());
      expect(sitemapLastmod(`https://linerfm.xyz${route}`)).toBe(date);
    }
  });
  it("distinguishes known content from unknown or non-indexable routes", () => {
    expect(sitemapLastmod("https://linerfm.xyz/lyrics/")).toBe("2027-01-02");
    expect(sitemapLastmod("https://linerfm.xyz/privacy/")).toBe("2027-01-02");
    for (const path of ["/changelog/", "/new-guide/", "/thanks/", "/pay/", "/feedback/", "/it/feedback/", "/tt/", "/bye/", "/newsletter/confirm/", "/newsletter/unsubscribe/", "/dodo/v1/terms/", "/dodo/v1/privacy/", "/dodo/v1/refunds/", "/a/"])
      expect(sitemapLastmod(`https://linerfm.xyz${path}`)).toBeUndefined();
  });
  it("handles the legacy GitHub project base without affecting other routes", () => {
    expect(sitemapRoute("https://whoismars.github.io/linerfm-releases/", "/linerfm-releases")).toBe("/");
    expect(sitemapLastmod("https://whoismars.github.io/linerfm-releases/de/windows/", "/linerfm-releases")).toBe("2027-01-02");
    expect(sitemapLastmod("https://whoismars.github.io/linerfm-releases-other/lyrics/", "/linerfm-releases")).toBeUndefined();
  });
});
