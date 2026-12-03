import { describe, it, expect } from "vitest";
import { heroChoice } from "./hero-download";
import { MS_STORE_URL } from "../config/links";
import type { DmgInfo, MacDmgs } from "./release";

// Conversione 21/10: 46 persone su 50 non cliccano nulla e chi scarica lo fa in 6-64 secondi.
// Il pulsante dell'hero deve scaricare subito la build giusta per il computer di chi guarda,
// con le altre come righe piccole sotto. Dal 03/12 Windows va sul Microsoft Store (niente
// SmartScreen: dal 19/11 apriva l'app solo il 54% di chi scaricava l'exe), l'exe resta piccolo.
const info = (name: string): DmgInfo => ({ version: "1.1.1", url: `https://x/${name}`, size: 33 * 1024 * 1024, pageUrl: "https://x/rel" });
const dmgs: MacDmgs = { appleSilicon: info("aarch64.dmg"), intel: info("x64.dmg") };
const exe = info("x64-setup.exe");

describe("heroChoice", () => {
  it("on a Mac the primary is Apple Silicon, then Intel, the Store and the .exe below", () => {
    const c = heroChoice(false, dmgs, exe);
    expect(c.primary).toEqual({ label: "Download for Mac", arch: "apple-silicon", info: dmgs.appleSilicon, href: dmgs.appleSilicon!.url });
    expect(c.others.map((o) => o.arch)).toEqual(["intel", "windows-store", "windows"]);
  });

  it("on Windows the primary opens the Microsoft Store, the .exe right below, then the Macs", () => {
    const c = heroChoice(true, dmgs, exe);
    expect(c.primary).toEqual({ label: "Download for Windows", arch: "windows-store", info: null, href: MS_STORE_URL });
    expect(c.others.map((o) => o.arch)).toEqual(["windows", "apple-silicon", "intel"]);
    expect(c.others[0]).toMatchObject({ label: "Windows .exe installer", href: exe.url });
  });

  it("on Windows without an installer in the release the Store is still the primary", () => {
    const c = heroChoice(true, dmgs, null);
    expect(c.primary.arch).toBe("windows-store");
    expect(c.others.map((o) => o.arch)).toEqual(["apple-silicon", "intel"]);
  });

  it("a release missing a Mac build still offers what exists", () => {
    const c = heroChoice(false, { appleSilicon: null, intel: dmgs.intel }, exe);
    expect(c.primary.arch).toBe("intel");
    expect(c.others.map((o) => o.arch)).toEqual(["windows-store", "windows"]);
  });
});
