// Static website disclosure only. The Worker /buy chooser remains authoritative.
export const DODO_IT_WITHDRAWAL_ENABLED = import.meta.env.PUBLIC_DODO_IT_WITHDRAWAL_ENABLED === "1";
export const DODO_CHECKOUT_ADVERTISED = DODO_IT_WITHDRAWAL_ENABLED
  && import.meta.env.PUBLIC_DODO_CHECKOUT_ADVERTISED === "1";
