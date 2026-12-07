import { ueberweisungOption, ZAHLART_HINWEIS, ZAHLART_OPTIONEN, ZAHLART_STANDARD, type Zahlart } from "@/lib/zahlart";

/**
 * Auswahl der Zahlart vor dem Weiterleiten zu Stripe: Karte (mit Apple Pay und Google Pay) zuerst und
 * vorausgewählt, danach Lastschrift (Ole, 07.12.2026) (siehe lib/zahlart.ts). Ohne Hooks, damit sie in
 * Server-Formularen und in Client-Komponenten funktioniert. Feldname „zahlart“.
 */
export function ZahlartAuswahl({
  hint = ZAHLART_HINWEIS,
  value,
  onChange,
  ueberweisungTage = null,
}: {
  hint?: string;
  /** Überweisung am Angebot freigegeben (nur auf Anfrage): dritte Option mit Zahlungsziel in Tagen */
  ueberweisungTage?: number | null;
  /** gesteuert (Client-Komponente); sonst Karte vorausgewählt */
  value?: Zahlart;
  onChange?: (z: Zahlart) => void;
}) {
  return (
    <fieldset className="space-y-2" data-zahlart-auswahl>
      <legend className="mb-2 text-sm font-medium">Zahlart</legend>
      {(ueberweisungTage ? [...ZAHLART_OPTIONEN, ueberweisungOption(ueberweisungTage)] : ZAHLART_OPTIONEN).map((o) => (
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
              : { defaultChecked: o.value === ZAHLART_STANDARD })}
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
