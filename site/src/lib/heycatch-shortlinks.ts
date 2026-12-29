const platforms: Record<string,string> = {x:"x",f:"facebook",i:"instagram",r:"reddit",l:"linkedin",t:"tiktok",y:"youtube",h:"threads",p:"pinterest"};
export const shortCodes = "abcdefghijklmnopqrstuvwxyz0123456789".split("");
export function shortTarget(base: string, code: string): string {
  if (!shortCodes.includes(code)) throw new Error("Invalid HeyCatch short link");
  const q = new URLSearchParams();
  if (platforms[code]) q.set("utm_source", platforms[code]);
  q.set("utm_campaign","heycatch"); q.set("utm_content",code);
  return `${base.replace(/\/?$/, "/")}?${q}`;
}
