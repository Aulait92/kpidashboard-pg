"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { buttonClass, inputClass } from "@/components/ui";
import { saveProvisionSatzAction } from "./actions";

/**
 * Provisionen direkt in der Einrichtung ändern (Ole, 19.12.2026): jede Zeile antippbar, die Sätze des Produkts klappen an
 * der Zeile auf und werden mit „Übernehmen“ sofort gespeichert. Nur die Hauptzahlen; alles Weitere unter Provisionen.
 */
export type ProvisionZeile = {
  key: string;
  label: string;
  kurz: string;
  felder: { f: "rate" | "trail" | "months" | "promille" | "fixedAmount" | "amount"; label: string; einheit: string; wert: string; prozent: boolean }[];
};

const zahl = (s: string) => {
  const t = s.trim();
  if (t === "") return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

export function ProvisionZeilen({ zeilen, readOnly }: { zeilen: ProvisionZeile[]; readOnly: boolean }) {
  const [offen, setOffen] = useState<string | null>(null);
  return (
    <ul className="divide-y divide-[color:var(--border)] overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--border)] bg-white text-[15px]">
      {zeilen.map((z) => (
        <li key={z.key}>
          <button
            type="button"
            aria-expanded={offen === z.key}
            aria-label={`${z.label}: ${z.kurz}. Ändern`}
            disabled={readOnly}
            onClick={() => setOffen(offen === z.key ? null : z.key)}
            className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[color:var(--brand-soft)] focus-visible:relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--brand)] disabled:cursor-default disabled:hover:bg-transparent"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{z.label}</span>
              <span className="mt-0.5 block text-sm tabular-nums text-[color:var(--muted)] sm:hidden">{z.kurz}</span>
            </span>
            <span className="hidden text-right tabular-nums text-[color:var(--muted)] sm:block">{z.kurz}</span>
            <ChevronDown className={`h-4 w-4 shrink-0 text-[color:var(--muted)] transition ${offen === z.key ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {offen === z.key ? <Bearbeiten zeile={z} fertig={() => setOffen(null)} /> : null}
        </li>
      ))}
    </ul>
  );
}

function Bearbeiten({ zeile, fertig }: { zeile: ProvisionZeile; fertig: () => void }) {
  const router = useRouter();
  const [werte, setWerte] = useState(() => Object.fromEntries(zeile.felder.map((x) => [x.f, x.wert])));
  const [fehler, setFehler] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const speichern = () => {
    const daten: Record<string, number | null> = {};
    for (const x of zeile.felder) {
      const n = zahl(werte[x.f] ?? "");
      if (Number.isNaN(n)) return setFehler("Bitte gültige Zahlen eintragen.");
      daten[x.f] = n == null ? null : x.prozent ? n / 100 : n;
    }
    setFehler(null);
    start(async () => {
      const res = await saveProvisionSatzAction(zeile.key, daten);
      if (res.error) return setFehler(res.error);
      fertig();
      router.refresh();
    });
  };
  return (
    <div className="border-t border-[color:var(--border)] bg-[color:var(--surface-sunken)] px-4 py-4">
      <div className="grid grid-cols-2 gap-3">
        {zeile.felder.map((x) => (
          <label key={x.f} className="block text-sm font-medium">
            {x.label}
            <span className="relative mt-1 block">
              <input
                inputMode="decimal"
                value={werte[x.f] ?? ""}
                onChange={(e) => setWerte((w) => ({ ...w, [x.f]: e.target.value }))}
                className={inputClass("h-12 pr-10 text-base tabular-nums sm:h-12 sm:text-base")}
                aria-invalid={!!fehler}
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[color:var(--muted)]">{x.einheit}</span>
            </span>
          </label>
        ))}
      </div>
      {fehler ? (
        <p role="alert" className="mt-2 text-sm text-[color:var(--danger)]">
          {fehler}
        </p>
      ) : null}
      <button type="button" disabled={pending} onClick={speichern} className={buttonClass("secondary", "md", "mt-3 h-12 w-full text-base")}>
        {pending ? "Speichert …" : "Übernehmen"}
      </button>
    </div>
  );
}
