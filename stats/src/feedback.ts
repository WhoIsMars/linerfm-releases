// Private product feedback, separate from analytics, leads, newsletters and licensing.
import { dashAccess, passwordRequired, type Env as DashEnv } from "./dashboard";
import { normalizeEmail } from "./lead";

const ORIGINS = new Set(["https://linerfm.xyz", "https://www.linerfm.xyz"]);
export const FEEDBACK_DAY_LIMIT = 50;
export const FEEDBACK_RETENTION = 90 * 86_400_000;
const DAY = 86_400_000, MAX_BODY = 10 * 1024;
const category = new Set(["idea","bug","general"]), platform = new Set(["","mac","windows"]), locales = new Set(["en","it","es","fr","de"]);
const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
type FeedbackRow = {id:string; ts:number; category:string; platform:string; locale:string; message:string; reply_email:string|null};
export interface FeedbackEnv {
  DB: D1Database; FEEDBACK_ENABLED?: string; FEEDBACK_BOARD_ENABLED?: string;
  LEAD_LIMIT?: { limit(o:{key:string}): Promise<{success:boolean}> };
}
const security = {"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const respond = (status:number, origin="https://linerfm.xyz", receipt?:string) => new Response(receipt ? JSON.stringify({receipt}) : null, {
  status, headers:{...security, "Access-Control-Allow-Origin":origin, Vary:"Origin", ...(receipt?{"Content-Type":"application/json"}:{}), ...(status===429?{"Retry-After":"60"}:{})}
});

async function readSmall(req:Request):Promise<string|null>{
  if (Number(req.headers.get("Content-Length"))>MAX_BODY || !req.body) return null;
  const reader=req.body.getReader(), decoder=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false});
  let bytes=0, out="";
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done) return out+decoder.decode();
      bytes+=value.byteLength;
      if(bytes>MAX_BODY){await reader.cancel();return null;}
      out+=decoder.decode(value,{stream:true});
    }
  } catch {await reader.cancel().catch(()=>undefined);return null;}
}
const invalidControl = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
export async function handleFeedback(req:Request,env:FeedbackEnv,now:number):Promise<Response>{
  const origin=req.headers.get("Origin")??"";
  if(!ORIGINS.has(origin)) return respond(403);
  if(req.method!=="POST") return respond(405,origin);
  if(!req.headers.get("Content-Type")?.toLowerCase().startsWith("text/plain"))return respond(415,origin);
  if(env.FEEDBACK_ENABLED!=="1" || !env.LEAD_LIMIT)return respond(503,origin);
  const ip=req.headers.get("CF-Connecting-IP"); // transient rate limiter only, never persisted
  if(!ip)return respond(429,origin);
  try{
    if(!(await env.LEAD_LIMIT.limit({key:"feedback:"+ip})).success)return respond(429,origin);
    const raw=await readSmall(req);
    if(!raw)return respond(400,origin);
    let b:Record<string,unknown>;
    try{b=JSON.parse(raw);}catch{return respond(400,origin);}
    if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["category","platform","locale","message","email","website","publish"].includes(k)))return respond(400,origin);
    if(typeof b.category!=="string"||!category.has(b.category)||typeof b.platform!=="string"||!platform.has(b.platform)||typeof b.locale!=="string"||!locales.has(b.locale)||b.website!==""||typeof b.message!=="string"||typeof b.email!=="string")return respond(400,origin);
    if(b.publish!==undefined && typeof b.publish!=="boolean")return respond(400,origin);
    if(b.publish===true && env.FEEDBACK_BOARD_ENABLED!=="1")return respond(503,origin);
    const message=b.message.trim();
    if(message.length<5||message.length>2000||invalidControl.test(message))return respond(400,origin);
    const email=b.email.trim()===""?null:normalizeEmail(b.email);
    if(b.email.trim()!==""&&!email)return respond(400,origin);
    const id=crypto.randomUUID(), start=Math.floor(now/DAY)*DAY;
    // One atomic SQL statement enforces the daily total across locations/concurrent requests,
    // even if the POP-local IP rate limiter permits them; no email or IP in a budget table.
    const insert=env.DB.prepare(
      "INSERT INTO website_feedback (id,ts,category,platform,locale,message,reply_email) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM website_feedback WHERE ts >= ? AND ts < ?) < ? RETURNING id"
    ).bind(id,now,b.category,b.platform,b.locale,message,email,start,start+DAY,FEEDBACK_DAY_LIMIT);
    // Consent and receipt are committed atomically. No legacy submission can gain consent.
    let row:{id:string}|null;
    if(b.publish===true){
      await env.DB.batch([insert, env.DB.prepare("INSERT INTO website_feedback_publication (feedback_id,consent_ts) SELECT id,ts FROM website_feedback WHERE id=?").bind(id)]);
      row=await env.DB.prepare("SELECT id FROM website_feedback WHERE id=?").bind(id).first<{id:string}>();
    }else row=await insert.first<{id:string}>();
    return row?.id===id?respond(201,origin,id):respond(429,origin);
  }catch{return respond(503,origin);} // No raw contents, identifiers or provider errors in logs.
}
export async function cleanupFeedback(env:Pick<FeedbackEnv,"DB">,now:number):Promise<void>{
  await env.DB.prepare("DELETE FROM website_feedback WHERE ts <= ?").bind(now-FEEDBACK_RETENTION).run();
}

const escape=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const H={"Content-Type":"text/html; charset=utf-8",...security,"Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'","X-Frame-Options":"DENY"};
const labels:Record<string,string>={idea:"Feature idea",bug:"Bug report",general:"General feedback",mac:"Mac",windows:"Windows"};
const html=(body:string,status=200)=>new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Private LinerFM feedback inbox</title><style>
*{box-sizing:border-box}body{margin:0;background:#090909;color:#f2f4f2;font:15px/1.5 system-ui,sans-serif}main{max-width:820px;margin:auto;padding:28px 18px 48px}a{color:#aaf5c3}h1{font-size:clamp(25px,5vw,36px);line-height:1.15;letter-spacing:-.03em}p{color:#b4b4b4}article{border:1px solid #383838;border-radius:14px;padding:18px;margin:12px 0;background:#131313}.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:13px;color:#c5c5c5}.message{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6;color:#eee;margin:13px 0}.meta{font-size:12px;overflow-wrap:anywhere;color:#b1b1b1}nav{display:flex;gap:18px;margin:24px 0}strong{color:#f2f4f2}button{background:#242424;color:#fff;border:1px solid #676767;padding:10px 15px;border-radius:10px;cursor:pointer}form{margin-top:12px}label{display:block;color:#b9dfc3;margin:10px 0}
</style></head><body><main><a href="/dashboard">← Control room</a><h1>Private website feedback</h1><p>Only visible to the authenticated owner. Messages are private unless the sender gave separate consent and the owner explicitly approves the exact text. Never publish personal details, secrets, links or identifiable information. Reply only when the sender provided an email for that purpose. Feedback expires after 90 days.</p>${body}</main></body></html>`,{status,headers:H});
/** Existing dashboard Basic/cookie authentication. Read-only, no public API, no external scripts. */
export async function handleFeedbackInbox(req:Request,env:DashEnv & FeedbackEnv,now:number):Promise<Response>{
  if(!(await dashAccess(req,env)))return passwordRequired();
  if(req.method==="POST" && env.FEEDBACK_BOARD_ENABLED==="1"){
    // Dashboard Basic/cookie credentials may be ambient: strictly enforce the same HTTPS
    // origin and reject absent/foreign origins, including other workers.dev subdomains.
    if(req.headers.get("Origin")!==new URL(req.url).origin || req.headers.get("Sec-Fetch-Site")==="cross-site")return html("<p>Invalid origin.</p>",403);
    if(!req.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded"))return html("<p>Invalid form.</p>",415);
    try{
      const body=await readSmall(req);if(!body)return html("<p>Invalid form.</p>",400);
      const data=new URLSearchParams(body), id=data.get("id")??"", action=data.get("action");
      if(!ID.test(id)||!["approve","withdraw"].includes(action??"")||[...data.keys()].some(k=>!["id","action","reviewed"].includes(k)))return html("<p>Invalid form.</p>",400);
      const row=await env.DB.prepare("SELECT f.message,p.state FROM website_feedback f JOIN website_feedback_publication p ON p.feedback_id=f.id WHERE f.id=? AND f.ts>?").bind(id,now-FEEDBACK_RETENTION).first<{message:string,state:string}>();
      if(!row)return html("<p>No eligible consent record.</p>",404);
      if(action==="approve"){
        if(row.state!=="pending"||data.get("reviewed")!=="yes"||!eligibleText(row.message))return html("<p>Not eligible for publication. Keep private or remove from the board.</p>",400);
        await env.DB.prepare("UPDATE website_feedback_publication SET state='approved',approved_ts=? WHERE feedback_id=? AND state='pending'").bind(now,id).run();
      }else await env.DB.prepare("UPDATE website_feedback_publication SET state='withdrawn',approved_ts=NULL WHERE feedback_id=?").bind(id).run();
      return new Response(null,{status:303,headers:{...security,Location:"/dashboard/feedback-inbox"}});
    }catch{return html("<p>Moderation unavailable.</p>",503);}
  }
  if(req.method!=="GET")return new Response(null,{status:405,headers:security});
  const raw=new URL(req.url).searchParams.get("page")??"1";
  if(!/^\d{1,2}$/.test(raw)||Number(raw)<1||Number(raw)>50)return html("<p>Invalid page.</p>",400);
  const p=Number(raw), size=100;
  try{
    const boardOn=env.FEEDBACK_BOARD_ENABLED==="1";
    const result=await env.DB.prepare(boardOn?"SELECT f.*,p.state FROM website_feedback f LEFT JOIN website_feedback_publication p ON p.feedback_id=f.id WHERE f.ts > ? ORDER BY f.ts DESC,f.id DESC LIMIT ? OFFSET ?":"SELECT id,ts,category,platform,locale,message,reply_email FROM website_feedback WHERE ts > ? ORDER BY ts DESC,id DESC LIMIT ? OFFSET ?").bind(now-FEEDBACK_RETENTION,size+1,(p-1)*size).all<FeedbackRow & {state?:string|null}>();
    const rows=result.results??[];
    const safe=rows.slice(0,size).filter(r=>ID.test(r.id)).map(r=>`<article><div class="row"><strong>${escape(labels[r.category]??r.category)}</strong><span>· ${escape(labels[r.platform]??(r.platform||"Platform not specified"))} · ${escape(r.locale.toUpperCase())} · ${escape(new Date(r.ts).toISOString().slice(0,16).replace("T"," ")+" UTC")}</span></div><div class="message">${escape(r.message)}</div><p class="meta">Reply email: ${r.reply_email?escape(r.reply_email):"Not provided"}<br>Receipt: ${escape(r.id)}</p>${boardOn?moderation(r):""}</article>`).join("");
    return html((safe||"<p>No active feedback on this page.</p>")+`<nav>${p>1?`<a href="?page=${p-1}">Previous</a>`:""}<span>Page ${p}</span>${rows.length>size&&p<50?`<a href="?page=${p+1}">Next</a>`:""}</nav>`);
  }catch{return html("<p>Feedback inbox unavailable. Check the database migration.</p>",503);}
}

// Defense in depth: owner reads the full text and confirms anonymity. Reject obvious
// emails, URLs, handles, key-like tokens, phone/payment strings and markup as well.
function eligibleText(text:string):boolean{
  return !/(?:@|https?:|www\.|[<>]|\b(?:\d[ .()+-]?){8,}\b|\b[A-Za-z0-9_-]{24,}\b)/i.test(text);
}
function moderation(r:FeedbackRow & {state?:string|null}):string{
  if(!r.state)return "<p class='meta'>Private — no publication permission.</p>";
  const hidden=`<input type="hidden" name="id" value="${escape(r.id)}">`;
  const withdraw=`<form method="post" action="/dashboard/feedback-inbox">${hidden}<button name="action" value="withdraw">Withdraw from public board</button></form>`;
  if(r.state==="withdrawn")return "<p class='meta'>Withdrawn — not public; cannot reapprove.</p>";
  if(r.state==="approved")return "<p class='meta'>Published anonymously.</p>"+withdraw;
  return "<p class='meta'>Sender opted in. Pending moderation.</p>"+(eligibleText(r.message)?`<form method="post" action="/dashboard/feedback-inbox">${hidden}<label><input type="checkbox" name="reviewed" value="yes" required> I reviewed the exact text: no names, identifiable details, links, license/payment information or other secrets. Suitable for anonymous publication.</label><button name="action" value="approve">Publish exact text anonymously</button></form>`:"<p class='meta'>Potential private information detected. Do not publish.</p>")+withdraw;
}
export async function handleFeedbackBoard(req:Request,env:FeedbackEnv,now:number):Promise<Response>{
  const origin=req.headers.get("Origin")??"";
  if(origin&&!ORIGINS.has(origin))return respond(403);
  const allow=origin||"https://linerfm.xyz";
  if(req.method!=="GET")return respond(405,allow);
  if(env.FEEDBACK_BOARD_ENABLED!=="1")return respond(503,allow);
  const raw=new URL(req.url).searchParams.get("page")??"1";
  if(!/^\d{1,3}$/.test(raw)||Number(raw)<1||Number(raw)>375)return respond(400,allow);
  const size=12, page=Number(raw);
  try{
    const result=await env.DB.prepare("SELECT f.category,f.message FROM website_feedback f JOIN website_feedback_publication p ON p.feedback_id=f.id WHERE p.state='approved' AND f.ts>? ORDER BY p.approved_ts DESC,f.id DESC LIMIT ? OFFSET ?").bind(now-FEEDBACK_RETENTION,size+1,(page-1)*size).all<{category:string,message:string}>();
    const rows=result.results??[];
    return new Response(JSON.stringify({items:rows.slice(0,size).filter(r=>eligibleText(r.message)).map(r=>({category:r.category,message:r.message})),more:rows.length>size&&page<375}),{headers:{...security,"Content-Type":"application/json","Access-Control-Allow-Origin":allow,Vary:"Origin"}});
  }catch{return respond(503,allow);}
}

/** A private receipt is the unguessable revocation credential. Never reveal
 * whether a receipt exists, was public, or had consent. No identifier in URL. */
export async function handleFeedbackWithdraw(req:Request,env:FeedbackEnv):Promise<Response>{
  const origin=req.headers.get("Origin")??"";
  if(!ORIGINS.has(origin))return respond(403);
  if(req.method!=="POST")return respond(405,origin);
  if(!req.headers.get("Content-Type")?.toLowerCase().startsWith("text/plain"))return respond(415,origin);
  if(!env.LEAD_LIMIT)return respond(503,origin);
  const ip=req.headers.get("CF-Connecting-IP");if(!ip)return respond(429,origin);
  try{
    if(!(await env.LEAD_LIMIT.limit({key:"feedback-withdraw:"+ip})).success)return respond(429,origin);
    const raw=await readSmall(req);if(!raw||!ID.test(raw.trim()))return respond(400,origin);
    // Keep revocation available even if public listing is switched off.
    await env.DB.prepare("UPDATE website_feedback_publication SET state='withdrawn',approved_ts=NULL WHERE feedback_id=?").bind(raw.trim()).run();
    return respond(204,origin);
  }catch{return respond(503,origin);}
}
