import {describe,it,expect} from "vitest";
import {handleFeedback, handleFeedbackInbox, cleanupFeedback, FEEDBACK_DAY_LIMIT, FEEDBACK_RETENTION} from "../src/feedback";
import worker from "../src/index";
import schema from "../schema.sql?raw";
import migration from "../migrations/0008_website_feedback.sql?raw";
import {sqliteD1} from "./sqlite-d1";
const NOW=Date.UTC(2026,11,29,18), DAY=86400000;
const ORIGIN="https://linerfm.xyz", ROOT="https://linerfm-site-stats.piccoletto.workers.dev";
const BODY={category:"idea",platform:"mac",locale:"en",message:"A useful private suggestion",email:"",website:""};
const req=(payload:unknown=BODY,opts:{origin?:string; method?:string; ip?:string; type?:string}={})=>{
 const method=opts.method??"POST";
 return new Request(ROOT+"/feedback",{method,headers:{Origin:opts.origin??ORIGIN,"Content-Type":opts.type??"text/plain",...(opts.ip===undefined?{"CF-Connecting-IP":"203.0.113.1"}:opts.ip?{"CF-Connecting-IP":opts.ip}:{})},...(method==="POST"?{body:typeof payload==="string"?payload:JSON.stringify(payload)}:{})});
};
const setup=async()=>{
 const db=await sqliteD1(schema);
 const keys:string[]=[];
 const env={DB:db.d1,FEEDBACK_ENABLED:"1",NOTIFY_NUMBERS:"off",DASH_PASSWORD:"synthetic-pass",LEAD_LIMIT:{limit:async({key}:{key:string})=>{keys.push(key);return {success:true}}}};
 return {db,env,keys,send:(body:unknown=BODY,now=NOW)=>handleFeedback(req(body),env,now),rows:()=>db.all("SELECT * FROM website_feedback")};
};
describe("private site feedback API",()=>{
 it("migration is idempotent on a new DB and schema is constrained",async()=>{
  const db=await sqliteD1(migration);db.exec(migration);
  expect(db.all("PRAGMA table_info(website_feedback)").map(x=>x.name)).toEqual(["id","ts","category","platform","locale","message","reply_email"]);
  expect(()=>db.exec("INSERT INTO website_feedback (id,ts,category,platform,locale,message) VALUES ('id',1,'invalid','','en','hello')")).toThrow();
 });
 it("accepts anonymous private feedback with a random receipt, optional reply and no PII/analytics fields",async()=>{
  const s=await setup();
  const r=await s.send();expect(r.status).toBe(201);expect(r.headers.get("Cache-Control")).toBe("no-store");expect(r.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  const x=await r.json() as {receipt:string};expect(x.receipt).toMatch(/^[0-9a-f-]{36}$/);
  expect(Object.keys(x)).toEqual(["receipt"]);
  expect(s.rows()[0]).toEqual({id:x.receipt,ts:NOW,category:"idea",platform:"mac",locale:"en",message:BODY.message,reply_email:null});
  const reply=await s.send({...BODY,category:"bug",platform:"windows",locale:"it",email:"Synthetic@Example.test"});
  expect(reply.status).toBe(201);expect((await reply.json() as {receipt:string}).receipt).not.toBe(x.receipt);
  expect(s.rows().some(r=>r.reply_email==="synthetic@example.test")).toBe(true);
  expect(s.keys).toEqual(["feedback:203.0.113.1","feedback:203.0.113.1"]);
  expect(s.db.all("SELECT * FROM leads")).toEqual([]);expect(s.db.all("SELECT * FROM newsletter_signups")).toEqual([]);expect(s.db.all("SELECT * FROM hits")).toEqual([]);
 });
 it("rejects foreign/missing origins, non-POST, non-plain content, unavailable rate limiter, feature disabled",async()=>{
  const s=await setup();
  expect((await handleFeedback(req(BODY,{origin:"https://evil.example"}),s.env,NOW)).status).toBe(403);
  expect((await handleFeedback(req(BODY,{origin:""}),s.env,NOW)).status).toBe(403);
  expect((await handleFeedback(req(BODY,{method:"GET"}),s.env,NOW)).status).toBe(405);
  expect((await handleFeedback(req(BODY,{type:"application/json"}),s.env,NOW)).status).toBe(415);
  expect((await handleFeedback(req(BODY,{ip:""}),s.env,NOW)).status).toBe(429);
  expect((await handleFeedback(req(),{...s.env,LEAD_LIMIT:undefined},NOW)).status).toBe(503);
  expect((await handleFeedback(req(),{...s.env,FEEDBACK_ENABLED:"0"},NOW)).status).toBe(503);
  s.env.LEAD_LIMIT.limit=async()=>({success:false});
  expect((await s.send()).status).toBe(429);expect(s.rows()).toEqual([]);
 });
 it("rejects malformed, oversized, invalid category/platform/locale/email, honeypot, foreign fields and controls",async()=>{
  const s=await setup();
  for(const payload of ["not json","null","[]","x".repeat(12*1024),{...BODY,message:"x".repeat(2001)},{...BODY,message:" a "},{...BODY,message:"valid\u0000text"},{...BODY,category:"other"},{...BODY,platform:"ios"},{...BODY,locale:"xx"},{...BODY,website:"filled by bot"},{...BODY,email:"foo"},{...BODY,device:"nope"}]){
   expect((await s.send(payload)).status).toBe(400);
  }
  expect(s.rows()).toEqual([]);
 });
 it("atomically caps the UTC day even with concurrent requests from other clients",async()=>{
  const s=await setup();
  const results=await Promise.all(Array.from({length:FEEDBACK_DAY_LIMIT+3},(_,i)=>s.send({...BODY,message:"Synthetic feedback #"+i},NOW)));
  expect(results.filter(x=>x.status===201).length).toBe(FEEDBACK_DAY_LIMIT);
  expect(results.filter(x=>x.status===429).length).toBe(3);
  expect(s.rows()).toHaveLength(FEEDBACK_DAY_LIMIT);
  expect((await s.send(BODY,NOW+DAY)).status).toBe(201);
 });
 it("fails closed when DB rejects storage without leaking body, and route matches actual Worker",async()=>{
  const s=await setup();
  const broken=await handleFeedback(req(),{...s.env,DB:{prepare:()=>{throw new Error("secret internal error")}} as unknown as D1Database},NOW);
  expect(broken.status).toBe(503);expect(await broken.text()).toBe("");
  const routed=await worker.fetch(req(),s.env);expect(routed.status).toBe(201);
 });
});
describe("authenticated private inbox and expiration",()=>{
 const auth="Basic "+btoa("owner:synthetic-pass");
 const inbox=(authorization?:string,query="",method="GET")=>new Request(ROOT+"/dashboard/feedback-inbox"+query,{method,headers:authorization?{Authorization:authorization}:{}});
 it("never exposes unauthenticated data or writes, safely escapes content, excludes expired records",async()=>{
  const s=await setup();
  await s.send({...BODY,message:"<script>alert('x')</script> <a href='https://evil.example/'>private</a>",email:"synthetic@example.test"});
  await s.send({...BODY,message:"EXPIRED MESSAGE"},NOW-FEEDBACK_RETENTION);
  for(const a of [undefined,"Basic "+btoa("owner:wrong")]){
   const r=await handleFeedbackInbox(inbox(a),s.env,NOW);expect(r.status).toBe(401);expect(await r.text()).not.toContain("private");
  }
  expect((await handleFeedbackInbox(inbox(auth,"","POST"),s.env,NOW)).status).toBe(405);
  expect((await handleFeedbackInbox(inbox(auth,"?page=100"),s.env,NOW)).status).toBe(400);
  const res=await handleFeedbackInbox(inbox(auth),s.env,NOW);
  expect(res.status).toBe(200);expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  const content=await res.text();
  expect(content).toContain("&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;");
  expect(content).not.toContain("<script>");expect(content).not.toContain("<a href='https://evil.example/");
  expect(content).toContain("synthetic@example.test");expect(content).not.toContain("EXPIRED MESSAGE");
  const actual=await worker.fetch(inbox(auth),s.env);expect(actual.status).toBe(200);
  const control=await worker.fetch(new Request(ROOT+"/dashboard",{headers:{Authorization:auth}}),s.env);
  expect(control.status).toBe(200);
  expect(await control.text()).toContain('href="/dashboard/feedback-inbox"');
  const anonymousControl=await worker.fetch(new Request(ROOT+"/dashboard"),s.env);
  expect(anonymousControl.status).toBe(401);
  expect(await anonymousControl.text()).not.toContain("feedback-inbox");
 });
 it("honors the existing 90-day cutoff even with feedback disabled and the actual scheduled route",async()=>{
  const s=await setup();
  await s.send({...BODY,message:"expired exactly at cutoff"},NOW-FEEDBACK_RETENTION);
  await s.send({...BODY,message:"expired earlier"},NOW-FEEDBACK_RETENTION-DAY);
  await s.send({...BODY,message:"still active"},NOW-FEEDBACK_RETENTION+1);
  s.env.FEEDBACK_ENABLED="0";
  const promises:Promise<unknown>[]=[];
  const event={scheduledTime:NOW,cron:"0 */6 * * *"} as ScheduledController;
  const ctx={waitUntil(p:Promise<unknown>){promises.push(p);}} as ExecutionContext;
  await worker.scheduled(event,s.env,ctx);await Promise.all(promises);
  expect(s.rows().map(r=>r.message)).toEqual(["still active"]);
  await cleanupFeedback(s.env,NOW+1);expect(s.rows()).toEqual([]);
 });
});
