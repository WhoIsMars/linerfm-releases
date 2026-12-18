import { expect, it } from "vitest";
import { lemonEstimatedNet } from "../src/lemon-net";

// Real order 10185991 (02/12): total €10.70 with €0.70 tax, rate 1.08582113 USD per EUR.
// Fee: 6.5% of the total (5% + 1.5% outside the US) = 70c, plus $0.50 = 46c. Net = 1070 - 70 - 116.
const order = { cents: 1070, tax: 70, currency: "EUR", rate: 1.08582113 };

it("removes tax and the card fee from each Lemon order", () => {
  expect(lemonEstimatedNet([order])).toEqual([{ currency: "EUR", cents: 884 }]);
});

it("sums orders per currency", () => {
  expect(lemonEstimatedNet([order, { cents: 1000, tax: 0, currency: "EUR", rate: 1.073027 }]))
    .toEqual([{ currency: "EUR", cents: 884 + 1000 - 65 - 47 }]);
});

it("is unknown, not zero, when an order lacks its exchange rate", () => {
  expect(lemonEstimatedNet([{ ...order, rate: 0 }])).toBeNull();
  expect(lemonEstimatedNet([])).toEqual([]);
});
