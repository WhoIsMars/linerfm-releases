const platforms: Record<string,string> = {x:"x",f:"facebook",i:"instagram",r:"reddit",l:"linkedin",t:"tiktok",y:"youtube",h:"threads",p:"pinterest"};
// Custom links created in HeyCatch (Short links): our own stats and sales attribution read utm_source.
const custom: Record<string,string> = {c:"community",d:"discord",e:"creator-email"};
export const shortCodes = "abcdefghijklmnopqrstuvwxyz0123456789".split("");
export function shortTarget(base: string, code: string): string {
  if (!shortCodes.includes(code)) throw new Error("Invalid HeyCatch short link");
  const q = new URLSearchParams();
  const source = platforms[code] ?? custom[code];
  if (source) q.set("utm_source", source);
  q.set("utm_campaign","heycatch"); q.set("utm_content",code);
  return `${base.replace(/\/?$/, "/")}?${q}`;
}
