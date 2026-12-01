"use client";

// Team-Einstellung „Leads selbst übernehmen“ (Ole, 01.12.2026, lib/lead-ziehen.ts): Standard an, nur der Inhaber ändert sie.
// Aufgeklappt nur, solange sie an ist: Umgang mit Leads, die schon einem anderen Berater gehören.

import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { EINSTELLUNG_TEXT, EINSTELLUNG_TITEL, FREMD_LABEL, FREMD_OPTIONEN, type FremdModus } from "@/lib/lead-ziehen";
import { leadsZiehenEinstellungAction } from "./actions";

export function LeadsZiehenEinstellung({ an: start, fremd: startFremd, readOnly }: { an: boolean; fremd: FremdModus; readOnly: boolean }) {
  const [an, setAn] = useState(start);
  const [fremd, setFremd] = useState<FremdModus>(startFremd);
  const [pending, go] = useTransition();
  const toast = useToast();
  const speichern = (o: { an?: boolean; fremd?: FremdModus }, zurueck: () => void, ok: string) =>
    go(async () => {
      const r = await leadsZiehenEinstellungAction(o);
      if (!r.ok) {
        zurueck();
        toast.show({ message: r.error ?? "Das hat nicht geklappt.", tone: "error" });
      } else toast.show({ message: ok });
    });
  return (
    <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white shadow-[var(--shadow-sm)]" data-leads-ziehen={an ? "an" : "aus"}>
      <div className="flex items-center gap-3 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">{EINSTELLUNG_TITEL}</p>
          <p className="text-sm text-[color:var(--muted)]">{EINSTELLUNG_TEXT}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={an}
          aria-label={EINSTELLUNG_TITEL}
          disabled={pending || readOnly}
          onClick={() => {
            const neu = !an;
            setAn(neu);
            speichern({ an: neu }, () => setAn(!neu), neu ? "Berater können Leads selbst übernehmen" : "Nur Sie teilen Leads zu");
          }}
          className={`relative h-[26px] w-[46px] shrink-0 rounded-full transition disabled:opacity-60 ${an ? "bg-[color:var(--brand)]" : "bg-slate-300"}`}
        >
          <span className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all ${an ? "left-[23px]" : "left-[3px]"}`} />
        </button>
      </div>
      {an ? (
        <label className="flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--border)] px-4 py-3 text-sm">
          <span className="text-[color:var(--muted)]">{FREMD_LABEL}</span>
          <select
            value={fremd}
            disabled={pending || readOnly}
            onChange={(e) => {
              const neu = e.target.value as FremdModus;
              const vorher = fremd;
              setFremd(neu);
              speichern({ fremd: neu }, () => setFremd(vorher), "Gespeichert");
            }}
            className="h-10 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-2.5 text-sm outline-none focus:border-[color:var(--brand)] sm:h-9"
            data-leads-fremd
          >
            {FREMD_OPTIONEN.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}
