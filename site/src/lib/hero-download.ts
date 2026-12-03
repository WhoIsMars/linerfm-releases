// Il pulsante dell'hero scarica subito la build del computer di chi guarda (conversione 21/10:
// chi scarica decide in 6-64 secondi, e il vecchio pulsante "Try free" mandava 9.105 px piu' in basso).
// Windows dal 03/12: il pulsante apre il Microsoft Store (pacchetto firmato da Microsoft, niente
// SmartScreen), l'exe di GitHub resta una riga piccola per chi non usa lo Store.
import type { DmgInfo, MacDmgs } from "./release";
import { MS_STORE_URL, RELEASES_LATEST_URL } from "../config/links";

export interface HeroBuild { label: string; arch: string; info: DmgInfo | null; href: string; }
export interface HeroChoice { primary: HeroBuild; others: HeroBuild[]; }

const build = (label: string, arch: string, info: DmgInfo | null): HeroBuild => ({ label, arch, info, href: info?.url ?? RELEASES_LATEST_URL });

export function heroChoice(onWindows: boolean, dmgs: MacDmgs, exe: DmgInfo | null): HeroChoice {
  const mac: HeroBuild[] = [];
  if (dmgs.appleSilicon) mac.push(build("Download for Mac", "apple-silicon", dmgs.appleSilicon));
  if (dmgs.intel) mac.push(build("Download for Mac", "intel", dmgs.intel));
  const win: HeroBuild[] = [{ label: "Download for Windows", arch: "windows-store", info: null, href: MS_STORE_URL }];
  if (exe) win.push(build("Download for Windows", "windows", exe));
  const [primary, ...others] = onWindows ? [...win, ...mac] : [...mac, ...win];
  return { primary, others: others.map(asSmall) };
}

// Le altre build, come righe piccole sotto il pulsante: dicono solo cosa sono.
function asSmall(b: HeroBuild): HeroBuild {
  const label = { "apple-silicon": "Apple Silicon Mac", intel: "Intel Mac", "windows-store": "Windows", windows: "Windows .exe installer" }[b.arch] ?? b.label;
  return { ...b, label };
}
