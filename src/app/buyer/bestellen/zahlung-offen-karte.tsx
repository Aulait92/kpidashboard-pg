"use client";

// Abbuchung fehlgeschlagen (Ole, 04.12.2026, Fall Kuhn, lib/ppl/zahlung-alternativ.ts): eine kompakte Karte mit
// „Mit Karte bezahlen“ (Hauptaktion, Stripe-Bezahlseite) und „Per Überweisung bezahlen“ (klappt Bankdaten auf).

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Copy, CreditCard, Landmark } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui";
import type { ZahlungsAnsicht } from "@/lib/ppl/zahlung-alternativ";
import { ueberweisungAction } from "./actions";

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

function Kopieren({ wert, label }: { wert: string; label: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      aria-label={`${label} kopieren`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(wert);
          setOk(true);
          setTimeout(() => setOk(false), 2000);
        } catch {
          /* Zwischenablage nicht verfügbar */
        }
      }}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[color:var(--muted)] hover:bg-[color:var(--surface-sunken)]"
    >
      {ok ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
    </button>
  );
}

export function ZahlungOffenKarte({ orderId, ansicht, naechsteWoche, disabled }: { orderId: string; ansicht: ZahlungsAnsicht; naechsteWoche?: boolean; disabled?: boolean }) {
  const [offen, setOffen] = useState(ansicht.status === "ueberweisung");
  const [fehler, setFehler] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const u = ansicht.ueberweisung;
  const wartet = ansicht.status === "ueberweisung";

  const ueberweisen = () => {
    setOffen(true);
    if (wartet || disabled) return;
    start(async () => {
      const r = await ueberweisungAction(orderId);
      if (!r.ok) setFehler(r.error ?? "Das hat nicht geklappt.");
    });
  };

  const zeilen: { label: string; wert: string; kopieren?: string }[] = u
    ? [
        { label: "Empfänger", wert: u.inhaber },
        { label: "IBAN", wert: u.iban, kopieren: u.iban.replace(/\s+/g, "") },
        ...(u.bic ? [{ label: "BIC", wert: u.bic }] : []),
        { label: "Betrag", wert: eur(u.betrag), kopieren: u.betrag.toFixed(2).replace(".", ",") },
        { label: "Verwendungszweck", wert: u.zweck, kopieren: u.zweck },
      ]
    : [];

  return (
    <div className="space-y-3" data-zahlung-offen={ansicht.status}>
      <div>
        <p className="font-medium">{wartet
            ? `Überweisung ausstehend${naechsteWoche ? " für nächste Woche" : ""}`
            : `Die Abbuchung${naechsteWoche ? " für nächste Woche" : ""} hat nicht geklappt.`}</p>
        <p className="text-[color:var(--muted)]">
          {wartet ? "Sobald Ihre Überweisung da ist, startet die Lieferung." : "Bitte zahlen Sie per Karte oder Überweisung, danach startet die Lieferung."}
        </p>
      </div>

      {ansicht.karteUrl || u ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          {ansicht.karteUrl ? (
            <ButtonLink href={ansicht.karteUrl} external variant={wartet ? "secondary" : "primary"} size="md" icon={CreditCard} className="w-full sm:w-auto">
              {wartet ? "Doch per Karte bezahlen" : "Mit Karte bezahlen"}
            </ButtonLink>
          ) : null}
          {u && !offen ? (
            <Button type="button" variant={ansicht.karteUrl ? "secondary" : "primary"} size="md" icon={Landmark} onClick={ueberweisen} disabled={pending} className="w-full sm:w-auto" data-per-ueberweisung>
              Per Überweisung bezahlen
            </Button>
          ) : null}
        </div>
      ) : (
        <ButtonLink href="/buyer/konto#zahlart" variant="primary" size="md" icon={CreditCard} className="w-full sm:w-auto">
          Zahlungsart ändern
        </ButtonLink>
      )}

      {u && offen ? (
        <dl className="divide-y divide-[color:var(--border)] rounded-[var(--radius-md)] border border-[color:var(--border)]" data-bankdaten>
          {zeilen.map((z) => (
            <div key={z.label} className="flex items-center gap-2 px-3 py-1.5">
              <div className="min-w-0 flex-1">
                <dt className="text-xs text-[color:var(--muted)]">{z.label}</dt>
                <dd className="break-words font-medium tabular-nums">{z.wert}</dd>
              </div>
              {z.kopieren ? <Kopieren wert={z.kopieren} label={z.label} /> : null}
            </div>
          ))}
        </dl>
      ) : null}
      {fehler ? <p role="alert" className="text-sm font-medium text-rose-700">{fehler}</p> : null}

      {ansicht.karteUrl || u ? (
        <Link href="/buyer/konto#zahlart" className="inline-flex min-h-10 items-center text-sm font-medium text-[color:var(--brand)] hover:underline">
          Karte für künftige Bestellungen speichern
        </Link>
      ) : null}
    </div>
  );
}
