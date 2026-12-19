"use client";

// Fragen zur Angebotsberechnung direkt auf der Erfolgsseite der Buchung (Ole, 19.12.2026). Gleiche Fragen wie die
// WhatsApp-Vorbereitung (lib/vorbereitung, termin-strecke.ts seitenStand), eine Frage pro Schritt, jede Antwort sofort
// gespeichert (Abbruch verliert nichts).
// Ganz auf das Anfangen ausgelegt (Ole, 19.12.2026): Nutzen als Überschrift, Fortschritt mit Dauer, Auswahlfragen zuerst
// (ein Tipp, automatisch weiter), kein Link „Lieber im Termin besprechen“, nichts zwischen Bestätigung und erster Frage.
// Ohne bekanntes Produkt (allgemeiner Terminlink) zuerst „Worum geht es?“ mit den Produkten der Agentur; bei „Etwas
// anderes“ gleich der Abschluss. Am Ende der Dank, dann der Abschluss (WhatsApp, Kalender, Bestätigung, Komplettcheck).

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { fettTeile, fragenFortschritt, WORUM_ANDERES, worumFrage } from "@/lib/termin-strecke-texte";
import type { SeitenFrage } from "@/lib/whatsapp/termin-strecke";
import { vorabAntwortAction, vorabWorumAction } from "./actions";

export type VorabFragenProps = {
  token: string;
  /** Überschrift mit Nutzen (fragenTitel) */
  titel: string;
  dank: string;
  fragen: SeitenFrage[];
  offenHaupt: number;
  /** Police per WhatsApp schicken (nur Sachsparten, Regeln des Policen-Moduls im Chat); null = nicht anbieten */
  policeHref: string | null;
  du: boolean;
  /** Abschluss nach den Fragen: WhatsApp, Kalender, Bestätigung, Komplettcheck (serverseitig gebaut) */
  abschluss?: React.ReactNode;
  /** „Worum geht es?“ vor den Fragen: Produkte der Agentur mit Fragen; null = Produkt bekannt */
  worum?: { produkte: string[] } | null;
};

function Fett({ text }: { text: string }) {
  return (
    <>
      {fettTeile(text).map((t, i) => (t.fett ? <b key={i}>{t.text}</b> : <span key={i}>{t.text}</span>))}
    </>
  );
}

const OPTION = buttonClass("secondary", "md", "h-auto min-h-[52px] w-full justify-start whitespace-normal py-3 text-left text-base");

export function VorabFragen(p: VorabFragenProps) {
  const [fragen, setFragen] = useState(p.fragen);
  const [worum, setWorum] = useState(!!p.worum?.produkte.length);
  // Nach „Worum geht es?“ zählt die Auswahl als erster Schritt mit
  const [vorweg, setVorweg] = useState(0);
  const [gesamt, setGesamt] = useState(Math.max(1, p.offenHaupt));
  const [offen, setOffen] = useState(p.offenHaupt);
  // ohne: nach „Etwas anderes“ (bzw. Produkt ohne Fragen) gleich der Abschluss, ohne Dank
  const [fertig, setFertig] = useState<"" | "fertig" | "termin" | "ohne">(p.fragen.length || worum ? "" : "fertig");
  const [text, setText] = useState("");
  const [auswahl, setAuswahl] = useState<string[]>([]);
  const [nachfrage, setNachfrage] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const f = fragen[0];
  const schritte = vorweg + gesamt;
  const schritt = worum ? 1 : vorweg + Math.min(gesamt, gesamt - offen + 1);
  const du = p.du ? "du" : "sie";

  function worumWaehlen(produkt: string | null) {
    setFehler(null);
    start(async () => {
      const r = await vorabWorumAction(p.token, produkt);
      if (!r.ok) {
        setFehler(r.fehler ?? "Das hat nicht geklappt. Bitte noch einmal tippen.");
        return;
      }
      setWorum(false);
      if (!r.fragen.length) return setFertig("ohne");
      setFragen(r.fragen);
      setGesamt(Math.max(1, r.offenHaupt));
      setOffen(r.offenHaupt);
      setVorweg(1);
    });
  }

  function senden(e: { option?: string; optionen?: string[]; text?: string }) {
    if (!f) return;
    setFehler(null);
    start(async () => {
      const r = await vorabAntwortAction(p.token, f.id, { ...e, zweiter: !!nachfrage });
      if (!r.ok) {
        if (r.nachfrage) setNachfrage(r.nachfrage);
        else setFehler(r.fehler ?? "Das hat nicht geklappt. Bitte noch einmal tippen.");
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

  if (fertig === "ohne") return <>{p.abschluss}</>;
  if (fertig) {
    return (
      <>
        <div className="mt-5 rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-200" data-vorab-fertig={fertig} aria-live="polite">
          <p className="flex items-start gap-2 text-[17px] font-semibold leading-snug">
            <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
            {fertig === "fertig" ? p.dank : "Alles klar, den Rest besprechen wir im Termin."}
          </p>
          {p.policeHref && fertig === "fertig" ? (
            <a href={p.policeHref} className="mt-1 block py-1.5 pl-7 text-sm font-medium text-[color:var(--brand-dark)] underline" data-vorab-police>
              {p.du ? "Deine aktuelle Police gern vorab per WhatsApp schicken" : "Ihre aktuelle Police gern vorab per WhatsApp schicken"}
            </a>
          ) : null}
        </div>
        {p.abschluss}
      </>
    );
  }

  const kopf = (
    <>
      <h2 className="text-[19px] font-semibold leading-snug tracking-tight" data-vorab-titel>
        {p.titel}
      </h2>
      <div className="mt-3 flex items-center gap-2" aria-label={worum ? "Frage 1" : `Frage ${schritt} von ${schritte}`}>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white" role="progressbar" aria-valuemin={0} aria-valuemax={schritte} aria-valuenow={schritt - 1}>
          {/* kleiner Vorsprung: der Anfang ist schon gemacht */}
          <div className="h-full rounded-full bg-[color:var(--brand)] transition-all" style={{ width: `${Math.max(6, Math.round(((schritt - 1) / schritte) * 100))}%` }} />
        </div>
      </div>
      <p className="mt-1.5 text-xs tabular-nums text-[color:var(--muted)]" data-vorab-schritt>
        {worum ? "Frage 1, etwa 1 Minute" : fragenFortschritt(schritt, schritte)}
      </p>
    </>
  );
  const fehlerZeile = fehler ? (
    <p className="mt-2 text-sm text-red-700" role="alert">
      {fehler}
    </p>
  ) : null;

  if (worum && p.worum) {
    return (
      <section className="mt-4 rounded-xl bg-[color:var(--brand-soft)] p-4" data-vorab-worum aria-live="polite" aria-busy={pending}>
        {kopf}
        <h3 className="mt-4 text-[17px] font-semibold leading-snug">{worumFrage(du)}</h3>
        {fehlerZeile}
        <div className="mt-3 grid gap-2" data-vorab-worum-optionen>
          {[...p.worum.produkte, WORUM_ANDERES].map((o, i, all) => (
            <button key={o} type="button" disabled={pending} onClick={() => worumWaehlen(i === all.length - 1 ? null : o)} className={OPTION} data-vorab-worum-produkt={i === all.length - 1 ? "" : o}>
              {o}
            </button>
          ))}
        </div>
      </section>
    );
  }

  const auswahlFrage = f.optionen.length > 0;
  return (
    <section className="mt-4 rounded-xl bg-[color:var(--brand-soft)] p-4" data-vorab-fragen aria-live="polite" aria-busy={pending}>
      {kopf}
      <h3 className="mt-4 text-[17px] font-semibold leading-snug" data-vorab-frage={f.id}>
        <Fett text={f.frage} />
      </h3>
      {nachfrage ? (
        <p className="mt-2 text-sm text-amber-800" role="status" data-vorab-nachfrage>
          <Fett text={nachfrage} />
        </p>
      ) : null}
      {fehlerZeile}
      {auswahlFrage && !f.mehrfach ? (
        <div className="mt-3 grid gap-2" data-vorab-optionen>
          {f.optionen.map((o) => (
            <button key={o.id} type="button" disabled={pending} onClick={() => senden({ option: o.id })} className={OPTION}>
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
              <label key={o.id} className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 py-2.5 text-base has-checked:border-[color:var(--brand)]">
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
          <button type="button" disabled={pending || !auswahl.length} onClick={() => senden({ optionen: auswahl })} className={buttonClass("primary", "md", "h-12 w-full text-base font-semibold")}>
            Auswahl übernehmen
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
            enterKeyHint="next"
            aria-label={f.frage}
            placeholder={f.einheit ? `in ${f.einheit}` : undefined}
            className="h-12 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 text-base focus:border-[color:var(--brand)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)]/15"
          />
          <button type="submit" disabled={pending || !text.trim()} className={buttonClass("primary", "md", "h-12 w-full text-base font-semibold")}>
            Antwort speichern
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
    </section>
  );
}
