type Summary = {
  currency:string|null; last_success_ms:number; paid:number; gross_minor:number|null; held:number; pending:number;
  fulfilled:number; partial:number; full:number; disputed:number; net_minor:null
};

// Read the aggregate-only view behind the existing authenticated Today endpoint.
// Dodo settlement amounts are not net disbursements. Never infer fees or FX.
export async function dodoToday(db:D1Database, start:number, now:number) {
  try {
    const rows = await db.prepare(`SELECT currency,max(paid_ms) AS last_success_ms,count(*) AS paid,
      CASE WHEN count(gross_minor)=count(*) THEN sum(gross_minor) END AS gross_minor,
      sum(stage='held') AS held,sum(stage='pending') AS pending,sum(stage='fulfilled') AS fulfilled,
      sum(refund='partial') AS partial,sum(refund='full') AS full,sum(disputed) AS disputed,
      NULL AS net_minor FROM dodo_live_summary WHERE paid_ms>=? AND paid_ms<=?
      GROUP BY currency ORDER BY currency`).bind(start,now).all<Summary>();
    const missing = await db.prepare("SELECT count(*) AS n FROM dodo_live_summary WHERE paid_ms IS NULL").first<{n:number}>();
    if (!missing || !rows.results || rows.results.some(x=>x.currency!==null && !/^[A-Z]{3}$/.test(x.currency))) return null;
    return {currencies:rows.results,undated:missing.n};
  } catch { return null; }
}
