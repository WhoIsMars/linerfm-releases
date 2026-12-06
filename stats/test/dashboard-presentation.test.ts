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
    expect(overview.slice(0, overview.indexOf("async function renderOverviewHistory"))).not.toContain("salesSummary");
    expect(overview).toContain('api("/api/overview-history"');
    expect(overview).toContain("salesSummary(overviewHistory.sales, overviewHistory)");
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

describe("restored combined daily trend", () => {
  const html = PAGE.slice(PAGE.indexOf("function heroHtml("), PAGE.indexOf("function bindOverviewChart("));
  function render(state: string, value: number | null) {
    return Function("areaChart", "N", "sum", "dm", html + "; return heroHtml;")(
      (rows: { sales: number | null }[], series: { k: string; c: string }[], options: { sales: string | null; tip: (row: unknown) => string }) =>
        JSON.stringify({ series, sales: options.sales, tip: options.tip(rows[0]) }),
      String, (rows: number[]) => rows.reduce((a, b) => a + b, 0), String,
    )([{ day: "2026-12-05", visits: 81, downloads: 17, orders: { state, value } }]) as string;
  }
  it("uses the previous chart and series colors with the seven- and thirty-day windows", () => {
    const output = render("complete", 2);
    expect(output).toContain('Last 7 days above · Chart: last 30 days');
    expect(output).toContain('"k":"visits","label":"Site visits","c":"var(--s1)"');
    expect(output).toContain('"k":"downloads","label":"Downloads","c":"var(--s2)"');
    expect(output).toContain('"sales":"sales"');
    expect(output).toContain('81 site visits\\n17 downloads\\n2 paid orders');
  });
  it("shows missing orders as unavailable and labels partial order markers", () => {
    expect(render("unavailable", null)).toContain('"sales":null');
    expect(render("unavailable", null)).toContain("Paid orders unavailable");
    expect(render("partial", 1)).toContain("1 paid orders (partial)");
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
