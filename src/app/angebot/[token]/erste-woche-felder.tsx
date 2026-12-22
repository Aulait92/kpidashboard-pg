"use client";

// „Ihre erste Woche“ auf der Angebotsseite (Ole, 20.11.2026; nur Pay-per-Lead + Software mit Lead-Produkt):
// Anzahl wählen, jede Woche wiederholen, Registernummer. Verbindlich prüft und rechnet der Server (lib/offers.ts).

import type { Dispatch, SetStateAction } from "react";
import { Minus, Plus } from "lucide-react";
import { ERSTE_WOCHE_MIN, ERSTE_WOCHE_MAX, ersteBestellungSumme, ersteWocheBetrag, ihreErsteBestellung, ohneRegisterpruefung } from "@/lib/ppl/erste-woche-shared";
import { bruttoJeLead } from "@/lib/ppl/steuer";

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const field =
  "mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-[15px] outline-none focus:border-[color:var(--brand)] focus:ring-2 focus:ring-[color:var(--brand)]/20";

/** Ein Produkt der ersten Bestellung (Name, Produkt, Preis je Lead netto, vorausgewählte Anzahl). */
export type ErsteWocheProdukt = { name: string; productKey: string; price: number; quantity: number; wochen?: number | null };

export type ErsteWocheProps = {
  /** Produkte der ersten Bestellung (Ole, 04.12.2026: mehrere möglich; Anzahl wählt der Kunde je Produkt) */
  produkte: ErsteWocheProdukt[];
  /** Software im Monat netto (eigene Rechnung) */
  softwareMonatlich: number;
  /** Vorschlag aus Erstinformation bzw. Kundenkonto */
  registerVorschlag: string | null;
  /** „Nur Leads“ (24.11.2026): „Ihre erste Bestellung“, ohne Software, Wiederholung standardmäßig aus */
  nurLeads?: boolean;
};

/** Gewählte Anzahl je Produkt und Wiederholung liegen im Annahmeformular (für „Das vereinbaren Sie mit dem Klick“). */
export type ErsteWocheWahlState = { qtys: number[]; setQtys: Dispatch<SetStateAction<number[]>>; autoRenew: boolean; setAutoRenew: (v: boolean) => void };

/** Minus, Anzahl, Plus (Feld „ersteWocheMenge“ je Produkt, in der Reihenfolge des Angebots). */
function Menge({ qty, setQty, label }: { qty: number; setQty: (f: (q: number) => number) => void; label: string }) {
  const step = qty >= 50 ? 10 : 5;
  return (
    <div className="flex shrink-0 items-center rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white">
      <button type="button" aria-label="Weniger" onClick={() => setQty((q) => Math.max(ERSTE_WOCHE_MIN, q - step))} className="flex h-11 w-11 items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--foreground)]">
        <Minus className="h-4 w-4" />
      </button>
      <input
        name="ersteWocheMenge"
        inputMode="numeric"
        value={qty}
        onChange={(e) => {
          const v = Math.min(ERSTE_WOCHE_MAX, Number(e.target.value.replace(/\D/g, "")) || 0);
          setQty(() => v);
        }}
        onBlur={() => setQty((q) => Math.max(ERSTE_WOCHE_MIN, q))}
        className="h-11 w-16 border-x border-[color:var(--border)] text-center text-base font-semibold tabular-nums outline-none"
        aria-label={label}
      />
      <button type="button" aria-label="Mehr" onClick={() => setQty((q) => Math.min(ERSTE_WOCHE_MAX, q + step))} className="flex h-11 w-11 items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--foreground)]">
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

export function ErsteWocheFelder({ qtys, setQtys, autoRenew, setAutoRenew, ...p }: ErsteWocheProps & ErsteWocheWahlState) {
  const mehrere = p.produkte.length > 1;
  const zeilen = p.produkte.map((w, i) => {
    const qty = qtys[i] ?? ERSTE_WOCHE_MIN;
    return { w, qty, betrag: ersteWocheBetrag(w, qty), setQty: (f: (q: number) => number) => setQtys((qs) => qs.map((q, j) => (j === i ? f(q) : q))) };
  });
  const frei = zeilen.some((z) => z.betrag.steuer === "steuerfrei_4_11");
  const summe = ersteBestellungSumme(zeilen.map((z) => ({ productKey: z.w.productKey, price: z.w.price, quantity: z.qty }))).summe;
  const titel = ihreErsteBestellung(!!p.nurLeads, p.produkte[0]?.wochen);
  const zuWenig = zeilen.some((z) => z.qty < ERSTE_WOCHE_MIN);
  const software = p.nurLeads ? null : (
    <div className="text-[color:var(--muted)] sm:ml-auto sm:text-right">
      dazu Software {eur(p.softwareMonatlich)} netto im Monat
      <span className="block text-xs">eigene Rechnung</span>
    </div>
  );
  const erste = zeilen[0];
  // Nur Kindersparplan (Ole, 22.12.2026): keine Registerprüfung, also auch keine Registernummer abfragen
  const mitRegister = !ohneRegisterpruefung(p.produkte);
  return (
    <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 text-sm sm:p-5" data-erste-woche>
      {mehrere ? (
        <>
          <div className="text-base font-semibold">{titel}</div>
          <ul className="mt-2 divide-y divide-[#e5e7eb]">
            {zeilen.map((z) => (
              <li key={`${z.w.productKey}|${z.w.name}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" data-erste-woche-produkt={z.w.name}>
                <div className="min-w-0 flex-1 basis-full sm:basis-0">
                  <div className="font-medium">{z.w.name}</div>
                  <div className="text-xs text-[color:var(--muted)]">
                    {eur(bruttoJeLead(z.w.price, z.betrag.steuer))} je Lead · {z.betrag.steuer === "steuerfrei_4_11" ? "umsatzsteuerfrei" : "inkl. 19 % USt."}
                  </div>
                </div>
                <Menge qty={z.qty} setQty={z.setQty} label={`Anzahl Leads ${z.w.name}`} />
                <div className="ml-auto w-24 text-right font-semibold tabular-nums">{eur(z.betrag.brutto)}</div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-4 border-t border-[#e5e7eb] pt-3">
            <div>
              <span className="text-[color:var(--muted)]">Zusammen </span>
              <span className="text-lg font-semibold tabular-nums" data-erste-woche-summe>
                {eur(summe)}
              </span>
            </div>
            {software}
          </div>
        </>
      ) : erste ? (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-base font-semibold">{titel}</div>
            <div className="text-[color:var(--muted)]">
              {erste.w.name} · {eur(bruttoJeLead(erste.w.price, erste.betrag.steuer))} je Lead
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <Menge qty={erste.qty} setQty={erste.setQty} label={p.nurLeads ? "Anzahl Leads in der ersten Bestellung" : "Anzahl Leads in der ersten Woche"} />
            <div>
              <div className="text-lg font-semibold tabular-nums" data-erste-woche-summe>
                {eur(erste.betrag.brutto)}
              </div>
              <div className="text-[color:var(--muted)]">{erste.betrag.steuer === "steuerfrei_4_11" ? "umsatzsteuerfrei nach § 4 Nr. 11 UStG" : "inkl. 19 % USt."}</div>
            </div>
            {software}
          </div>
        </>
      ) : null}
      {zuWenig ? <p className="mt-2 text-rose-700">Bitte mindestens {ERSTE_WOCHE_MIN} Leads wählen.</p> : null}
      <label className="mt-3 flex min-h-10 items-center gap-2">
        <input type="checkbox" name="ersteWocheWiederholen" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} className="h-5 w-5 accent-[color:var(--brand)]" />
        {mehrere ? "Jede Woche wiederholen, alle Produkte (in der App jederzeit änderbar)" : "Jede Woche wiederholen (in der App jederzeit änderbar)"}
      </label>
      {mitRegister ? (
        <div className="mt-3">
          <label htmlFor="registerNr" className="font-medium">
            Ihre Registernummer (Vermittlerregister)
          </label>
          <input
            id="registerNr"
            name="registerNr"
            required
            defaultValue={p.registerVorschlag ?? ""}
            placeholder="D-XXXX-XXXXX-XX"
            autoCapitalize="characters"
            pattern="\s*[Dd][\s\-]?([A-Za-z0-9]{4}[\s\-]?[A-Za-z0-9]{5}[\s\-]?[A-Za-z0-9]{2}|[A-Za-z][\s\-]?[0-9]{3}[\s\-]?[A-Za-z0-9]{4}[\s\-]?[0-9]{2})\s*"
            title="Registernummer aus dem Vermittlerregister, z. B. D-XXXX-XXXXX-XX"
            className={field}
          />
          <p className="mt-1 text-xs text-[color:var(--muted)]">
            {frei
              ? "Leads an geprüfte Versicherungsvermittler sind umsatzsteuerfrei. Wir prüfen Ihre Nummer kurz, dann starten Abbuchung und Lieferung."
              : "Wir prüfen Ihre Nummer kurz, dann starten Abbuchung und Lieferung."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
