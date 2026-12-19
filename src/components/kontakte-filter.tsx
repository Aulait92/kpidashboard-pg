"use client";

// „Filter“ in Kontakte (UX-Entwurf 19.12.2026). Wer: Vermittler, der seine Kontakte durchgeht, oft am Handy. Aufgabe:
// selten den Zeitraum ändern oder Abschlüsse und Verlorene einblenden. Beides lag vorher sichtbar über der Liste (Zeitraum oben rechts,
// Chip „Ohne Verlorene“) und drängte die Liste nach unten; jetzt hinter einem Knopf, die Zahl zeigt geänderte Filter.
// Wirkt sofort über die URL wie FilterChips; Standard: letzte 30 Tage, Abschluss und Verloren ausgeblendet.

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { RANGE_LABELS, type RangeKey } from "@/lib/date-ranges";
import { cn } from "@/lib/utils";

const ZEITRAEUME: Exclude<RangeKey, "custom">[] = ["today", "last7", "last30", "thisMonth", "lastMonth", "thisYear", "max"];
// Standard „Nur offene Kontakte“: Abschluss und Verloren ausgeblendet (Ole, 19.12.2026; vorher nur Verlorene)
const VERLORENE = [
  { value: "aus", label: "Nur offene Kontakte" },
  { value: "zeigen", label: "Auch Abschluss und Verloren" },
  { value: "nur", label: "Nur verlorene" },
] as const;

export function KontakteFilter({
  range,
  verlorene,
  verloreneStandard,
  verloreneWahl = true,
}: {
  range: RangeKey;
  verlorene: "aus" | "zeigen" | "nur";
  /** Wert ohne Parameter (lib/kontakt-liste.ts verloreneStandard) */
  verloreneStandard: "aus" | "zeigen" | "nur";
  /** Nur, wenn es überhaupt Verlorene gibt */
  verloreneWahl?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [offen, setOffen] = useState(false);
  const [pending, start] = useTransition();
  const geaendert = (range !== "last30" ? 1 : 0) + (verloreneWahl && verlorene !== verloreneStandard ? 1 : 0);

  const setze = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const s = next.toString();
    start(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  };

  const wahl = (aktiv: boolean, label: string, onClick: () => void) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-pressed={aktiv}
      className={cn(
        "flex h-11 w-full items-center justify-between rounded-[var(--radius-sm)] px-3 text-left text-[15px] transition hover:bg-[color:var(--surface-sunken)]",
        aktiv && "bg-[color:var(--brand-soft)] font-semibold text-[color:var(--brand-dark)] hover:bg-[color:var(--brand-soft)]",
      )}
    >
      {label}
      {aktiv ? <Check className="h-4 w-4" /> : null}
    </button>
  );

  return (
    <>
      <Button icon={SlidersHorizontal} onClick={() => setOffen(true)} className={cn("h-10 sm:h-9", pending && "opacity-60")} aria-label={geaendert ? `Filter, ${geaendert} geändert` : "Filter"} data-kontakte-filter>
        Filter
        {geaendert ? (
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[color:var(--brand)] px-1.5 text-xs font-semibold tabular-nums text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2">{geaendert}</span>
        ) : null}
      </Button>
      <Sheet
        open={offen}
        onClose={() => setOffen(false)}
        title="Filter"
        footer={
          <div className="flex shrink-0 gap-2 border-t border-[color:var(--border)] p-3">
            {geaendert ? (
              <Button size="md" variant="ghost" className="flex-1" onClick={() => setze({ range: null, from: null, to: null, verlorene: null })}>
                Zurücksetzen
              </Button>
            ) : null}
            <Button size="md" variant="primary" className="flex-1" onClick={() => setOffen(false)}>
              Fertig
            </Button>
          </div>
        }
      >
        <div className="space-y-4 p-4">
          <fieldset>
            <legend className="px-3 pb-1 text-xs font-semibold text-[color:var(--muted)]">Eingegangen</legend>
            {ZEITRAEUME.map((k) => wahl(range === k, RANGE_LABELS[k], () => setze({ range: k === "last30" ? null : k, from: null, to: null })))}
          </fieldset>
          {verloreneWahl ? (
            <fieldset>
              <legend className="px-3 pb-1 text-xs font-semibold text-[color:var(--muted)]">Abschluss und Verloren</legend>
              {VERLORENE.map((o) => wahl(verlorene === o.value, o.label, () => setze({ verlorene: o.value === verloreneStandard ? null : o.value })))}
            </fieldset>
          ) : null}
        </div>
      </Sheet>
    </>
  );
}
