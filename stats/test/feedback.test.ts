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

describe("moderated public feedback board",()=>{
 const auth="Basic "+btoa("owner:synthetic-pass");
 const board=(page=1)=>new Request(ROOT+"/feedback/board?page="+page,{headers:{Origin:ORIGIN}});
 const admin=(receipt:string, action:string, reviewed=true, origin=ROOT, authorization=auth)=>new Request(ROOT+"/dashboard/feedback-inbox",{method:"POST",headers:{Authorization:authorization,Origin:origin,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({id:receipt,action,...(reviewed?{reviewed:"yes"}:{})})});
 const publicSetup=async()=>{const s=await setup();return {...s,env:{...s.env,FEEDBACK_BOARD_ENABLED:"1"}}};
 it("new migration is idempotent and prior private records have no consent",async()=>{
  const s=await setup();await s.send();
  const sql=(await import("../migrations/0009_website_feedback_publication.sql?raw")).default;
  s.db.exec(sql);s.db.exec(sql);expect(s.db.all("SELECT * FROM website_feedback_publication")).toEqual([]);
 });
 it("only exact explicitly opted-in, approved message/category appears; no receipt or contact leaks",async()=>{
  const s=await publicSetup();
  const privateRow=await (await s.send()).json() as {receipt:string};
  const consent=await handleFeedback(req({...BODY,publish:true,message:"Great desktop effects!",email:"synthetic@example.test"}),s.env,NOW);
  expect(consent.status).toBe(201);const {receipt}=await consent.json() as {receipt:string};
  const {handleFeedbackBoard}=await import("../src/feedback");
  const read=()=>handleFeedbackBoard(board(),s.env,NOW);
  expect(await (await read()).json()).toEqual({items:[],more:false});
  expect((await handleFeedbackInbox(admin(privateRow.receipt,"approve"),s.env,NOW)).status).toBe(404);
  expect((await handleFeedbackInbox(admin(receipt,"approve",true,"https://evil.example"),s.env,NOW)).status).toBe(403);
  expect((await handleFeedbackInbox(admin(receipt,"approve",true,ROOT,""),s.env,NOW)).status).toBe(401);
  expect((await handleFeedbackInbox(admin(receipt,"approve",false),s.env,NOW)).status).toBe(400);
  expect((await handleFeedbackInbox(admin(receipt,"approve"),s.env,NOW)).status).toBe(303);
  const result=await read();expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(await result.json()).toEqual({items:[{category:"idea",message:"Great desktop effects!"}],more:false});
  expect((await handleFeedbackBoard(board(),{...s.env,FEEDBACK_BOARD_ENABLED:"0"},NOW)).status).toBe(503);
  expect(await (await handleFeedbackBoard(board(),s.env,NOW+FEEDBACK_RETENTION)).json()).toEqual({items:[],more:false});
  const withdraw=new Request(ROOT+"/feedback/withdraw",{method:"POST",headers:{Origin:ORIGIN,"Content-Type":"text/plain","CF-Connecting-IP":"203.0.113.1"},body:receipt});
  expect((await worker.fetch(withdraw,s.env)).status).toBe(204);
  expect(await (await read()).json()).toEqual({items:[],more:false});
  expect((await handleFeedbackInbox(admin(receipt,"approve"),s.env,NOW)).status).toBe(400);
  expect(s.rows()).toHaveLength(2); // withdrawal never deletes the private inbox
  await cleanupFeedback(s.env,NOW+FEEDBACK_RETENTION);expect(s.db.all("SELECT * FROM website_feedback_publication")).toEqual([]);
 });
 it("rejects malformed consent and disallows obvious identifiers or markup from publication",async()=>{
  const s=await publicSetup();
  expect((await handleFeedback(req({...BODY,publish:"true"}),s.env,NOW)).status).toBe(400);
  expect((await handleFeedback(req({...BODY,publish:true}),{...s.env,FEEDBACK_BOARD_ENABLED:"0"},NOW)).status).toBe(503);
  for(const message of ["email me at hello@example.test","Check https://example.test","<script>alert(1)</script>","Phone 1234567890","Private key: ABCDEFGHIJKLMNOPQRSTUVWXYZ12345"]){
   const {receipt}=await (await handleFeedback(req({...BODY,publish:true,message}),s.env,NOW)).json() as {receipt:string};
   expect((await handleFeedbackInbox(admin(receipt,"approve"),s.env,NOW)).status).toBe(400);
  }
  expect((await worker.fetch(board(),s.env)).status).toBe(200);
  expect((await worker.fetch(new Request(ROOT+"/feedback/board?page=900"),s.env)).status).toBe(400);
 });
 it("paginates approved consent only; owner withdrawal is irreversible",async()=>{
  const s=await publicSetup();const ids:string[]=[];
  for(let i=0;i<13;i++){
   const {receipt}=await (await handleFeedback(req({...BODY,publish:true,message:"Synthetic idea "+i}),s.env,NOW+i)).json() as {receipt:string};
   ids.push(receipt);expect((await handleFeedbackInbox(admin(receipt,"approve"),s.env,NOW+i+1)).status).toBe(303);
  }
  const {handleFeedbackBoard}=await import("../src/feedback");
  const a=await (await handleFeedbackBoard(board(),s.env,NOW+20)).json() as {items:unknown[],more:boolean};
  expect(a.items).toHaveLength(12);expect(a.more).toBe(true);
  expect(await (await handleFeedbackBoard(board(2),s.env,NOW+20)).json()).toEqual({items:[{category:"idea",message:"Synthetic idea 0"}],more:false});
  expect((await handleFeedbackInbox(admin(ids[0],"withdraw"),s.env,NOW+20)).status).toBe(303);
  expect((await handleFeedbackInbox(admin(ids[0],"approve"),s.env,NOW+20)).status).toBe(400);
 });
});
