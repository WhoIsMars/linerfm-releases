// Paid live Stripe checkouts from the licensing ledger, with no customer data.
export const STRIPE_SALES_SQL = `
SELECT MIN(created_at) AS created_at
FROM licenses
WHERE source = 'stripe' AND order_id GLOB 'cs_live_*'
GROUP BY COALESCE(NULLIF(payment_ref, ''), order_id)
HAVING MAX(CASE WHEN status IN ('active', 'inactive') THEN 1 ELSE 0 END) = 1
ORDER BY created_at`;

export function stripeSaleTimes(rows: { created_at: number }[]): number[] {
  return rows.map(({ created_at }) => {
    if (!Number.isSafeInteger(created_at) || created_at <= 0) throw new Error("Invalid Stripe order timestamp");
    return created_at * 1000;
  });
}
