"use client";

// Fragen zur Angebotsberechnung direkt auf der Erfolgsseite der Buchung (Ole, 19.12.2026, Auftrag 2). Gleiche Fragen wie
// die WhatsApp-Vorbereitung (lib/vorbereitung, termin-strecke.ts seitenStand), eine Frage pro Schritt mit Fortschritt,
// Auswahlknöpfe statt Freitext, jede Antwort sofort gespeichert (Abbruch verliert nichts), unten „Lieber im Termin
// besprechen“. Danach der Dank, optional Police per WhatsApp und [Termin-Updates per WhatsApp]; erst dann der Rest der Seite
// (z. B. die Komplettcheck-Frage, `nachher`).

import { useState, useTransition } from "react";
import { Check, MessageCircle } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { fettTeile } from "@/lib/termin-strecke-texte";
import type { SeitenFrage } from "@/lib/whatsapp/termin-strecke";
import { vorabAntwortAction, vorabRestAction } from "./actions";

export type VorabFragenProps = {
  token: string;
  intro: string;
  dank: string;
  fragen: SeitenFrage[];
  offenHaupt: number;
  /** /book/manage/<token>/whatsapp?art=updates; null ohne WhatsApp-Nummer */
  updatesHref: string | null;
  /** Police per WhatsApp schicken (nur Sachsparten, Regeln des Policen-Moduls im Chat); null = nicht anbieten */
  policeHref: string | null;
  du: boolean;
  /** Rest der Seite nach den Fragen (z. B. Komplettcheck) */
  nachher?: React.ReactNode;
};

function Fett({ text }: { text: string }) {
  return (
    <>
      {fettTeile(text).map((t, i) => (t.fett ? <b key={i}>{t.text}</b> : <span key={i}>{t.text}</span>))}
    </>
  );
}

export function VorabFragen(p: VorabFragenProps) {
  const [fragen, setFragen] = useState(p.fragen);
  const [gesamt] = useState(Math.max(1, p.offenHaupt));
  const [offen, setOffen] = useState(p.offenHaupt);
  const [fertig, setFertig] = useState<"" | "fertig" | "termin">(p.fragen.length ? "" : "fertig");
  const [text, setText] = useState("");
  const [auswahl, setAuswahl] = useState<string[]>([]);
  const [nachfrage, setNachfrage] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const f = fragen[0];
  const schritt = Math.min(gesamt, gesamt - offen + 1);

  function senden(e: { option?: string; optionen?: string[]; text?: string }) {
    if (!f) return;
    setFehler(null);
    start(async () => {
      const r = await vorabAntwortAction(p.token, f.id, { ...e, zweiter: !!nachfrage });
      if (!r.ok) {
        if (r.nachfrage) setNachfrage(r.nachfrage);
        else setFehler(r.fehler ?? "Das hat nicht geklappt.");
        return;
      }
      setNachfrage(null);
      setText("");
      setAuswahl([]);
      setFragen(r.fragen);
      setOffen(r.offenHaupt);
      if (r.rest) setFertig("termin");
      else if (!r.fragen.length) setFertig("fertig");
    });
  }

  function imTermin() {
    start(async () => {
      await vorabRestAction(p.token);
      setFertig("termin");
    });
  }

  if (fertig) {
    return (
      <>
        <div className="mt-5 rounded-xl bg-[color:var(--brand-soft)] p-4" data-vorab-fertig={fertig}>
          <p className="flex items-start gap-2 text-[15px] font-semibold leading-snug">
            <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
            {fertig === "fertig" ? p.dank : "Alles klar, den Rest besprechen wir im Termin."}
          </p>
          {p.policeHref && fertig === "fertig" ? (
            <a href={p.policeHref} className="mt-2 block py-1.5 text-sm font-medium text-[color:var(--brand-dark)] underline" data-vorab-police>
              {p.du ? "Deine aktuelle Police gern vorab per WhatsApp schicken" : "Ihre aktuelle Police gern vorab per WhatsApp schicken"}
            </a>
          ) : null}
          {p.updatesHref ? (
            <a href={p.updatesHref} className={buttonClass("secondary", "md", "mt-3 h-11 w-full sm:w-auto")} data-vorab-updates>
              <MessageCircle className="h-4 w-4" /> Termin-Updates per WhatsApp
            </a>
          ) : null}
        </div>
        {p.nachher}
      </>
    );
  }

  const auswahlFrage = f.optionen.length > 0;
  return (
    <section className="mt-5 rounded-xl bg-[color:var(--brand-soft)] p-4" data-vorab-fragen aria-live="polite">
      <p className="text-sm leading-snug">{p.intro}</p>
      <div className="mt-3 flex items-center gap-2" aria-label={`Frage ${schritt} von ${gesamt}`}>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white" role="progressbar" aria-valuemin={0} aria-valuemax={gesamt} aria-valuenow={schritt - 1}>
          <div className="h-full rounded-full bg-[color:var(--brand)] transition-all" style={{ width: `${Math.round(((schritt - 1) / gesamt) * 100)}%` }} />
        </div>
        <span className="text-xs tabular-nums text-[color:var(--muted)]" data-vorab-schritt>
          {schritt} von {gesamt}
        </span>
      </div>
      <h2 className="mt-3 text-[17px] font-semibold leading-snug" data-vorab-frage={f.id}>
        <Fett text={f.frage} />
      </h2>
      {nachfrage ? (
        <p className="mt-2 text-sm text-amber-800" role="status" data-vorab-nachfrage>
          <Fett text={nachfrage} />
        </p>
      ) : null}
      {fehler ? (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {fehler}
        </p>
      ) : null}
      {auswahlFrage && !f.mehrfach ? (
        <div className="mt-3 grid gap-2" data-vorab-optionen>
          {f.optionen.map((o) => (
            <button
              key={o.id}
              type="button"
              disabled={pending}
              onClick={() => senden({ option: o.id })}
              className={buttonClass("secondary", "md", "h-auto min-h-12 w-full justify-start whitespace-normal py-2.5 text-left text-base")}
            >
              <span>
                {o.titel}
                {o.beschreibung ? <span className="block text-xs font-normal text-[color:var(--muted)]">{o.beschreibung}</span> : null}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {auswahlFrage && f.mehrfach ? (
        <div className="mt-3 grid gap-2" data-vorab-mehrfach>
          {f.optionen.map((o) => {
            const an = auswahl.includes(o.id);
            return (
              <label key={o.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 py-2.5 text-base has-checked:border-[color:var(--brand)]">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={an}
                  onChange={() => setAuswahl((x) => (an ? x.filter((y) => y !== o.id) : [...x, o.id]))}
                />
                {o.titel}
              </label>
            );
          })}
          <button type="button" disabled={pending || !auswahl.length} onClick={() => senden({ optionen: auswahl })} className={buttonClass("secondary", "md", "h-12 w-full text-base font-semibold")}>
            Weiter
          </button>
        </div>
      ) : null}
      {!auswahlFrage ? (
        <form
          className="mt-3 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) senden({ text });
          }}
          data-vorab-text
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            inputMode={f.zahl ? "numeric" : "text"}
            aria-label={f.frage}
            placeholder={f.einheit ? `in ${f.einheit}` : undefined}
            className="h-12 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-base focus:border-[color:var(--brand)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)]/15"
          />
          <button type="submit" disabled={pending || !text.trim()} className={buttonClass("secondary", "md", "h-12 w-full text-base font-semibold")}>
            Weiter
          </button>
          {f.knoepfe.length ? (
            <div className="flex flex-wrap gap-2">
              {f.knoepfe.map((o) => (
                <button key={o.id} type="button" disabled={pending} onClick={() => senden({ option: o.id })} className={buttonClass("ghost", "md", "h-11")}>
                  {o.titel}
                </button>
              ))}
            </div>
          ) : null}
        </form>
      ) : null}
      <button type="button" onClick={imTermin} disabled={pending} className="mt-3 block w-full py-2.5 text-center text-sm text-[color:var(--muted)] underline" data-vorab-im-termin>
        Lieber im Termin besprechen
      </button>
    </section>
  );
}
