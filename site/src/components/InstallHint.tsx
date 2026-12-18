// Mostrato accanto ai pulsanti appena parte il download: chi non supera SmartScreen o
// Gatekeeper al primo avvio non apre mai l'app (piano crescita 2026-10). Testi presi da
// Download.astro, dove restano i passi completi con gli screenshot. Dal 25/10 sotto c'è l'invito
// su Discord: chi ha appena scaricato è chi più probabilmente ha una domanda.
import { installer as english } from "../i18n/en.json";
import { DISCORD_URL } from "../config/links";

export function hintFor(arch: string | null): "mac" | "windows" | null {
  if (arch === "windows") return "windows";
  if (arch === "apple-silicon" || arch === "intel") return "mac";
  return null;
}

export default function InstallHint({ arch, labels = english }: { arch: string | null; labels?: typeof english }) {
  const kind = hintFor(arch);
  if (!kind) return null;
  return (
    <div role="status" className="panel w-full max-w-md p-4 text-left text-sm text-fg-2">
      {kind === "windows" ? (
        <>
          <p className="font-semibold text-fg">{labels.windowsHint}</p>
          <ol className="mt-2 space-y-1 list-decimal list-inside">
            <li>{labels.moreInfo}</li>
            <li>{labels.runAnyway}</li>
          </ol>
          <p className="mt-2 text-xs text-fg-3">{labels.noAdmin}</p>
        </>
      ) : (
        <>
          <p className="font-semibold text-fg">{labels.macHint}</p>
          <p className="mt-2">{labels.macAllow}</p>
          <p className="mt-2 text-xs text-fg-3">
            {labels.stepsBefore} <a href="#first-launch-mac" className="underline">{labels.stepsLink}</a>.
          </p>
        </>
      )}
      <p className="mt-3 pt-3 border-t border-hairline text-xs text-fg-3">
        {labels.help} <a href={DISCORD_URL} data-discord="hint" className="underline text-fg-2 hover:text-fg">Discord</a>.
      </p>
    </div>
  );
}
