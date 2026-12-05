import { describe, expect, it } from "vitest";
import { PAGE } from "../src/dash/page";

describe("redesigned private dashboard", () => {
  it("uses a focused overview without legacy metric grids", () => {
    const overview = PAGE.slice(PAGE.indexOf("async function overview("), PAGE.indexOf("// provenienza delle visite"));
    expect(overview).toContain("signalOverview");
    expect(overview).not.toContain('class="kpis6"');
    expect(overview).not.toContain("Visit to sale");
    expect(overview).not.toContain('api("/api/items');
    expect(PAGE).toContain("Lemon Squeezy gross");
    expect(PAGE).toContain("Stripe amounts and net payouts");
  });
  it("contains one deliberate record reveal and respects reduced motion", () => {
    expect(PAGE).toContain("signal-record");
    expect(PAGE).toContain("@keyframes signal-disc-in");
    expect(PAGE).toContain("prefers-reduced-motion: reduce");
  });
});
