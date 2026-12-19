"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { Clock, Loader2, Plus, Trash2 } from "lucide-react";
import { Card, CardHeader } from "@/components/ui";
import { TAGE_LABEL, type TageAuswahl } from "@/lib/zuteilung-uhrzeit";
import { addZuteilungsRegelAction, removeZuteilungsRegelAction, type ZuteilungState } from "./zuteilung-actions";
import { useConfirm } from "@/components/ui/confirm";

// „Zuteilung nach Uhrzeit“ in den Team-Einstellungen (Ole, 01.12.2026): Zeile je Regel, hinzufügen aufklappbar.

export type ZuteilungsRegelZeile = {
  id: string;
  tage: string;
  von: string;
  bis: string;
  name: string;
  hinweis: string | null;
};

const feld =
  "h-11 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-base sm:text-[15px] outline-none focus:border-[color:var(--brand)] focus:ring-2 focus:ring-[color:var(--brand)]/20";

export function ZuteilungUhrzeit({
  regeln,
  personen,
  readOnly,
}: {
  regeln: ZuteilungsRegelZeile[];
  personen: { id: string; name: string }[];
  readOnly: boolean;
}) {
  const [state, action, pending] = useActionState<ZuteilungState, FormData>(addZuteilungsRegelAction, {});
  const [removing, startRemove] = useTransition();
  const bestaetigen = useConfirm();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  return (
    <Card id="zuteilung-uhrzeit">
      <CardHeader title="Zuteilung nach Uhrzeit" icon={Clock} />
      {regeln.length ? (
        <ul className="divide-y divide-[color:var(--border)] border-b border-[color:var(--border)]">
          {regeln.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-5 py-3" data-zuteilung-regel>
              <div className="min-w-0 flex-1 text-[15px]">
                <span className="block tabular-nums text-[color:var(--muted)]">
                  {r.tage}, {r.von} bis {r.bis}
                </span>
                <span className="font-medium">→ {r.name}</span>
                {r.hinweis ? <span className="block text-sm text-amber-800">{r.hinweis}</span> : null}
              </div>
              {readOnly ? null : (
                <button
                  type="button"
                  aria-label="Regel entfernen"
                  disabled={removing}
                  onClick={async () => {
                    if (!(await bestaetigen({ title: "Regel entfernen?", message: `${r.tage}, ${r.von} bis ${r.bis} → ${r.name}`, confirmLabel: "Entfernen", tone: "danger" }))) return;
                    startRemove(async () => void (await removeZuteilungsRegelAction(r.id)));
                  }}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[color:var(--muted)] hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 pt-4 text-sm text-[color:var(--muted)]">Ohne Regel gehen neue Leads reihum.</p>
      )}
      {readOnly ? null : (
        <details className="group px-5 py-3">
          <summary className="inline-flex h-11 cursor-pointer list-none items-center gap-2 text-[15px] font-medium text-[color:var(--brand)]">
            <Plus className="h-4 w-4" /> Regel hinzufügen
          </summary>
          <form ref={form} action={action} className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="col-span-2 text-sm sm:col-span-1">
              Tage
              <select name="tage" defaultValue="alle" className={`${feld} mt-1`}>
                {(Object.keys(TAGE_LABEL) as TageAuswahl[]).map((k) => (
                  <option key={k} value={k}>
                    {TAGE_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              ab
              <input name="von" type="time" required defaultValue="00:00" className={`${feld} mt-1`} />
            </label>
            <label className="text-sm">
              bis
              <input name="bis" type="time" required defaultValue="13:59" className={`${feld} mt-1`} />
            </label>
            <label className="col-span-2 text-sm sm:col-span-1">
              an
              <select name="userId" required defaultValue="" className={`${feld} mt-1`}>
                <option value="" disabled>
                  Person wählen
                </option>
                {personen.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="col-span-2 flex flex-wrap items-center gap-3 sm:col-span-4">
              <button
                type="submit"
                disabled={pending}
                className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-5 text-[15px] font-semibold hover:border-[color:var(--brand)] disabled:opacity-60"
              >
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Hinzufügen
              </button>
              {state.error ? <span role="alert" className="text-sm font-medium text-rose-700">{state.error}</span> : null}
            </div>
          </form>
        </details>
      )}
    </Card>
  );
}
