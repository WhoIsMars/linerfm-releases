import { expect, it } from "vitest";
import { readCheckoutFunnel } from "../src/checkout-funnel";
import { PAGE } from "../src/dash/page";
import { sqliteD1 } from "./sqlite-d1";
const DAY=86400000, NOW=Date.UTC(2026,11,28,12);
const firstRun="CREATE TABLE first_run (device TEXT, step TEXT, ts INTEGER, country TEXT, PRIMARY KEY(device,step));";
const outcomes="CREATE TABLE checkout_outcomes (token TEXT PRIMARY KEY, provider TEXT, source TEXT, device TEXT, launched_at INTEGER, os TEXT, app_version TEXT, started_at INTEGER, created_at INTEGER, request_failed_at INTEGER, paid_at INTEGER, expired_at INTEGER, payment_failed_at INTEGER);";
const renderer = Function("N","esc","tsNice",PAGE.slice(PAGE.indexOf("function checkoutFunnelCard("),PAGE.indexOf("function notBoughtView("))+";return checkoutFunnelCard")(String,(x:unknown)=>String(x),String);
it("optional table absence leaves existing first-run coverage available, rather than zero outcomes",async()=>{
 const db=await sqliteD1(firstRun);
 await db.d1.prepare("INSERT INTO first_run VALUES ('anonymous1','launch',?,'US'),('anonymous1','buy_click',?,'US'),('anonymous1','buy_page',?,'US')").bind(NOW-12345,NOW-12344,NOW-12343).run();
 const result=await readCheckoutFunnel(db.d1,NOW);
 expect(result.devices).toEqual({opened:1,buy:1,choice:1,requested:0,created:0,activated:0});
 expect(result.countries).toEqual([{country:"US",launches:1,buy:1}]);
 expect(result.outcomes).toBeNull();
 const html=renderer(result);
 expect(html).toContain("Confirmed checkout outcome tracking is not available yet");
 expect(html).toContain("Top countries");
 expect(html).not.toContain("anonymous1");
});
it("aggregates unique known computers across providers and distinguishes outcomes without sending identifiers",async()=>{
 const db=await sqliteD1(firstRun+outcomes);
 const add=async(token:string, provider:string,device:string|null, when:number,values:(number|null)[])=>db.d1.prepare("INSERT INTO checkout_outcomes VALUES (?,?,'app',?,?,'windows','2.3.1',?,?,?,?,?,?)")
   .bind(token,provider,device,when-2*DAY,when,...values).run();
 const t=NOW-2*DAY;
 await add("paid-secret","stripe","private-device",t,[t,null,t+1,t+2,t+3]); // paid wins
 await add("pending-secret","lemon","private-device",t,[t,null,null,null,null]);
 await add("expired-secret","stripe",null,t,[t,null,null,t+1,null]);
 await add("error-secret","stripe",null,NOW-12345,[null,NOW-12344,null,null,null]);
 const result=await readCheckoutFunnel(db.d1,NOW);
 expect(result.outcomes?.distinct).toContainEqual({period:"mature",knownDevices:1,paidDevices:1});
 expect(result.outcomes?.groups).toContainEqual(expect.objectContaining({period:"mature",provider:"stripe",attempts:2,created:2,paid:1,expired:1,paymentFailed:0,unresolved:0}));
 expect(result.outcomes?.groups).toContainEqual(expect.objectContaining({period:"mature",provider:"lemon",attempts:1,created:1,paid:0,unresolved:1}));
 expect(result.outcomes?.groups).toContainEqual(expect.objectContaining({period:"recent",provider:"stripe",attempts:1,created:0,requestErrors:1}));
 expect(JSON.stringify(result)).not.toMatch(/secret|private-device/);
 const html=renderer(result);
 expect(html).toContain("Not necessarily abandoned");
 expect(html).toContain("7 preceding days");
 expect(html).toContain("Last 24 hours");
 expect(html).toContain("1 distinct known computers");
});
