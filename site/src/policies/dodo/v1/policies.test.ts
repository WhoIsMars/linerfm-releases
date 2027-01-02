import { describe, expect, it } from "vitest";
import terms from "./terms/index.html?raw";
import privacy from "./privacy/index.html?raw";
import refunds from "./refunds/index.html?raw";
import {getStaticPaths,GET} from "../../../pages/dodo/v1/[page]/index.html.ts";

const docs={terms,privacy,refunds};
describe("immutable standalone Dodo information pages",()=>{
  it.each(Object.entries(docs))("%s is versioned, independently localizable, private to search and inert",(_name,html)=>{
    expect(html).toContain("Policy version 1 · 2027-01-02");
    expect(html).toContain('name="robots" content="noindex, nofollow"');
    expect(html).toContain('name="referrer" content="no-referrer"');
    for (const [id,lang] of [["en","en"],["it","it"],["pl","pl"],["pt","pt-BR"]]) {
      expect(html).toContain(`href="#${id}"`);
      expect(html).toContain(`<section id="${id}" lang="${lang}"`);
      const section=html.split(`<section id="${id}"`)[1].split("</section>")[0];
      expect(section).toContain("hello@linerfm.xyz");
      expect(section.length).toBeGreaterThan(1000);
    }
    expect(html).not.toMatch(/<script\b|<form\b|<iframe\b|<img\b|checkout\.dodopayments\.com|\/v1\/dodo\/start|pay now|paga ora/i);
  });
  it("serves exact static bytes with no settings or feature flag",async()=>{
    const paths=getStaticPaths();expect(paths.map(x=>x.params.page)).toEqual(["terms","privacy","refunds"]);
    for(const entry of paths){const response=GET({props:entry.props});expect(response.headers.get("content-type")).toContain("text/html");expect(await response.text()).toBe(docs[entry.params.page as keyof typeof docs]);}
  });
  it("does not assert active payment, remove mandatory remedies or promise all unpaid proof deletion",()=>{
    expect(terms).toContain("This policy does not itself make Dodo checkout available.");
    expect(terms).toContain("Do not proceed if required information is missing.");
    expect(refunds).toContain("Nothing here limits mandatory consumer rights");
    expect(refunds).toContain("required contract confirmation on a durable medium");
    expect(refunds).toContain("Other markets may provide different periods and rights");
    expect(privacy).toContain("This cleanup does not delete affirmative proof or linked orders");
    expect(privacy).toContain("which must be disclosed before checkout");
    expect(privacy).toContain("EU standard contractual clauses");
    expect(privacy).toContain("Immediate-delivery choices are not consent to marketing");
  });
});
