import { describe, expect, it } from "vitest";
import { PAGE } from "../src/dash/page";

describe("redesigned private dashboard", () => {
  it("uses a focused overview with an aggregate endpoint and Today's metrics", () => {
    const overview = PAGE.slice(PAGE.indexOf("function todayRender("), PAGE.indexOf("// provenienza delle visite"));
    expect(overview).toContain('api("/api/today?');
    expect(overview).toContain('"downloads", "Downloads"');
    expect(overview).toContain('"orders", "Paid orders"');
    expect(overview).toContain('"gross", "Gross revenue"');
    expect(overview).toContain("Since your last visit");
    expect(overview).not.toContain("salesSummary");
    expect(overview).not.toContain("Feedback log");
    expect(PAGE).toContain("Gross sales by provider");
    expect(PAGE).toContain("Balances &amp; net sales");
  });
  it("keeps the Overview neutral and limits metric motion to browsers that permit it", () => {
    expect(PAGE).not.toContain("signal-record");
    expect(PAGE).toContain("--today-surface:#141414");
    expect(PAGE).toContain("(prefers-reduced-motion:no-preference)");
  });
});

describe("combined daily trend", () => {
  const html = PAGE.slice(PAGE.indexOf("function todayChart("), PAGE.indexOf("function bindTodayChart("));
  function render(state: string, value: number | null) {
    return Function("niceMax", "intTicks", "todayDate", "todayText", "N", "esc", html + "; return todayChart;")(
      Number, () => [0, 100], String, (v: number | null) => v == null ? "Unavailable" : String(v), String, String,
    )([{ day: "2026-12-05", visits: 81, downloads: 17, orders: { state, value } }]) as string;
  }
  it("shows both traffic lines and a separately scaled order marker with all three values in the tooltip", () => {
    const output = render("complete", 2);
    expect(output).toContain('class="today-line visits"');
    expect(output).toContain('class="today-line downloads"');
    expect(output).toContain('class="today-order-track"');
    expect(output).toContain('>2</b>');
    expect(output).toContain("Site visits: 81\nDownloads: 17\nPaid orders: 2");
  });
  it("shows missing orders as unavailable and labels partial order markers", () => {
    expect(render("unavailable", null)).toContain("Paid orders: Unavailable");
    expect(render("unavailable", null)).not.toContain("</b>");
    expect(render("partial", 1)).toContain("Paid orders: 1 (partial)");
  });
});

describe("dashboard work views", () => {
  it("uses readable semantic styles and direct paths to pending work", () => {
    expect(PAGE).toContain('--ok:#63e69f');
    expect(PAGE).toContain('--onair:#ff858e');
    expect(PAGE).toContain('data-tone="problem"');
    expect(PAGE).toContain('href="#queue-reels"');
    expect(PAGE).toContain('if (!feed.length)');
    expect(PAGE).toContain('Past decisions');
    expect(PAGE).toContain('Waiting for comparison');
    expect(PAGE).toContain('Computers by country');
  });
});

it("classifies first opens separately from failures and paid orders", () => {
  const group = Function(PAGE.slice(PAGE.indexOf("function eventGroup(e)"), PAGE.indexOf("function eventCard(e)")) + ";return eventGroup")();
  expect(group({type:"access",kind:"trial",outcome:"new",tone:"warn"})).toBe("app");
  expect(group({type:"access",kind:"activate",outcome:"refused"})).toBe("issues");
  expect(group({type:"order",state:"pagato"})).toBe("orders");
  expect(group({type:"order",state:"rimborsato"})).toBe("issues");
  expect(group({type:"visit+download"})).toBe("site");
});
