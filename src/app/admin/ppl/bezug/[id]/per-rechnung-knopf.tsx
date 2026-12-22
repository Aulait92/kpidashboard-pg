"use client";

// Wartende erste Woche per Rechnung mit Überweisung abrechnen (Ole, 22.12.2026, lib/ppl/erste-woche-rechnung.ts).
// Rückfall zur automatischen Abrechnung; deaktiviert, solange die Registerprüfung fehlt (Versicherungssparten).
import { useActionState } from "react";
import { ConfirmSubmitButton } from "@/components/ui/confirm";
import { perRechnungAction, type PerRechnungState } from "../../actions";

export function PerRechnungKnopf({ orderId, sperre, betrag, tage }: { orderId: string; sperre: string | null; betrag: string; tage: number }) {
  const [state, action, pending] = useActionState<PerRechnungState, FormData>(perRechnungAction, {});
  return (
    <form action={action} className="inline" data-per-rechnung>
      <input type="hidden" name="orderId" value={orderId} />
      <ConfirmSubmitButton
        disabled={!!sperre || pending}
        title={sperre ?? undefined}
        className="ml-2 font-medium text-[color:var(--brand)] hover:underline disabled:cursor-not-allowed disabled:text-[color:var(--muted)] disabled:no-underline"
        confirm={{
          title: "Per Rechnung abrechnen?",
          message: `Rechnung über ${betrag} mit ${tage} Tagen Zahlungsziel geht per E-Mail an den Kunden. Geliefert wird nach Zahlungseingang.`,
          confirmLabel: "Rechnung senden",
        }}
      >
        {pending ? "Erstellt …" : "Per Rechnung abrechnen"}
      </ConfirmSubmitButton>
      {sperre ? <span className="ml-1 text-xs text-[color:var(--muted)]">({sperre})</span> : null}
      {state.error ? <span role="alert" className="ml-2 block text-xs text-rose-700">{state.error}</span> : null}
      {state.ok ? <span className="ml-2 block text-xs text-emerald-700">{state.ok}</span> : null}
    </form>
  );
}
