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

describe("combined daily trend", () => {
  const html = PAGE.slice(PAGE.indexOf("function heroHtml("), PAGE.indexOf("async function overview("));
  function render(readable: boolean) {
    const chart = (rows: Record<string, number | string>[], series: {k: string}[], options: {sales: string | null, tip: (row: unknown) => string}) =>
      JSON.stringify({ series: series.map(({k}) => k), sales: options.sales, tip: options.tip(rows[0]) });
    const output = Function("areaChart", "N", "sum", "dm", html + "; return heroHtml;")(
      chart, String, (rows: number[]) => rows.reduce((a, b) => a + b, 0), String,
    )([{day: "2026-12-05", visits: 81, downloads: 17, sales: 2}], readable) as string;
    return output;
  }
  it("shows both traffic lines and sales markers together", () => {
    const output = render(true);
    expect(output).toContain('"series":["visits","downloads"],"sales":"sales"');
    expect(output).toContain("81 site visits");
    expect(output).toContain("17 downloads");
    expect(output).toContain("2 paid orders");
    expect(output).not.toContain("data-hero");
  });
  it("does not imply zero sales when the data is unavailable", () => {
    const output = render(false);
    expect(output).toContain('"sales":null');
    expect(output).toContain("Paid orders unavailable");
    expect(output).not.toContain("2 paid orders");
  });
});

describe("dashboard work views", () => {
  it("uses readable semantic styles and direct paths to pending work", () => {
    expect(PAGE).toContain('--ok:#53e6a3');
    expect(PAGE).toContain('--onair:#ff818a');
    expect(PAGE).toContain('data-tone="warn"');
    expect(PAGE).toContain('href="#queue-reels"');
    expect(PAGE).toContain('if (!feed.length)');
    expect(PAGE).toContain('Past decisions');
    expect(PAGE).toContain('Waiting for comparison');
    expect(PAGE).toContain('Computers by country');
  });
});
