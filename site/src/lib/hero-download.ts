// Il pulsante dell'hero scarica subito la build del computer di chi guarda (conversione 21/10:
// chi scarica decide in 6-64 secondi, e il vecchio pulsante "Try free" mandava 9.105 px piu' in basso).
// Windows dal 03/12: il pulsante apre il Microsoft Store (pacchetto firmato da Microsoft, niente
// SmartScreen), l'exe di GitHub resta una riga piccola per chi non usa lo Store.
import { installer as english } from "../i18n/en.json";
import type { DmgInfo, MacDmgs } from "./release";
import { MS_STORE_URL, RELEASES_LATEST_URL } from "../config/links";

export interface HeroBuild { label: string; arch: string; info: DmgInfo | null; href: string; }
export interface HeroChoice { primary: HeroBuild; others: HeroBuild[]; }

const build = (label: string, arch: string, info: DmgInfo | null): HeroBuild => ({ label, arch, info, href: info?.url ?? RELEASES_LATEST_URL });

type BuildLabels = Pick<typeof english, "mac" | "windows" | "silicon" | "intel" | "exe">;

export function heroChoice(onWindows: boolean, dmgs: MacDmgs, exe: DmgInfo | null, labels: BuildLabels = english): HeroChoice {
  const mac: HeroBuild[] = [];
  if (dmgs.appleSilicon) mac.push(build(labels.mac, "apple-silicon", dmgs.appleSilicon));
  if (dmgs.intel) mac.push(build(labels.mac, "intel", dmgs.intel));
  const win: HeroBuild[] = [{ label: labels.windows, arch: "windows-store", info: null, href: MS_STORE_URL }];
  if (exe) win.push(build(labels.windows, "windows", exe));
  const [primary, ...others] = onWindows ? [...win, ...mac] : [...mac, ...win];
  const otherLabels: Record<string, string> = {
    "apple-silicon": labels.silicon,
    intel: labels.intel,
    "windows-store": "Windows",
    windows: labels.exe,
  };
  return { primary, others: others.map((b) => ({ ...b, label: otherLabels[b.arch] ?? b.label })) };
}
