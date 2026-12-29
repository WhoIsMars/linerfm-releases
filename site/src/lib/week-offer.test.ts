import { describe, expect, it } from "vitest";
import { checkoutOfferHref, isWeekOffer, weekOfferEnd, weekOfferRemaining, weekOfferStart } from "./week-offer";
import { CHECKOUT_URL } from "../config/links";

describe("actual promo window", () => {
  it("uses Jan 5 at 08:00 UTC and only runs during the exact seven days", () => {
    expect(new Date(weekOfferEnd).toISOString()).toBe("2027-01-05T08:00:00.000Z");
    expect(weekOfferRemaining(weekOfferStart - 1)).toBeNull();
    expect(weekOfferRemaining(weekOfferStart)).toEqual(["07", "00", "00", "00"]);
    expect(weekOfferRemaining(weekOfferStart + 1234)).toEqual(["06", "23", "59", "59"]);
    expect(weekOfferRemaining(weekOfferEnd - 1)).toEqual(["00", "00", "00", "01"]);
    expect(weekOfferRemaining(weekOfferEnd)).toBeNull();
    expect(isWeekOffer(weekOfferEnd)).toBe(false);
  });
  it("marks an offered purchase without losing provider, campaign, SID or consent", () => {
    const link = `${CHECKOUT_URL}?provider=stripe&checkout%5Bcustom%5D%5Bsrc%5D=youtube&checkout%5Bcustom%5D%5Bsid%5D=abc&checkout%5Bcustom%5D%5Btt_consent%5D=1`;
    const active = new URL(checkoutOfferHref(link, true));
    expect(active.searchParams.get("offer")).toBe("week999");
    const expired = new URL(checkoutOfferHref(active.href, false));
    expect(expired.searchParams.has("offer")).toBe(false);
    expect(expired.href).toBe(link);
  });
});
