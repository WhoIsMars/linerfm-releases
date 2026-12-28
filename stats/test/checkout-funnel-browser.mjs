import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const file=await readFile(new URL("../src/dash/page.ts",import.meta.url),"utf8");
const html=JSON.parse(file.slice(file.indexOf("export const PAGE = ")+"export const PAGE = ".length).trim().slice(0,-1));
const origin="https://funnel.example.test", now=Date.UTC(2026,11,28,12);
const group={period:"mature",provider:"stripe",source:"app",os:"windows",appVersion:"2.3.1",cohort:"returning",attempts:6,created:4,paid:1,requestErrors:2,expired:1,paymentFailed:0,unresolved:2,unknown:0};
const data={devices:{opened:20,buy:5,choice:5,requested:1,created:1,activated:0},countries:[{country:"IN",launches:24,buy:3},{country:"US",launches:11,buy:6}],outcomes:{firstTracked:now-2*86400000,groups:[group],distinct:[{period:"mature",knownDevices:4,paidDevices:1}]}};
const browser=await chromium.launch({channel:"chrome"});
try {
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]) {
  const page=await browser.newPage({viewport,reducedMotion:"reduce"});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  let fixture=data;
  await page.route(origin+"/**",async route=>{
   const url=new URL(route.request().url());
   if(url.pathname==="/dashboard") return route.fulfill({contentType:"text/html",body:html});
   if(url.pathname==="/dashboard/api/overview") return route.fulfill({json:{local:{},numbers:{data:{dash:{checkoutFunnel:fixture}},loading:false,at:"28 Dec"}}});
   return route.fulfill({json:[]});
  });
  await page.goto(origin+"/dashboard#trials");
  const card=page.locator("#checkout-funnel");
  await card.getByRole("heading",{name:"Checkout funnel"}).waitFor();
  await card.getByText("Paid checkouts",{exact:true}).first().waitFor();
  assert.ok((await card.innerText()).includes("Not necessarily abandoned"));
  assert.ok((await card.innerText()).includes("Confirmed expired"));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true,"dashboard horizontal overflow");
  await card.getByText("Top countries · new computers in last 7 days").click();
  assert.ok((await card.innerText()).includes("US"));
  fixture={...data,outcomes:null};
  await page.getByRole("button",{name:"Refresh",exact:true}).click();
  await card.getByText("Confirmed checkout outcome tracking is not available yet.",{exact:false}).waitFor();
  assert.deepEqual(errors,[]);
  await page.close();
 }
} finally { await browser.close(); }
console.log("Checkout funnel desktop/mobile browser smoke passed.");
