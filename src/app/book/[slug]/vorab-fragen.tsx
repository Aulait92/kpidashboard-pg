"use client";

// Erfolgsseite der Buchung als Schrittfolge (Ole, 19.12.2026): immer EIN Thema je Bildschirm, gleiche Karte, Fortschritt
// fortlaufend über alle Schritte.
//   1. Fragen zur Angebotsberechnung (lib/vorbereitung, termin-strecke.ts seitenStand): Auswahl zuerst, ein Tipp weiter,
//      jede Antwort sofort gespeichert. Ohne bekanntes Produkt (allgemeiner Terminlink) vorweg „Worum geht es?“.
//   2. Komplettcheck allein (Text mit Splittest komplettcheck_text), entfällt, wenn schon beantwortet.
//   3. Police per WhatsApp schicken allein, mit „Später“ (nur Sachsparten mit WhatsApp der Agentur).
//   4. Abschluss: Haken als einziger markanter Moment, Dank, EINE Hauptaktion (Termin-Updates per WhatsApp), Kalender
//      ruhig darunter, Bestätigung und Verwaltung klein.
// Kein Link „Lieber im Termin besprechen“ (Ole, 19.12.2026).

import { useEffect, useRef, useState, useTransition } from "react";
import { MessageCircle } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { fettTeile, fragenFortschritt, POLICE_SPAETER, policeKnopf, WORUM_ANDERES, worumFrage } from "@/lib/termin-strecke-texte";
import type { SeitenFrage } from "@/lib/whatsapp/termin-strecke";
import { vorabAntwortAction, vorabKomplettcheckAction, vorabSchrittAction, vorabWorumAction } from "./actions";

export type VorabFragenProps = {
  token: string;
  /** Überschrift mit Nutzen über den Fragen (fragenTitel) */
  titel: string;
  /** Dank nach beantworteten Fragen bzw. ohne Fragen (ohne Angebot) */
  dank: string;
  dankOhne: string;
  fragen: SeitenFrage[];
  offenHaupt: number;
  du: boolean;
  /** „Worum geht es?“ vor den Fragen: Produkte der Agentur mit Fragen; null = Produkt bekannt */
  worum?: { produkte: string[] } | null;
  /** Komplettcheck-Frage (mit **fett**), null = schon beantwortet bzw. nicht fragen */
  komplettcheck: string | null;
  /** Police-Schritt: Link (wa, art=police) und Texte je Einzahl/Mehrzahl; null = Schritt weglassen */
  police: { href: string; einzeln: { titel: string; text: string }; mehrere: { titel: string; text: string } } | null;
  /** Abschluss unter dem Dank (Hauptaktion WhatsApp, Kalender, Bestätigung, Verwaltung), serverseitig gebaut */
  abschluss: React.ReactNode;
};

type Phase = "worum" | "fragen" | "kc" | "police" | "ende";

function Fett({ text }: { text: string }) {
  return (
    <>
      {fettTeile(text).map((t, i) => (t.fett ? <b key={i} className="font-semibold">{t.text}</b> : <span key={i}>{t.text}</span>))}
    </>
  );
}

const OPTION = buttonClass("secondary", "md", "h-auto min-h-[52px] w-full justify-start whitespace-normal py-3 text-left text-base");
const HAUPT = buttonClass("primary", "md", "h-auto min-h-[52px] w-full whitespace-normal py-3 text-base font-semibold");

/** Gezeichneter Haken im Kreis: der eine markante Moment am Ende. */
function Haken() {
  return (
    <div className="haken-kreis mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-1 ring-emerald-200" aria-hidden>
      <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none">
        <path d="M5 12.5l4.5 4.5L19 7.5" className="haken-strich" stroke="var(--success)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function VorabFragen(p: VorabFragenProps) {
  const start0: Phase = p.worum?.produkte.length ? "worum" : p.fragen.length ? "fragen" : p.komplettcheck ? "kc" : p.police ? "police" : "ende";
  const [phase, setPhase] = useState<Phase>(start0);
  const [fragen, setFragen] = useState(p.fragen);
  // Hauptfragen der Engine (ohne Folgefragen) und wie viele davon offen sind
  const [haupt, setHaupt] = useState(p.offenHaupt);
  const [offen, setOffen] = useState(p.offenHaupt);
  const [beantwortet, setBeantwortet] = useState(false);
  const [kcJa, setKcJa] = useState(false);
  const [text, setText] = useState("");
  const [auswahl, setAuswahl] = useState<string[]>([]);
  const [nachfrage, setNachfrage] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const karte = useRef<HTMLElement>(null);
  const du = p.du ? "du" : "sie";

  // Fortschritt fortlaufend: Worum, Fragen, Komplettcheck, Police
  const vorweg = p.worum?.produkte.length ? 1 : 0;
  const gesamt = vorweg + Math.max(haupt, 0) + (p.komplettcheck ? 1 : 0) + (p.police ? 1 : 0);
  const schritt =
    phase === "worum" ? 1 : phase === "fragen" ? vorweg + Math.min(haupt, haupt - offen + 1) : phase === "kc" ? vorweg + haupt + 1 : gesamt;

  // Neuer Schritt: Fokus auf die Karte (Bildschirmleser, Tastatur), ohne zu springen
  const erster = useRef(true);
  useEffect(() => {
    if (erster.current) {
      erster.current = false;
      return;
    }
    karte.current?.focus({ preventScroll: true });
    karte.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [phase, fragen]);

  // Messung: Komplettcheck bzw. Police gezeigt (einmal)
  useEffect(() => {
    if (phase === "kc") void vorabSchrittAction(p.token, "kc_gezeigt").catch(() => null);
    if (phase === "police" && !p.komplettcheck) void vorabSchrittAction(p.token, "police_gezeigt").catch(() => null);
  }, [phase, p.token, p.komplettcheck]);

  function nachFragen() {
    setPhase(p.komplettcheck ? "kc" : p.police ? "police" : "ende");
  }

  function worumWaehlen(produkt: string | null) {
    setFehler(null);
    start(async () => {
      const r = await vorabWorumAction(p.token, produkt);
      if (!r.ok) return setFehler(r.fehler ?? "Das hat nicht geklappt. Bitte noch einmal tippen.");
      if (!r.fragen.length) return nachFragen();
      setFragen(r.fragen);
      setHaupt(Math.max(1, r.offenHaupt));
      setOffen(r.offenHaupt);
      setPhase("fragen");
    });
  }

  function senden(e: { option?: string; optionen?: string[]; text?: string }) {
    const f = fragen[0];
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
      if (r.rest || !r.fragen.length) {
        setBeantwortet(!r.rest);
        nachFragen();
      }
    });
  }

  function komplettcheck(ja: boolean) {
    setFehler(null);
    start(async () => {
      const r = await vorabKomplettcheckAction(p.token, ja, !!p.police);
      if (!r.ok) return setFehler("Das hat nicht geklappt. Bitte noch einmal tippen.");
      setKcJa(ja);
      setPhase(p.police ? "police" : "ende");
    });
  }

  function policeSpaeter() {
    void vorabSchrittAction(p.token, "police_spaeter").catch(() => null);
    setPhase("ende");
  }

  const fortschritt = (
    <div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white" role="progressbar" aria-label={`Schritt ${schritt} von ${gesamt}`} aria-valuemin={0} aria-valuemax={gesamt} aria-valuenow={schritt - 1}>
        <div className="h-full rounded-full bg-[color:var(--brand)] transition-[width] duration-500 ease-out" style={{ width: `${Math.max(4, Math.round(((schritt - 1) / Math.max(gesamt, 1)) * 100))}%` }} />
      </div>
      <p className="mt-2 text-xs tabular-nums text-[color:var(--muted)]" data-vorab-schritt>
        {phase === "police" ? "Letzter Schritt" : fragenFortschritt(schritt, gesamt)}
      </p>
    </div>
  );
  const fehlerZeile = fehler ? (
    <p className="mt-3 text-sm text-red-700" role="alert">
      {fehler}
    </p>
  ) : null;
  const rahmen = "schritt-in mt-4 rounded-[var(--radius-lg)] bg-[color:var(--brand-soft)] p-5 outline-none";

  // ── 4. Abschluss ───────────────────────────────────────────────────────────────────────────────────────────────
  if (phase === "ende") {
    return (
      <section ref={karte} tabIndex={-1} className="schritt-in mt-8 text-center outline-none" data-vorab-fertig aria-live="polite">
        <Haken />
        <h2 className="mx-auto mt-5 max-w-[19rem] text-[22px] font-semibold leading-tight tracking-tight text-balance">{beantwortet ? p.dank : p.dankOhne}</h2>
        <div className="mt-7 text-left">{p.abschluss}</div>
      </section>
    );
  }

  // ── 3. Police ──────────────────────────────────────────────────────────────────────────────────────────────────
  if (phase === "police" && p.police) {
    const t = kcJa ? p.police.mehrere : p.police.einzeln;
    return (
      <section key="police" ref={karte} tabIndex={-1} className={rahmen} data-vorab-police-schritt aria-live="polite">
        {fortschritt}
        <h2 className="mt-4 text-[22px] font-semibold leading-tight tracking-tight text-pretty">{t.titel}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-[color:var(--foreground)]/80">{t.text}</p>
        <a
          href={p.police.href}
          target="_blank"
          rel="noreferrer"
          onClick={() => setTimeout(() => setPhase("ende"), 400)}
          className={`${HAUPT} mt-5`}
          data-vorab-police
        >
          <MessageCircle className="h-5 w-5 shrink-0" aria-hidden /> {policeKnopf(kcJa)}
        </a>
        <button type="button" onClick={policeSpaeter} className="mt-2 block min-h-11 w-full text-center text-sm text-[color:var(--muted)] underline-offset-4 hover:underline" data-vorab-police-spaeter>
          {POLICE_SPAETER}
        </button>
      </section>
    );
  }

  // ── 2. Komplettcheck ───────────────────────────────────────────────────────────────────────────────────────────
  if (phase === "kc" && p.komplettcheck) {
    return (
      <section key="kc" ref={karte} tabIndex={-1} className={rahmen} data-komplettcheck aria-live="polite" aria-busy={pending}>
        {fortschritt}
        <h2 className="mt-4 text-[20px] font-normal leading-snug tracking-tight text-pretty">
          <Fett text={p.komplettcheck} />
        </h2>
        {fehlerZeile}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" disabled={pending} onClick={() => komplettcheck(true)} className={buttonClass("primary", "md", "h-14 w-full text-base font-semibold")} data-ja>
            Ja, gern
          </button>
          <button type="button" disabled={pending} onClick={() => komplettcheck(false)} className={buttonClass("secondary", "md", "h-14 w-full text-base")} data-nein>
            Nein, danke
          </button>
        </div>
      </section>
    );
  }

  // ── 1a. Worum geht es? ─────────────────────────────────────────────────────────────────────────────────────────
  if (phase === "worum" && p.worum) {
    return (
      <section key="worum" ref={karte} tabIndex={-1} className={rahmen} data-vorab-worum aria-live="polite" aria-busy={pending}>
        {fortschritt}
        <p className="mt-4 text-sm font-medium text-[color:var(--brand-dark)]">{p.titel}</p>
        <h2 className="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-pretty">{worumFrage(du)}</h2>
        {fehlerZeile}
        <div className="mt-5 grid gap-2" data-vorab-worum-optionen>
          {[...p.worum.produkte, WORUM_ANDERES].map((o, i, all) => (
            <button key={o} type="button" disabled={pending} onClick={() => worumWaehlen(i === all.length - 1 ? null : o)} className={OPTION} data-vorab-worum-produkt={i === all.length - 1 ? "" : o}>
              {o}
            </button>
          ))}
        </div>
      </section>
    );
  }

  // ── 1b. Fragen ─────────────────────────────────────────────────────────────────────────────────────────────────
  const f = fragen[0];
  if (!f) return null;
  const auswahlFrage = f.optionen.length > 0;
  return (
    <section key={f.id} ref={karte} tabIndex={-1} className={rahmen} data-vorab-fragen aria-live="polite" aria-busy={pending}>
      {fortschritt}
      <p className="mt-4 text-sm font-medium text-[color:var(--brand-dark)]" data-vorab-titel>
        {p.titel}
      </p>
      <h2 className="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-pretty" data-vorab-frage={f.id}>
        <Fett text={f.frage} />
      </h2>
      {nachfrage ? (
        <p className="mt-2 text-sm text-amber-800" role="status" data-vorab-nachfrage>
          <Fett text={nachfrage} />
        </p>
      ) : null}
      {fehlerZeile}
      {auswahlFrage && !f.mehrfach ? (
        <div className="mt-5 grid gap-2" data-vorab-optionen>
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
        <div className="mt-5 grid gap-2" data-vorab-mehrfach>
          {f.optionen.map((o) => {
            const an = auswahl.includes(o.id);
            return (
              <label key={o.id} className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-3 py-2.5 text-base has-checked:border-[color:var(--brand)]">
                <input type="checkbox" className="h-5 w-5 shrink-0" checked={an} onChange={() => setAuswahl((x) => (an ? x.filter((y) => y !== o.id) : [...x, o.id]))} />
                {o.titel}
              </label>
            );
          })}
          <button type="button" disabled={pending || !auswahl.length} onClick={() => senden({ optionen: auswahl })} className={`${HAUPT} mt-1`}>
            Auswahl übernehmen
          </button>
        </div>
      ) : null}
      {!auswahlFrage ? (
        <form
          className="mt-5 grid gap-2"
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
            aria-label={f.frage.replace(/\*/g, "")}
            placeholder={f.einheit ? `in ${f.einheit}` : undefined}
            className="h-13 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-4 text-base focus:border-[color:var(--brand)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)]/15"
          />
          <button type="submit" disabled={pending || !text.trim()} className={HAUPT}>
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
