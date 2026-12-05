import { expect, it } from "vitest";
import { instagramGains, recordInstagram } from "../src/social-snapshots";
it("treats the first observation as a baseline and does not invent readings in gaps",()=>{
  const past={at:Date.UTC(2026,11,5,11),views:{a:100,b:300}};
  const later={at:Date.UTC(2026,11,8,11),views:{a:113,b:295,c:800}};
  const series=recordInstagram(recordInstagram([],past),later);
  expect([...instagramGains(series)]).toEqual([["2026-12-08",13]]);
  expect(recordInstagram(series,past)).toBe(series);
});
