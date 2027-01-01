type Summary = {
  currency:string|null; last_success_ms:number; paid:number; gross_minor:number|null; held:number; pending:number;
  fulfilled:number; partial:number; full:number; disputed:number; net_minor:null
};

// Only enabled by the distinct owner-only reconciliation flag. Never query
// email, license keys, session/correlation IDs, payment data or receipt bodies.
const knownReasons=new Set(["buyer_receipt_conflict","consent_receipt_conflict","license_association_conflict","missing_session_association","payment_or_consent_review","policy_version_changed_after_checkout","delivery_overdue"]);
async function dodoOperations(db:D1Database,now:number,slaRaw:string){
  if(!/^[1-9]\d{0,2}$/.test(slaRaw)||Number(slaRaw)>120)return null;
  const cutoff=Math.floor((now-Number(slaRaw)*60000)/1000);
  try{
    const totals=await db.prepare(`SELECT
      (SELECT count(*) FROM dodo_live_paid_review WHERE status='pending') AS held,
      (SELECT count(*) FROM dodo_live_delivery d WHERE d.delivered_at IS NULL AND d.created_at<=?
        AND NOT EXISTS(SELECT 1 FROM dodo_live_revoked r WHERE r.payment_id=d.payment_id)) AS overdue`).bind(cutoff).first<{held:number;overdue:number}>();
    const items=await db.prepare(`SELECT payment_id,reason FROM (
      SELECT payment_id,reason,created_at AS sort_ms FROM dodo_live_paid_review WHERE status='pending'
      UNION ALL SELECT d.payment_id,'delivery_overdue',d.created_at*1000 FROM dodo_live_delivery d
      WHERE d.delivered_at IS NULL AND d.created_at<=?
      AND NOT EXISTS(SELECT 1 FROM dodo_live_revoked r WHERE r.payment_id=d.payment_id)
      AND NOT EXISTS(SELECT 1 FROM dodo_live_paid_review r WHERE r.payment_id=d.payment_id AND r.status='pending')
      ) ORDER BY sort_ms LIMIT 20`).bind(cutoff).all<{payment_id:string;reason:string}>();
    if(!totals||!items.results)return null;
    return {slaMinutes:Number(slaRaw),held:totals.held,overdue:totals.overdue,
      needsAttention:totals.held>0||totals.overdue>0,
      issues:items.results.filter(x=>/^pay_[A-Za-z0-9_-]{1,120}$/.test(x.payment_id)).map(x=>({orderRef:x.payment_id,reason:knownReasons.has(x.reason)?x.reason:"manual_review"}))};
  }catch{return null;}
}
// Read the aggregate-only view behind the existing authenticated Today endpoint.
// Dodo settlement amounts are not net disbursements. Never infer fees or FX.
export async function dodoToday(db:D1Database, start:number, now:number, reconcileSla?:string) {
  try {
    const rows = await db.prepare(`SELECT currency,max(paid_ms) AS last_success_ms,count(*) AS paid,
      CASE WHEN count(gross_minor)=count(*) THEN sum(gross_minor) END AS gross_minor,
      sum(stage='held') AS held,sum(stage='pending') AS pending,sum(stage='fulfilled') AS fulfilled,
      sum(refund='partial') AS partial,sum(refund='full') AS full,sum(disputed) AS disputed,
      NULL AS net_minor FROM dodo_live_summary WHERE paid_ms>=? AND paid_ms<=?
      GROUP BY currency ORDER BY currency`).bind(start,now).all<Summary>();
    const missing = await db.prepare("SELECT count(*) AS n FROM dodo_live_summary WHERE paid_ms IS NULL").first<{n:number}>();
    if (!missing || !rows.results || rows.results.some(x=>x.currency!==null && !/^[A-Z]{3}$/.test(x.currency))) return null;
    return {currencies:rows.results,undated:missing.n,...(reconcileSla===undefined?{}:{operations:await dodoOperations(db,now,reconcileSla)})};
  } catch { return null; }
}
