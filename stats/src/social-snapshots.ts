import { romeDay, type Metricool } from "./social-detail";

export interface IgReading { at: number; views: Record<string, number> }

export function metricoolInstagram(m: Metricool | null | undefined): IgReading | null {
  const at = Date.parse(m?.letto ?? "");
  if (!Number.isFinite(at) || !Array.isArray(m?.instagram)) return null;
  const posts = m.instagram.slice(0, 1000).flatMap((p) => {
    const id = p.shortcode || p.id;
    return typeof id === "string" && /^[\w-]{1,60}$/.test(id) && Number.isFinite(p.views) && p.views >= 0 ? [[id, p.views] as const] : [];
  });
  return posts.length ? { at, views: Object.fromEntries(posts) } : null;
}

export function recordInstagram(history: IgReading[], snap: IgReading): IgReading[] {
  const day = romeDay(snap.at);
  if (history.some((r) => romeDay(r.at) === day && r.at >= snap.at)) return history;
  return [...history.filter((r) => romeDay(r.at) !== day), snap].sort((a,b) => a.at - b.at).slice(-35);
}

/** Delta belongs to the later observed day, never spread over the gap, and only for posts seen in both readings. */
export function instagramGains(history: IgReading[]): Map<string, number> {
  const result = new Map<string, number>(), peaks = new Map<string, number>();
  for (const reading of [...history].sort((a,b)=>a.at-b.at)) {
    let count = 0, matched = 0;
    for (const [id, views] of Object.entries(reading.views)) {
      const previous = peaks.get(id);
      if (previous != null) { count += Math.max(0, views - previous); matched++; }
      peaks.set(id, Math.max(views, previous ?? 0));
    }
    if (matched) result.set(romeDay(reading.at), count);
  }
  return result;
}
