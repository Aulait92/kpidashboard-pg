"use client";

// Geführte Einrichtung (Ole, 19.12.2026): EIN Bildschirm je Frage, wie die Fragen auf der Buchungs-Erfolgsseite
// (app/book/[slug]/vorab-fragen.tsx): große Tippziele, eine Hauptaktion, jede Antwort sofort gespeichert, danach direkt
// die nächste Frage. Vorausgefülltes (Impressum der Webseite, Angebot, Vertriebskontakt) nur bestätigen.

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { buttonClass, inputClass } from "@/components/ui";
import { FileDrop } from "@/components/ui/file-drop";
import { ERSTINFO_MAX_BYTES, TIPPGEBER_HINWEIS, VERGUETUNG_LABEL, VERMITTLER_STATUS, type ErstinfoDaten, type Verguetung } from "@/lib/erstinformation-shared";
import type { AngabenTeil } from "@/lib/einrichtung-ablauf";
import { saveAngabeTeilAction, saveErstinfoAction, saveErstinfoTeilAction, saveImpressumWeiterAction, type ErstinfoState, type SetupState } from "./actions";

const FELD = inputClass("h-12 text-base sm:h-12 sm:text-base");
const HAUPT = buttonClass("primary", "md", "h-auto min-h-[52px] w-full whitespace-normal py-3 text-base font-semibold");
const OPTION =
  "flex min-h-[56px] w-full items-center gap-3 rounded-[var(--radius-md)] border border-[color:var(--border-strong)] bg-white px-4 py-3 text-left text-base transition hover:border-[color:var(--brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] focus-visible:ring-offset-2 disabled:opacity-60 aria-pressed:border-[color:var(--brand)] aria-pressed:bg-[color:var(--brand-soft)]";

/** Fehlerzeile direkt unter der Frage (Bildschirmleser lesen sie vor). */
function Fehler({ text, id }: { text?: string; id: string }) {
  return text ? (
    <p id={id} role="alert" className="mt-3 text-sm font-medium text-rose-700">
      {text}
    </p>
  ) : null;
}

/** Hauptknopf mit Ladezustand; „Stimmt, weiter“, wenn der Wert schon da war. */
function Weiter({ pending, disabled, label }: { pending: boolean; disabled?: boolean; label: string }) {
  return (
    <button type="submit" disabled={pending || disabled} className={`${HAUPT} mt-6`} data-einrichtung-weiter>
      {pending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
      {label}
    </button>
  );
}

/** Fokus auf das erste Feld, sobald die Frage erscheint (Tastatur und Bildschirmleser starten hier). */
function useAutofokus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    // Am Handy nicht sofort die Tastatur aufklappen: nur ab Tablet-Breite fokussieren
    if (window.matchMedia("(min-width: 640px)").matches) ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}

export type AngabenWerte = { anrede: string; name: string; firma: string; telefon: string; anschrift: string; registerNummer: string; vorOrt: boolean; ansprache: "sie" | "du" };

/** Eine Frage aus „Ihre Angaben“. `quelle` nennt, woher ein vorausgefüllter Wert stammt (z. B. „Ihrem Impressum“). */
export function AngabeFrage({
  teil,
  werte,
  quelle,
  readOnly,
  danach,
}: {
  teil: AngabenTeil;
  werte: AngabenWerte;
  quelle: string | null;
  readOnly: boolean;
  /** Ziel nach der letzten Frage (nächster offener Schritt) */
  danach: string;
}) {
  const [state, action, pending] = useActionState<SetupState, FormData>(saveAngabeTeilAction, {});
  const erstes = useAutofokus<HTMLInputElement & HTMLTextAreaElement>();
  const [anrede, setAnrede] = useState(werte.anrede);
  const fehlerId = `fehler-${teil}`;
  const fehler = state.error;
  const hinweis = quelle ? (
    <p className="mt-2 flex items-center gap-1.5 text-sm text-[color:var(--muted)]" data-vorausgefuellt>
      <Check className="h-4 w-4 shrink-0 text-[color:var(--success)]" aria-hidden /> Aus {quelle} übernommen. Stimmt es?
    </p>
  ) : null;
  const gemeinsam = (
    <>
      <input type="hidden" name="teil" value={teil} />
      <input type="hidden" name="danach" value={danach} />
    </>
  );
  const aria = { "aria-invalid": fehler ? true : undefined, "aria-describedby": fehler ? fehlerId : undefined } as const;

  if (teil === "vorort" || teil === "ansprache") {
    // Auswahlfragen: ein Tipp beantwortet und geht weiter
    const optionen =
      teil === "vorort"
        ? [
            { wert: "ja", titel: "Ja, auch vor Ort", text: werte.anschrift ? `In Ihrer Agentur: ${werte.anschrift.replace(/\s*\n\s*/g, ", ")}` : "In Ihrer Agentur" },
            { wert: "nein", titel: "Nein, nur Telefon und Video", text: "Kunden wählen Telefon oder Video." },
          ]
        : [
            { wert: "sie", titel: "Sie", text: "„Guten Tag Frau Schulz, haben Sie Zeit für …“" },
            { wert: "du", titel: "Du", text: "„Hallo Lea, hast du Zeit für …“" },
          ];
    const aktuell = teil === "vorort" ? (werte.vorOrt ? "ja" : "nein") : werte.ansprache;
    return (
      <form action={action} aria-busy={pending} data-angabe={teil}>
        {gemeinsam}
        <div className="grid gap-2" role="group" aria-label={teil === "vorort" ? "Termine vor Ort" : "Ansprache Ihrer Leads"}>
          {optionen.map((o) => (
            <button
              key={o.wert}
              type="submit"
              name={teil === "vorort" ? "vorOrt" : "ansprache"}
              value={o.wert}
              disabled={pending || readOnly}
              aria-pressed={aktuell === o.wert}
              className={OPTION}
              data-option={o.wert}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{o.titel}</span>
                <span className="mt-0.5 block text-sm text-[color:var(--muted)]">{o.text}</span>
              </span>
              {aktuell === o.wert ? <Check className="h-5 w-5 shrink-0 text-[color:var(--brand)]" aria-hidden /> : null}
            </button>
          ))}
        </div>
        <Fehler text={fehler} id={fehlerId} />
      </form>
    );
  }

  return (
    <form action={action} aria-busy={pending} data-angabe={teil}>
      {gemeinsam}
      {teil === "name" ? (
        <>
          <fieldset>
            <legend className="sr-only">Anrede</legend>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["Herr", "Herr"],
                  ["Frau", "Frau"],
                  ["keine", "Ohne"],
                ] as const
              ).map(([k, l]) => (
                <label key={k} className={`${OPTION} min-h-12 justify-center text-center font-medium has-[:checked]:border-[color:var(--brand)] has-[:checked]:bg-[color:var(--brand-soft)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:var(--brand)]`}>
                  <input type="radio" name="anrede" value={k} checked={anrede === k} onChange={() => setAnrede(k)} className="sr-only" disabled={readOnly} />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor="angabe-name" className="mt-4 block text-sm font-medium">
            Vor- und Nachname
          </label>
          <input ref={erstes} id="angabe-name" name="name" defaultValue={werte.name} autoComplete="name" required className={`${FELD} mt-1`} placeholder="z. B. Max Berger" disabled={readOnly} {...aria} />
        </>
      ) : teil === "telefon" ? (
        <>
          <label htmlFor="angabe-telefon" className="sr-only">
            Telefonnummer
          </label>
          <input ref={erstes} id="angabe-telefon" name="telefon" type="tel" inputMode="tel" defaultValue={werte.telefon} autoComplete="tel" required className={FELD} placeholder="z. B. 0171 1234567" disabled={readOnly} {...aria} />
        </>
      ) : teil === "anschrift" ? (
        <>
          <label htmlFor="angabe-anschrift" className="sr-only">
            Geschäftsanschrift
          </label>
          <textarea
            ref={erstes}
            id="angabe-anschrift"
            name="anschrift"
            rows={2}
            defaultValue={werte.anschrift}
            autoComplete="street-address"
            required
            className={`${FELD} h-auto py-3 leading-snug`}
            placeholder={"Straße Nr.\nPLZ Ort"}
            disabled={readOnly}
            {...aria}
          />
          <label htmlFor="angabe-firma" className="mt-4 block text-sm font-medium">
            Firma <span className="font-normal text-[color:var(--muted)]">(falls vorhanden)</span>
          </label>
          <input id="angabe-firma" name="firma" defaultValue={werte.firma} autoComplete="organization" className={`${FELD} mt-1`} placeholder="z. B. Agentur Berger GmbH" disabled={readOnly} />
        </>
      ) : (
        <>
          <label htmlFor="angabe-register" className="sr-only">
            Registernummer
          </label>
          <input
            ref={erstes}
            id="angabe-register"
            name="registerNummer"
            defaultValue={werte.registerNummer}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="characters"
            required
            className={`${FELD} font-medium tracking-wide tabular-nums`}
            placeholder="D-XXXX-XXXXX-XX"
            disabled={readOnly}
            {...aria}
          />
          {!quelle ? (
            <p className="mt-2 text-sm text-[color:var(--muted)]">
              Steht auf Ihrer IHK-Urkunde und im{" "}
              <a href="https://www.vermittlerregister.info" target="_blank" rel="noreferrer" className="font-medium text-[color:var(--brand)] underline">
                Vermittlerregister
              </a>
              .
            </p>
          ) : null}
        </>
      )}
      {hinweis}
      <Fehler text={fehler} id={fehlerId} />
      <Weiter pending={pending} disabled={readOnly} label={quelle ? "Stimmt, weiter" : "Weiter"} />
    </form>
  );
}

// ─── Erstinformation ──────────────────────────────────────────────────────────────────────────────────────────────

/** Ein Bildschirm der Erstinformation (außer Bestätigung): Status, Versicherer, IHK, Pflichtangaben. */
export function ErstinfoTeil({
  teil,
  daten,
  weiter,
  readOnly,
  ausImpressum,
}: {
  teil: "status" | "versicherer" | "ihk" | "pflicht";
  daten: ErstinfoDaten;
  /** Adresse des nächsten Bildschirms */
  weiter: string;
  readOnly: boolean;
  /** Wert stammt aus dem Impressum der Webseite bzw. dem Angebot (nur bestätigen) */
  ausImpressum?: boolean;
}) {
  const [state, action, pending] = useActionState<ErstinfoState, FormData>(saveErstinfoTeilAction, {});
  const [status, setStatus] = useState<string>(daten.status);
  const [verguetung, setVerguetung] = useState<Verguetung[]>(daten.verguetung);
  const [beteiligungen, setBeteiligungen] = useState(!!daten.beteiligungen);
  const [aendern, setAendern] = useState(false);
  const fehlerId = `fehler-erstinfo-${teil}`;
  const kopf = (
    <>
      <input type="hidden" name="teil" value={teil} />
      <input type="hidden" name="weiter" value={weiter} />
    </>
  );

  if (teil === "status") {
    return (
      <form action={action} aria-busy={pending} data-erstinfo-teil="status">
        {kopf}
        <div className="grid gap-2" role="radiogroup" aria-label="Ihr Status als Vermittler">
          {VERMITTLER_STATUS.map((s) => (
            <label key={s.key} className={`${OPTION} cursor-pointer has-[:checked]:border-[color:var(--brand)] has-[:checked]:bg-[color:var(--brand-soft)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:var(--brand)]`}>
              <input type="radio" name="status" value={s.key} checked={status === s.key} onChange={() => setStatus(s.key)} className="sr-only" disabled={readOnly} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{s.label}</span>
                <span className="mt-0.5 block text-sm text-[color:var(--muted)]">{s.hint}</span>
              </span>
              {status === s.key ? <Check className="h-5 w-5 shrink-0 text-[color:var(--brand)]" aria-hidden /> : null}
            </label>
          ))}
        </div>
        {state.tippgeber || status === "tippgeber" ? (
          <p className="mt-3 rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-tippgeber-hinweis>
            {TIPPGEBER_HINWEIS}
          </p>
        ) : null}
        <Fehler text={state.error} id={fehlerId} />
        <Weiter pending={pending} disabled={readOnly || status === "tippgeber"} label={ausImpressum ? "Stimmt, weiter" : "Weiter"} />
      </form>
    );
  }

  if (teil === "versicherer") {
    const mehrere = daten.status === "mehrfachvertreter";
    return (
      <form action={action} aria-busy={pending} data-erstinfo-teil="versicherer">
        {kopf}
        <input type="hidden" name="status" value={daten.status} />
        <label htmlFor="ei-versicherer" className="sr-only">
          {mehrere ? "Versicherer, einer je Zeile" : "Versicherer"}
        </label>
        {mehrere ? (
          <textarea id="ei-versicherer" name="versicherer" rows={3} defaultValue={daten.versicherer.join("\n")} className={`${FELD} h-auto py-3`} placeholder={"z. B. Gothaer Allgemeine Versicherung AG\nHallesche Krankenversicherung a. G."} disabled={readOnly} />
        ) : (
          <input id="ei-versicherer" name="versicherer" defaultValue={daten.versicherer[0] ?? ""} className={FELD} placeholder="z. B. Allianz Versicherungs-AG" disabled={readOnly} />
        )}
        {mehrere ? (
          <fieldset className="mt-4">
            <legend className="text-sm font-medium">Art Ihrer Tätigkeit</legend>
            <label className="mt-2 flex min-h-11 items-start gap-2 text-[15px]">
              <input type="radio" name="erlaubnis" value="abs1" defaultChecked={daten.erlaubnis !== "abs7"} className="mt-1 h-4 w-4 accent-[color:var(--brand)]" />
              <span>Mit eigener Erlaubnis nach § 34d Abs. 1 GewO</span>
            </label>
            <label className="flex min-h-11 items-start gap-2 text-[15px]">
              <input type="radio" name="erlaubnis" value="abs7" defaultChecked={daten.erlaubnis === "abs7"} className="mt-1 h-4 w-4 accent-[color:var(--brand)]" />
              <span>Gebunden nach § 34d Abs. 7 GewO</span>
            </label>
          </fieldset>
        ) : null}
        <p className="mt-2 text-sm text-[color:var(--muted)]">{mehrere ? "Einen Versicherer je Zeile, mit vollem Namen." : "Mit vollem Namen, so wie im Vermittlerregister."}</p>
        <Fehler text={state.error} id={fehlerId} />
        <Weiter pending={pending} disabled={readOnly} label={daten.versicherer.length ? "Stimmt, weiter" : "Weiter"} />
      </form>
    );
  }

  if (teil === "ihk") {
    return (
      <form action={action} aria-busy={pending} data-erstinfo-teil="ihk">
        {kopf}
        <label htmlFor="ei-ihk" className="sr-only">
          Zuständige IHK
        </label>
        <input id="ei-ihk" name="ihk" defaultValue={daten.ihk} className={FELD} placeholder="z. B. IHK München und Oberbayern" disabled={readOnly} />
        {daten.ihk ? (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-[color:var(--muted)]" data-vorausgefuellt>
            <Check className="h-4 w-4 shrink-0 text-[color:var(--success)]" aria-hidden /> Aus Ihrem Impressum übernommen. Stimmt es?
          </p>
        ) : (
          <p className="mt-2 text-sm text-[color:var(--muted)]">Steht auf Ihrer IHK-Urkunde und im Vermittlerregister.</p>
        )}
        <Fehler text={state.error} id={fehlerId} />
        <Weiter pending={pending} disabled={readOnly} label={daten.ihk ? "Stimmt, weiter" : "Weiter"} />
      </form>
    );
  }

  // Übrige Pflichtangaben: übliche Werte auf einen Blick, „Stimmt so“ als Hauptaktion, ändern hinter einem Klick
  const toggle = (v: Verguetung) => setVerguetung((cur) => (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]));
  const zeilen: [string, string][] = [
    ["Beratung", daten.beratung ? "Sie bieten eine Beratung an" : "Keine Beratung"],
    ["Vergütung", verguetung.map((v) => VERGUETUNG_LABEL[v]).join(" und ") || "bitte wählen"],
    ["Andere Zuwendungen von Versicherern", daten.zuwendungen ? "Ja" : "Keine"],
    ["Beteiligungen über 10 %", beteiligungen ? "Ja" : "Keine"],
  ];
  return (
    <form action={action} aria-busy={pending} data-erstinfo-teil="pflicht">
      {kopf}
      {!aendern ? (
        <>
          {/* Werte gehen unverändert mit */}
          <input type="hidden" name="beratung" value={daten.beratung ? "ja" : "nein"} />
          {verguetung.map((v) => (
            <input key={v} type="hidden" name="verguetung" value={v} />
          ))}
          {daten.zuwendungen ? <input type="hidden" name="zuwendungen" value="1" /> : null}
          {beteiligungen ? (
            <>
              <input type="hidden" name="beteiligungenJa" value="1" />
              <input type="hidden" name="beteiligungen" value={daten.beteiligungen ?? ""} />
            </>
          ) : null}
          <dl className="divide-y divide-[color:var(--border)] overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--border)] bg-white" data-pflicht-uebersicht>
            {zeilen.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 px-4 py-3 text-[15px]">
                <dt className="text-[color:var(--muted)]">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <Fehler text={state.error} id={fehlerId} />
          <Weiter pending={pending} disabled={readOnly} label="Stimmt so, weiter" />
          <button type="button" onClick={() => setAendern(true)} disabled={readOnly} className="mt-2 block min-h-11 w-full text-center text-sm font-medium text-[color:var(--brand)] underline-offset-4 hover:underline" data-pflicht-aendern>
            Etwas ändern
          </button>
        </>
      ) : (
        <div className="space-y-5" data-pflicht-felder>
          <fieldset>
            <legend className="text-sm font-medium">Bieten Sie eine Beratung an?</legend>
            <div className="mt-2 flex gap-6 text-[15px]">
              <label className="flex min-h-11 items-center gap-2">
                <input type="radio" name="beratung" value="ja" defaultChecked={daten.beratung} className="h-4 w-4 accent-[color:var(--brand)]" /> Ja
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input type="radio" name="beratung" value="nein" defaultChecked={!daten.beratung} className="h-4 w-4 accent-[color:var(--brand)]" /> Nein
              </label>
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium">Art Ihrer Vergütung</legend>
            <div className="mt-2 flex flex-wrap gap-x-6 text-[15px]">
              {(Object.keys(VERGUETUNG_LABEL) as Verguetung[]).map((v) => (
                <label key={v} className="flex min-h-11 items-center gap-2">
                  <input type="checkbox" name="verguetung" value={v} checked={verguetung.includes(v)} onChange={() => toggle(v)} className="h-4 w-4 accent-[color:var(--brand)]" /> {VERGUETUNG_LABEL[v]}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex min-h-11 items-start gap-2 text-[15px]">
            <input type="checkbox" name="zuwendungen" value="1" defaultChecked={daten.zuwendungen} className="mt-1 h-4 w-4 accent-[color:var(--brand)]" />
            <span>Ich erhalte andere Zuwendungen von Versicherern (z. B. Sachleistungen)</span>
          </label>
          <div>
            <label className="flex min-h-11 items-start gap-2 text-[15px]">
              <input type="checkbox" name="beteiligungenJa" value="1" checked={beteiligungen} onChange={(e) => setBeteiligungen(e.target.checked)} className="mt-1 h-4 w-4 accent-[color:var(--brand)]" />
              <span>Es bestehen Beteiligungen von über 10 % (von mir an einem Versicherer oder umgekehrt)</span>
            </label>
            {beteiligungen ? (
              <textarea name="beteiligungen" rows={2} defaultValue={daten.beteiligungen ?? ""} aria-label="Beteiligungen beschreiben" className={`${FELD} mt-2 h-auto py-3`} placeholder="z. B. Muster Versicherung AG mit 25 % am Kapital" />
            ) : null}
          </div>
          <Fehler text={state.error} id={fehlerId} />
          <Weiter pending={pending} disabled={readOnly} label="Speichern, weiter" />
        </div>
      )}
    </form>
  );
}

/** Impressum bestätigen: Adresse von der Webseite, nur bestätigen; ohne Webseite weiter ohne. */
export function ImpressumBestaetigen({ url, weiter, readOnly }: { url: string | null; weiter: string; readOnly: boolean }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(saveImpressumWeiterAction, {});
  const [aendern, setAendern] = useState(!url);
  return (
    <form action={action} aria-busy={pending} data-erstinfo-teil="impressum">
      <input type="hidden" name="weiter" value={weiter} />
      {!aendern && url ? (
        <>
          <input type="hidden" name="impressumUrl" value={url} />
          <p className="break-all rounded-[var(--radius-md)] border border-[color:var(--border)] bg-white px-4 py-3 text-[15px] font-medium" data-impressum-gefunden>
            {url.replace(/^https?:\/\//, "")}
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-[color:var(--muted)]">
            <Check className="h-4 w-4 shrink-0 text-[color:var(--success)]" aria-hidden /> Auf Ihrer Webseite gefunden.
          </p>
        </>
      ) : (
        <>
          <label htmlFor="ei-impressum" className="sr-only">
            Adresse Ihres Impressums
          </label>
          <input id="ei-impressum" name="impressumUrl" defaultValue={url ?? ""} inputMode="url" autoComplete="url" spellCheck={false} className={FELD} placeholder="z. B. agentur-muster.de/impressum" disabled={readOnly} />
          <p className="mt-2 text-sm text-[color:var(--muted)]">Ohne eigene Webseite einfach weiter: Dann zeigen Ihre Seiten die Erstinformation als Anbieterangaben.</p>
        </>
      )}
      <Fehler text={state.error} id="fehler-impressum" />
      <Weiter pending={pending} disabled={readOnly} label={!aendern && url ? "Stimmt, weiter" : "Weiter"} />
      {!aendern && url ? (
        <button type="button" onClick={() => setAendern(true)} disabled={readOnly} className="mt-2 block min-h-11 w-full text-center text-sm font-medium text-[color:var(--brand)] underline-offset-4 hover:underline">
          Andere Adresse
        </button>
      ) : null}
    </form>
  );
}

/**
 * Letzter Bildschirm der Erstinformation: alles auf einen Blick, so wie Ihre Leads es lesen, und EINE Hauptaktion
 * „Angaben bestätigen“ (setzt bestaetigtAt, gleiche Pflichtprüfung wie bisher). Eigenes PDF des Versicherers optional.
 */
export function ErstinfoBestaetigen({
  daten,
  anrede,
  registerNummer,
  fileName,
  vorschauHref,
  weiter,
  readOnly,
  bearbeiten,
  impressum,
}: {
  /** Adresse des Impressums (null = keine Webseite) */
  impressum?: string | null;
  daten: ErstinfoDaten;
  anrede: string | null;
  registerNummer: string;
  fileName: string | null;
  vorschauHref: string | null;
  weiter: string;
  readOnly: boolean;
  /** Zeile → Bildschirm zum Ändern */
  bearbeiten: { status: string; register: string; adresse: string; ihk: string; pflicht: string; versicherer: string | null; impressum: string };
}) {
  const [state, action, pending] = useActionState<ErstinfoState, FormData>(saveErstinfoAction, {});
  useEffect(() => {
    if (state.ok) window.location.assign(weiter);
  }, [state.ok, weiter]);
  const statusLabel = VERMITTLER_STATUS.find((s) => s.key === daten.status)?.label ?? daten.status;
  const zeilen: { k: string; v: string; href: string }[] = [
    { k: "Name", v: [anrede === "Herr" || anrede === "Frau" ? anrede : "", daten.name, daten.firma ? `(${daten.firma})` : ""].filter(Boolean).join(" "), href: bearbeiten.adresse },
    { k: "Anschrift", v: daten.anschrift.replace(/\s*\n\s*/g, ", "), href: bearbeiten.adresse },
    { k: "Status", v: statusLabel, href: bearbeiten.status },
    ...(bearbeiten.versicherer ? [{ k: "Versicherer", v: daten.versicherer.join(", "), href: bearbeiten.versicherer }] : []),
    { k: "Registernummer", v: registerNummer, href: bearbeiten.register },
    { k: "IHK", v: daten.ihk, href: bearbeiten.ihk },
    ...(impressum !== undefined ? [{ k: "Impressum", v: impressum ? impressum.replace(/^https?:\/\//, "") : "keine eigene Webseite", href: bearbeiten.impressum }] : []),
    { k: "Vergütung", v: daten.verguetung.map((v) => VERGUETUNG_LABEL[v]).join(" und "), href: bearbeiten.pflicht },
  ];
  return (
    <form action={action} aria-busy={pending} data-erstinfo-teil="bestaetigen">
      {/* Alle Angaben gehen unverändert mit (saveErstinfo prüft sie vollständig) */}
      <input type="hidden" name="status" value={daten.status} />
      <input type="hidden" name="registerNummer" value={registerNummer} />
      <input type="hidden" name="anrede" value={anrede ?? ""} />
      <input type="hidden" name="name" value={daten.name} />
      <input type="hidden" name="firma" value={daten.firma} />
      <input type="hidden" name="anschrift" value={daten.anschrift} />
      <input type="hidden" name="telefon" value={daten.telefon} />
      <input type="hidden" name="email" value={daten.email} />
      <input type="hidden" name="versicherer" value={daten.versicherer.join("\n")} />
      <input type="hidden" name="erlaubnis" value={daten.erlaubnis} />
      <input type="hidden" name="beratung" value={daten.beratung ? "ja" : "nein"} />
      {daten.verguetung.map((v) => (
        <input key={v} type="hidden" name="verguetung" value={v} />
      ))}
      {daten.zuwendungen ? <input type="hidden" name="zuwendungen" value="1" /> : null}
      {daten.beteiligungen ? (
        <>
          <input type="hidden" name="beteiligungenJa" value="1" />
          <input type="hidden" name="beteiligungen" value={daten.beteiligungen} />
        </>
      ) : null}
      <input type="hidden" name="ihk" value={daten.ihk} />
      <dl className="divide-y divide-[color:var(--border)] overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--border)] bg-white" data-erstinfo-uebersicht>
        {zeilen.map((z) => (
          <div key={z.k} className="flex items-center gap-3 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <dt className="text-xs text-[color:var(--muted)]">{z.k}</dt>
              <dd className="text-[15px] [overflow-wrap:anywhere]">{z.v || <span className="text-rose-700">fehlt, bitte ergänzen</span>}</dd>
            </div>
            <a href={z.href} className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-[color:var(--brand)] underline-offset-4 hover:underline" aria-label={`${z.k} ändern`}>
              ändern
            </a>
          </div>
        ))}
      </dl>
      {vorschauHref ? (
        <a href={vorschauHref} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-[color:var(--brand)] underline-offset-4 hover:underline">
          So sehen Ihre Leads sie (PDF)
        </a>
      ) : null}
      <details className="mt-2 text-sm" open={!!fileName}>
        <summary className="flex min-h-11 cursor-pointer items-center font-medium text-[color:var(--brand)]">Eigenes PDF Ihres Versicherers verwenden (freiwillig)</summary>
        <p className="mb-2 text-[color:var(--muted)]">{fileName ? `Hochgeladen: ${fileName}. Eine neue Datei ersetzt sie.` : "Dann schickt Ihr Assistent genau dieses Dokument."}</p>
        <FileDrop id="pdf" name="pdf" accept="application/pdf,.pdf" maxBytes={ERSTINFO_MAX_BYTES} label="PDF auswählen" pendingLabel="Wird gespeichert …" disabled={readOnly} />
      </details>
      <Fehler text={state.error} id="fehler-erstinfo-bestaetigen" />
      <Weiter pending={pending} disabled={readOnly || state.ok} label="Angaben bestätigen" />
    </form>
  );
}
