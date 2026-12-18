import {expect,it} from "vitest";
import {PAGE} from "../src/dash/page";
it("separates the current offer and target from historic revenue",()=>{
 expect(PAGE).toContain("Current license");
 expect(PAGE).toContain("€13.49");
 expect(PAGE).toContain("€10.00 net target");
 expect(PAGE).toContain("Gross per paid order");
 expect(PAGE).toContain("<dt>Net total</dt>");
 expect(PAGE).toContain("Lemon Squeezy net is an estimate");
});
