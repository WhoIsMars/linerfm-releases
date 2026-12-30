import { useEffect, useState } from "react";
import { pickMacDmgs, pickWindowsExe, formatBytes, type MacDmgs, type DmgInfo, type GithubRelease } from "../lib/release";
import { MS_STORE_URL, RELEASES_API_URL, RELEASES_LATEST_URL } from "../config/links";
import { track } from "../lib/stats";
import InstallHint from "./InstallHint";
import { installer as english } from "../i18n/en.json";
import { heroChoice } from "../lib/hero-download";

// compact: la versione dell'hero. Un solo pulsante pieno con la build di questo computer e le
// altre come righe piccole sotto; prima della risposta di GitHub mostra gia' un pulsante.
interface Props {
  preferWindows?: boolean;
  /** Windows landing only: no Mac builds in its purchase/download area. */
  windowsOnly?: boolean;
  compact?: boolean;
  secondary?: boolean;
  labels?: typeof english;
  downloadLabel?: string;
}

// Lo Store si apre in un'altra scheda: qui restano i passi e il pulsante per la chiave (InstallHint).
const newTab = { target: "_blank", rel: "noopener" };

export default function DownloadButton({ preferWindows = false, windowsOnly = false, compact = false, secondary = false, labels = english, downloadLabel = "Download" }: Props) {
  const [dmgs, setDmgs] = useState<MacDmgs | null>(null);
  const [exe, setExe] = useState<DmgInfo | null>(null);
  // Chi arriva da Windows, o sta sulla pagina /windows, vede per primo l'installer Windows.
  const onWindows = windowsOnly || preferWindows || (typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent));
  const [failed, setFailed] = useState(false);
  // Build scaricata: dopo il click compaiono i passi del primo avvio per quel sistema.
  const [clicked, setClicked] = useState<string | null>(null);
  const emphasis = secondary ? "btn-ghost" : "btn-primary";

  useEffect(() => {
    let alive = true;
    fetch(RELEASES_API_URL, { headers: { Accept: "application/vnd.github+json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: GithubRelease) => { if (alive) { setDmgs(pickMacDmgs(data)); setExe(pickWindowsExe(data)); } })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);

  // Lo Store non dipende dalla risposta di GitHub: su Windows il pulsante c'è subito.
  const store = (
    <a href={MS_STORE_URL} data-heycatch-download="windows-store" target="_blank" rel="noopener" onClick={() => { track("download", "windows-store"); setClicked("windows-store"); }} className={`${emphasis} inline-flex flex-col items-center font-semibold text-base px-7 py-3.5 rounded-full`}>
      <span>{windowsOnly ? `${downloadLabel} · Windows` : labels.windows}</span>
      <span className="text-xs font-normal opacity-80 mt-0.5">{labels.store}</span>
    </a>
  );

  // The platform-specific landing never offers Mac installers, even when
  // visited from Mac/phone. The Store and direct Windows executable remain
  // usable independently of the visitor platform and API availability.
  if (windowsOnly) return (
    <div className="windows-download-cluster">
      {store}
      <p className="text-xs text-fg-3 windows-exe">{labels.noStore}{" "}<a href={exe?.url ?? RELEASES_LATEST_URL} data-heycatch-download={exe ? "windows" : undefined} onClick={() => { track("download", exe ? "windows" : "github-page"); if (exe) setClicked("windows"); }} className="underline underline-offset-4 hover:text-fg">{exe ? labels.exe : labels.fallback}</a></p>
      <InstallHint arch={clicked} labels={labels} />
    </div>
  );

  // Keep the Windows page usable while the release API is slow or unavailable.
  if ((preferWindows && !dmgs) || (onWindows && failed)) {
    return (
      <div className="flex flex-col items-center gap-3">
        {store}
        <p className="text-xs text-fg-3">
          {labels.noStore}{" "}
          <a href={RELEASES_LATEST_URL} onClick={() => track("download", "github-page")} className="underline underline-offset-4 hover:text-fg">
            {labels.fallback}
          </a>
        </p>
        <InstallHint arch={clicked} labels={labels} />
      </div>
    );
  }

  if (failed) {
    return (
      <a href={RELEASES_LATEST_URL} onClick={() => track("download", "github-page")} className={`${emphasis} inline-flex items-center font-semibold px-7 py-3.5 rounded-control`}>
        {labels.fallback}
      </a>
    );
  }

  if (!dmgs) {
    if (onWindows && compact) return store;
    if (compact) {
      return (
        <a href={RELEASES_LATEST_URL} onClick={() => track("download", "github-page")} className={`${emphasis} inline-flex items-center font-semibold text-base px-7 py-3.5 rounded-full`}>
          {labels.product}
        </a>
      );
    }
    return (
      <span className="btn-ghost inline-flex items-center font-semibold px-7 py-3.5 rounded-control opacity-70">
        {labels.loading}
      </span>
    );
  }

  if (compact) {
    const { primary, others } = heroChoice(onWindows, dmgs, exe, labels);
    const sub = primary.arch === "windows-store" ? labels.store : primary.info ? `v${primary.info.version} · ${formatBytes(primary.info.size)}` : labels.latest;
    return (
      <div className="flex flex-col items-center gap-3">
        <a href={primary.href} data-heycatch-download={primary.arch} {...(primary.href === MS_STORE_URL ? newTab : {})} onClick={() => { track("download", primary.arch); setClicked(primary.arch); }} className={`${emphasis} inline-flex flex-col items-center font-semibold text-base px-7 py-3.5 rounded-full`}>
          <span>{primary.label}</span>
          <span className="text-xs font-normal opacity-80 mt-0.5">{sub}</span>
        </a>
        {others.length > 0 && (
          <p className="text-xs text-fg-3">
            {labels.also}{" "}
            {others.map((o, i) => (
              <span key={o.arch}>
                {i > 0 && " · "}
                <a href={o.href} data-heycatch-download={o.arch} onClick={() => { track("download", o.arch); setClicked(o.arch); }} className="underline underline-offset-4 hover:text-fg">{o.label}</a>
              </span>
            ))}
          </p>
        )}
        <InstallHint arch={clicked} labels={labels} />
      </div>
    );
  }

  const Btn = ({ label, arch, info, primary, href = info?.url ?? RELEASES_LATEST_URL, sub = info ? `v${info.version} · ${formatBytes(info.size)}` : labels.latest }: { label: string; arch: string; info: MacDmgs["intel"]; primary?: boolean; href?: string; sub?: string }) => {
    return (
      <a href={href} data-heycatch-download={arch} {...(href === MS_STORE_URL ? newTab : {})} onClick={() => { track("download", arch); setClicked(arch); }} className={`${primary ? emphasis : "btn-ghost"} inline-flex flex-col items-center font-semibold px-7 py-3.5 rounded-control`}>
        <span>{downloadLabel} · {label}</span>
        <span className="text-xs font-normal opacity-80 mt-0.5">{sub}</span>
      </a>
    );
  };

  const winBtn = <Btn label="Windows" arch="windows-store" info={null} href={MS_STORE_URL} sub="Microsoft Store" primary={onWindows} />;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-3">
        {onWindows && winBtn}
        <Btn label="Apple Silicon" arch="apple-silicon" info={dmgs.appleSilicon} primary={!onWindows} />
        <Btn label="Intel" arch="intel" info={dmgs.intel} />
        {!onWindows && winBtn}
      </div>
      {exe && (
        <p className="text-xs text-fg-3">
          {labels.noStore}{" "}
          <a href={exe.url} data-heycatch-download="windows" onClick={() => { track("download", "windows"); setClicked("windows"); }} className="underline underline-offset-4 hover:text-fg">{labels.exe}</a>
        </p>
      )}
      <InstallHint arch={clicked} labels={labels} />
    </div>
  );
}
