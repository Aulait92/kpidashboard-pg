import { ueberweisungOption, ZAHLART_HINWEIS, ZAHLART_OPTIONEN, ZAHLART_OPTIONEN_MIT_SEPA, ZAHLART_STANDARD, zahlartHinweis, type Zahlart } from "@/lib/zahlart";

/**
 * Auswahl der Zahlart vor dem Weiterleiten zu Stripe: Karte (mit Apple Pay und Google Pay), dazu Überweisung,
 * wenn am Angebot freigegeben. Keine Lastschrift mehr (Ole, 09.12.2026, siehe lib/zahlart.ts). Ohne Hooks, damit sie in
 * Server-Formularen und in Client-Komponenten funktioniert. Feldname „zahlart“.
 */
export function ZahlartAuswahl({
  hint = ZAHLART_HINWEIS,
  value,
  onChange,
  ueberweisungTage = null,
  sepa = false,
}: {
  /** Lastschrift am Angebot freigegeben: zuerst und vorausgewählt (Ole, 14.12.2026) */
  sepa?: boolean;
  hint?: string;
  /** Überweisung am Angebot freigegeben (nur auf Anfrage): dritte Option mit Zahlungsziel in Tagen */
  ueberweisungTage?: number | null;
  /** gesteuert (Client-Komponente); sonst Karte vorausgewählt */
  value?: Zahlart;
  onChange?: (z: Zahlart) => void;
}) {
  const basis = sepa ? ZAHLART_OPTIONEN_MIT_SEPA : ZAHLART_OPTIONEN;
  const optionen = ueberweisungTage ? [...basis, ueberweisungOption(ueberweisungTage)] : basis;
  const standard: Zahlart = sepa ? "sepa" : ZAHLART_STANDARD;
  hint = zahlartHinweis(hint, sepa);
  // Nur eine Zahlart (Karte, Ole 09.12.2026): keine Auswahl zeigen, nur kurz sagen, wie bezahlt wird.
  if (optionen.length === 1) {
    const o = optionen[0];
    return (
      <div className="space-y-1" data-zahlart-auswahl>
        <input type="hidden" name="zahlart" value={o.value} />
        <p className="text-sm font-medium">Zahlung per {o.label}</p>
        <p className="text-sm text-[color:var(--muted)]" data-zahlart-hinweis>
          {hint}
        </p>
      </div>
    );
  }
  return (
    <fieldset className="space-y-2" data-zahlart-auswahl>
      <legend className="mb-2 text-sm font-medium">Zahlart</legend>
      {optionen.map((o) => (
        <label
          key={o.value}
          className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border border-[color:var(--border)] bg-white px-3 py-2.5 text-sm transition has-[:checked]:border-[color:var(--brand)] has-[:checked]:ring-2 has-[:checked]:ring-[color:var(--brand)]/20"
        >
          <input
            type="radio"
            name="zahlart"
            value={o.value}
            {...(value !== undefined
              ? { checked: value === o.value, onChange: () => onChange?.(o.value) }
              : { defaultChecked: o.value === standard })}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--brand)]"
          />
          <span className="min-w-0">
            <span className="block font-semibold">{o.label}</span>
            <span className="block text-xs text-[color:var(--muted)]">{o.detail}</span>
          </span>
        </label>
      ))}
      <p className="text-sm text-[color:var(--muted)]" data-zahlart-hinweis>
        {hint}
      </p>
    </fieldset>
  );
}
