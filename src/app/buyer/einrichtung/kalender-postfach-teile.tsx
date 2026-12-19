"use client";

// Bausteine der geführten Schritte Kalender und Postfach (Ole, 19.12.2026): Frage mit großen Antwort-Knöpfen (wie
// „Ihre Angaben“), ein Tipp speichert und geht weiter; dazu je Bildschirm eine Hauptaktion.

import { useActionState } from "react";
import { Check, Loader2 } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { OPTION } from "./ablauf";
import { kalenderWegAction, kalenderZeitenOkAction, ohnePostfachAction, postfachProgrammAction, type AblaufState } from "./kalender-postfach-actions";

const HAUPT = buttonClass("primary", "md", "h-auto min-h-[52px] w-full whitespace-normal py-3 text-base font-semibold");

type Option = { wert: string; titel: string; text: string };

/** Auswahlfrage: ein Tipp beantwortet und geht weiter. Gewählte Antwort weiß mit blauem Ring (OPTION). */
export function AuswahlFrage({
  art,
  optionen,
  aktuell,
  readOnly,
  label,
}: {
  art: "kalender" | "postfach";
  optionen: Option[];
  aktuell: string | null;
  readOnly: boolean;
  label: string;
}) {
  const [state, action, pending] = useActionState<AblaufState, FormData>(art === "kalender" ? kalenderWegAction : postfachProgrammAction, {});
  const name = art === "kalender" ? "weg" : "programm";
  return (
    <form action={action} aria-busy={pending} data-auswahl={art}>
      <div className="grid gap-2" role="group" aria-label={label}>
        {optionen.map((o) => (
          <button key={o.wert} type="submit" name={name} value={o.wert} disabled={pending || readOnly} aria-pressed={aktuell === o.wert} className={OPTION} data-option={o.wert}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{o.titel}</span>
              <span className="mt-0.5 block text-sm text-[color:var(--muted)]">{o.text}</span>
            </span>
            {aktuell === o.wert ? <Check className="h-5 w-5 shrink-0 text-[color:var(--brand)]" aria-hidden /> : null}
          </button>
        ))}
      </div>
      {state.error ? (
        <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

/** „Stimmt so“ unter den Buchungszeiten: bestätigen und zum nächsten Bildschirm. */
export function ZeitenStimmen({ weiter, readOnly }: { weiter: string | null; readOnly: boolean }) {
  const [state, action, pending] = useActionState<AblaufState, FormData>(kalenderZeitenOkAction, {});
  return (
    <form action={action} data-zeiten-stimmen>
      {weiter ? <input type="hidden" name="weiter" value={weiter} /> : null}
      <button type="submit" disabled={pending || readOnly} className={HAUPT} data-einrichtung-weiter>
        {pending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
        Stimmt so
      </button>
      {state.error ? (
        <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

/** Kalender ohne Google/Outlook: App-Kalender mit Einladung per Mail einschalten (ohneOnlineKalenderAction). */
export function OhneKalenderStarten({ action, readOnly }: { action: (prev: { ok?: boolean; error?: string }, fd: FormData) => Promise<{ ok?: boolean; error?: string }>; readOnly: boolean }) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run} data-ohne-kalender-form>
      <button type="submit" disabled={pending || readOnly || state.ok} className={HAUPT} data-ohne-kalender-starten>
        {pending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
        So machen wir es
      </button>
      {state.error ? (
        <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

/** „Ohne Postfach weiter“: E-Mail-Funktionen aus, Schritt erledigt. */
export function OhnePostfachWeiter({ readOnly }: { readOnly: boolean }) {
  const [state, action, pending] = useActionState<AblaufState, FormData>(ohnePostfachAction, {});
  return (
    <form action={action} data-ohne-postfach>
      <button type="submit" disabled={pending || readOnly} className={HAUPT} data-einrichtung-weiter>
        {pending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
        Ohne Postfach weiter
      </button>
      {state.error ? (
        <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
