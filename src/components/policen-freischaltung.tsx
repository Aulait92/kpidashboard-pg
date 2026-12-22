"use client";

// Zustimmung zur AVV-Ergänzung für Kranken, BU und Leben (Rechtsprüfung A5, Vorgabe Ole 18.11.2026). Daten:
// lib/policen/freischaltung.ts. Just in time (Ole, 22.12.2026): als Karte „Policen mit Gesundheitsangaben annehmen?“
// erst, wenn ein Lead so eine Police geschickt hat (Chat, Kontakt, Heute, Terminvorbereitung); in den Einstellungen immer.

import { useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import type { Freischaltung } from "@/lib/policen/freischaltung";
import { policeAnnehmenAction, policenAvvSpaeterAction, policenAvvZustimmenAction } from "@/app/buyer/einstellungen/policen/actions";

const day = (iso: string) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));

/** ohneKopf: ohne Symbol und Überschrift (Titel steht schon drumherum). imChat: Karte steht im Chat dieses Leads. */
export function PolicenFreischaltung({ f, ort, ohneKopf = false, imChat = false }: { f: Freischaltung; ort: "karte" | "einstellungen"; ohneKopf?: boolean; imChat?: boolean }) {
  if (ort === "karte" && f.wartet) return <PoliceAnnehmen f={f} wartet={f.wartet} imChat={imChat} />;
  return <FreischaltungEinstellungen f={f} ort={ort} ohneKopf={ohneKopf} />;
}

function AvvSheet({ f, offen, schliessen, zustimmen, pending, knopf }: { f: Freischaltung; offen: boolean; schliessen: () => void; zustimmen?: () => void; pending: boolean; knopf: string }) {
  return (
    <Sheet open={offen} onClose={schliessen} title="Ergänzung zum Auftragsverarbeitungsvertrag">
      <div className="max-h-[70vh] space-y-3 overflow-y-auto px-1 pb-2 text-sm leading-relaxed" data-avv-text>
        {f.avv.map((x) => (
          <p key={x.titel}>
            <b>{x.titel}</b> {x.text}
          </p>
        ))}
        {zustimmen ? (
          <button type="button" onClick={zustimmen} disabled={pending} className={buttonClass("primary", "md", "w-full")}>
            {knopf}
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}

/**
 * Just in time (Ole, 22.12.2026): ein Lead hat eine Kranken-, BU- oder Lebens-Police geschickt, die Freigabe fehlt.
 * Eine Hauptaktion. Die Police selbst ist nicht gespeichert (ohne Zustimmung nicht abgerufen und bei Meta gelöscht),
 * deshalb nach dem Zustimmen der Hinweis, sie noch einmal schicken zu lassen.
 */
function PoliceAnnehmen({ f, wartet, imChat }: { f: Freischaltung; wartet: NonNullable<Freischaltung["wartet"]>; imChat: boolean }) {
  const toast = useToast();
  const [lesen, setLesen] = useState(false);
  const [weg, setWeg] = useState(false);
  const [fertig, setFertig] = useState(false);
  const [pending, start] = useTransition();
  if (weg) return null;
  const zustimmen = () =>
    start(async () => {
      const r = await policeAnnehmenAction();
      if (!r.ok) return toast.show({ message: "Das hat nicht geklappt. Bitte noch einmal versuchen.", tone: "error" });
      setLesen(false);
      setFertig(true);
    });
  const nichtJetzt = () =>
    start(async () => {
      setWeg(true);
      await policenAvvSpaeterAction();
    });
  const chatHref = wartet.conversationId ? `/buyer/chats?c=${wartet.conversationId}` : `/buyer/leads/${wartet.leadId}`;
  const knopf = "Zustimmen und Police annehmen";

  return (
    <section className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4 shadow-[var(--shadow-sm)] sm:p-5" data-policen-freischaltung="karte" data-police-annehmen>
      {fertig ? (
        <div className="flex gap-3" role="status" data-police-annehmen-fertig>
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">Ihr Assistent nimmt solche Policen jetzt an</h2>
            <p className="mt-1 text-sm text-[color:var(--muted)]">
              {wartet.erneutSchicken
                ? `Die erste Police von ${wartet.leadName} haben wir zum Schutz nicht aufbewahrt. Bitten Sie ${wartet.leadName}, sie noch einmal zu schicken.`
                : `${wartet.leadName} hat vorher nur für Sachversicherungen eingewilligt. Diese Police sehen Sie sich am besten im Termin gemeinsam an.`}
            </p>
            {imChat || !wartet.erneutSchicken ? null : (
              <Link href={chatHref} className={buttonClass("secondary", "md", "mt-3 w-full sm:w-auto")}>
                Zum Chat mit {wartet.leadName}
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-emerald-600 text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">Policen mit Gesundheitsangaben annehmen?</h2>
            <p className="mt-1 text-sm text-[color:var(--muted)]">
              {imChat ? "Ihr Lead" : wartet.leadName} hat eine Kranken-, BU- oder Lebens-Police geschickt. Damit Ihr Assistent sie für Sie ablegen und auslesen darf, stimmen Sie einmal unserer
              Datenschutz-Ergänzung zu: Speicherung nur in der EU, nur Sie sehen die Unterlagen, Löschung 90 Tage nach dem Termin.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
              <button type="button" onClick={zustimmen} disabled={pending} className={buttonClass("primary", "md", "w-full sm:w-auto")} data-avv-zustimmen>
                {pending ? "Wird gespeichert …" : knopf}
              </button>
              <button type="button" onClick={() => setLesen(true)} className="min-h-10 text-sm font-medium text-[color:var(--brand)] hover:underline" data-avv-lesen>
                Ergänzung lesen
              </button>
              <button type="button" onClick={nichtJetzt} disabled={pending} className="min-h-10 text-sm font-medium text-[color:var(--muted)] hover:underline sm:ml-auto" data-avv-spaeter>
                Nicht jetzt
              </button>
            </div>
          </div>
        </div>
      )}
      <AvvSheet f={f} offen={lesen} schliessen={() => setLesen(false)} zustimmen={fertig ? undefined : zustimmen} pending={pending} knopf={knopf} />
    </section>
  );
}

function FreischaltungEinstellungen({ f, ort, ohneKopf }: { f: Freischaltung; ort: "karte" | "einstellungen"; ohneKopf: boolean }) {
  const toast = useToast();
  const [lesen, setLesen] = useState(false);
  const [weg, setWeg] = useState(false);
  const [pending, start] = useTransition();
  if (weg) return null;
  const an = f.freigeschaltet;
  // Zwei-Faktor-Login erst beim Öffnen der Unterlagen (AVV § 5, Ole 19.12.2026), nicht zum Einschalten

  const zustimmen = () =>
    start(async () => {
      const r = await policenAvvZustimmenAction();
      if (!r.ok) return toast.show({ message: "Das hat nicht geklappt. Bitte noch einmal versuchen.", tone: "error" });
      toast.show({ message: "Ihr Assistent nimmt jetzt auch Kranken-, BU- und Lebens-Policen an" });
      setLesen(false);
    });
  const spaeter = () =>
    start(async () => {
      setWeg(true);
      await policenAvvSpaeterAction();
    });

  const links = (
    <span className="flex flex-wrap gap-x-4 text-sm">
      <button type="button" onClick={() => setLesen(true)} className="min-h-10 font-medium text-[color:var(--brand)] hover:underline" data-avv-lesen>
        Ergänzung lesen
      </button>
      {f.datenschutzUrl ? (
        <a href={f.datenschutzUrl} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center font-medium text-[color:var(--brand)] hover:underline">
          Datenschutzhinweise für Ihre Kunden
        </a>
      ) : null}
    </span>
  );

  return (
    <div className={ort === "karte" ? "rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4 shadow-[var(--shadow-sm)] sm:p-5" : "px-5 py-4"} data-policen-freischaltung={ort}>
      <div className="flex gap-3">
        {ohneKopf ? null : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-emerald-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {ohneKopf ? null : <h2 className="font-semibold">Policen mit Gesundheitsangaben annehmen</h2>}
          {an ? (
            <p className="mt-1 text-sm text-[color:var(--muted)]" data-policen-an>
              {f.intern ? "Eingeschaltet (internes Konto)." : f.zugestimmtAt ? `Eingeschaltet, zugestimmt am ${day(f.zugestimmtAt)}.` : "Eingeschaltet."}
            </p>
          ) : (
            <p className="mt-1 text-sm text-[color:var(--muted)]">
              Diese Unterlagen können Gesundheitsangaben enthalten. Damit Ihr Assistent sie für Sie annehmen und auslesen darf, ergänzen wir unseren Auftragsverarbeitungsvertrag
              (Speicherung nur in der EU, nur Sie sehen die Unterlagen, automatische Löschung 90 Tage nach dem Termin).
            </p>
          )}
          <div className="mt-1">{links}</div>
          {!an ? (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button type="button" onClick={zustimmen} disabled={pending} className={buttonClass("primary", "md", "w-full sm:w-auto")} data-avv-zustimmen>
                  {pending ? "Wird gespeichert …" : "Zustimmen und einschalten"}
                </button>
                {ort === "karte" ? (
                  <button type="button" onClick={spaeter} disabled={pending} className="min-h-10 text-sm font-medium text-[color:var(--muted)] hover:underline" data-avv-spaeter>
                    Später
                  </button>
                ) : null}
              </div>
              <p className="mt-2 text-xs text-[color:var(--muted)]">
                Haftpflicht, Hausrat und Kfz laufen ohne diesen Schritt.
              </p>
            </>
          ) : null}
        </div>
      </div>
      <AvvSheet f={f} offen={lesen} schliessen={() => setLesen(false)} zustimmen={an ? undefined : zustimmen} pending={pending} knopf="Zustimmen und einschalten" />
    </div>
  );
}
