// Geführte Schritte „Kalender verbinden“ und „E-Mail-Postfach verbinden“ (Ole, 19.12.2026): ein Bildschirm je Frage,
// eine Hauptaktion je Bildschirm, Wiedereinstieg am ersten offenen Bildschirm. Liefert Titel, Satz und Inhalt für den
// Schrittrahmen der Einrichtungsseite (page.tsx). Logik: lib/kalender-ablauf.ts, lib/postfach-ablauf.ts.
//
// Kalender: Welcher Kalender? → verbinden (Google/Outlook: ein Knopf; Allianz: Vertreternummer; iPhone/anderer/keinen:
// Einladung per Mail plus Termin-Adresse) → Wann dürfen Leads buchen? („Stimmt so“, Ändern aufklappbar) → Video-Link (nur
// ohne Google/Microsoft) → Test-Einladung (nur App-Kalender). Erledigt-Regeln unverändert (kalenderSchrittFertig).
// Postfach: Welches E-Mail-Programm? → Google bzw. Outlook verbinden (ein Knopf) oder ohne Postfach → Ergebnis. Fehler bei
// der Anmeldung: ohne Postfach weiter (lib/mail/oauth-routes.ts).

import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCircle2, ChevronDown, Clock, Forward, Mail } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { MicrosoftAdminConsent } from "@/components/microsoft-admin-consent";
import { microsoftAdminConsentUrl } from "@/lib/microsoft-admin-consent";
import { AllianzForm, AllianzVerbunden, IcsForm, LeadTimesForm, TerminAdresseHilfe, VideoRaumForm } from "@/components/calendar-sources";
import type { CalendarSetupView } from "@/lib/calendar/setup-view";
import type { VideoWeg } from "@/lib/video-raum";
import {
  connectAllianzAction,
  disconnectAllianzAction,
  ohneOnlineKalenderAction,
  saveIcsAction,
  saveLeadTimesAction,
  saveVideoRaumAction,
} from "@/app/buyer/kalender/source-actions";
import { SmtpForm } from "@/app/buyer/postfach/forms";
import { schrittHref } from "@/lib/einrichtung-ablauf";
import { schrittAuswege } from "@/lib/einrichtung-auswege";
import {
  asKalenderTeil,
  kalenderNachbarn,
  kalenderOptionen,
  kalenderStart,
  kalenderTitel,
  kalenderWeg,
  teilErledigt,
  type KalenderLage,
  type KalenderTeil,
} from "@/lib/kalender-ablauf";
import { asPostfachTeil, POSTFACH_OPTIONEN, postfachBildschirm, postfachRueckmeldung, type PostfachProgramm } from "@/lib/postfach-ablauf";
import { StepExits } from "./forms";
import { TestEinladung } from "./test-einladung";
import { AuswahlFrage, OhneKalenderStarten, OhnePostfachWeiter, ZeitenStimmen } from "./kalender-postfach-teile";

const HAUPT = buttonClass("primary", "md", "h-auto min-h-[52px] w-full whitespace-normal py-3 text-base font-semibold");
const NEBEN = "inline-flex min-h-11 items-center text-sm font-semibold text-[color:var(--brand)] underline-offset-2 hover:underline";

export type GefuehrterBildschirm = {
  titel: string;
  satz: ReactNode;
  unter: { nummer: number; gesamt: number; name: string } | null;
  inhalt: ReactNode;
  /** Zurück innerhalb des Schritts (null = keiner) */
  zurueck: string | null;
  /** Hinweis „Das erledigen wir gemeinsam …“ nur auf dem ersten Bildschirm */
  gemeinsamHinweis: boolean;
};

function Erfolg({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-[var(--radius-md)] bg-white px-4 py-3 text-[15px] font-medium text-emerald-700 shadow-[var(--shadow-sm)]" data-erfolg>
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

function Weiter({ href, label = "Weiter" }: { href: string; label?: string }) {
  return (
    <Link href={href} className={`${HAUPT} mt-5`} data-schritt-weiter>
      {label}
    </Link>
  );
}

function Aufklapper({ titel, children, offen = false, data }: { titel: string; children: ReactNode; offen?: boolean; data?: string }) {
  return (
    <details open={offen} className="group/auf mt-4 text-sm" data-aufklapper={data}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-[color:var(--brand)] [&::-webkit-details-marker]:hidden">
        {titel}
        <ChevronDown className="h-4 w-4 transition group-open/auf:rotate-180" aria-hidden />
      </summary>
      <div className="mt-2 rounded-[var(--radius-md)] bg-white p-4 shadow-[var(--shadow-sm)]">{children}</div>
    </details>
  );
}

// ─── Kalender ──────────────────────────────────────────────────────────────────────────────────────────────────────

export function kalenderBildschirm(o: {
  teilParam: string | undefined;
  gcal: string | undefined;
  lage: KalenderLage;
  calendar: CalendarSetupView;
  erledigt: boolean;
  readOnly: boolean;
  makler: boolean;
  allianzVertreter: boolean;
  allianzMoeglich: boolean;
  terminAdresse: string | null;
  einladungAbsender: string;
  videoWeg: VideoWeg;
}): GefuehrterBildschirm {
  const { lage, calendar, readOnly } = o;
  // Rücksprung aus Google/Microsoft (gcal=…): auf den Verbinden-Bildschirm
  const teil: KalenderTeil = asKalenderTeil(o.teilParam) ?? (o.gcal ? "verbinden" : o.erledigt ? "wahl" : kalenderStart(lage));
  const n = kalenderNachbarn(lage, teil);
  const weg = kalenderWeg(lage);
  const weiterHref = n.weiter ? schrittHref("calendar", n.weiter) : schrittHref(null);
  const weiterLabel = n.weiter ? "Weiter" : "Fertig";
  const spaeter = <StepExits laterHref={schrittHref(null)} readOnly={readOnly} skips={[]} />;
  const basis = { titel: kalenderTitel(teil, weg), unter: { nummer: n.nummer, gesamt: n.gesamt, name: "Kalender" }, zurueck: n.zurueck ? schrittHref("calendar", n.zurueck) : null, gemeinsamHinweis: teil === "wahl" };

  if (teil === "wahl") {
    return {
      ...basis,
      satz: "Damit Leads nur Termine bekommen, wenn Sie wirklich Zeit haben.",
      inhalt: (
        <>
          <AuswahlFrage
            art="kalender"
            label="Ihr Kalender"
            optionen={kalenderOptionen({ allianzMoeglich: o.allianzMoeglich, allianzVertreter: o.allianzVertreter })}
            aktuell={weg}
            readOnly={readOnly}
          />
          {teilErledigt("wahl", lage) && teilErledigt("verbinden", lage) ? <Weiter href={weiterHref} label={o.erledigt ? "Weiter" : "Stimmt, weiter"} /> : null}
          {!o.erledigt ? spaeter : null}
        </>
      ),
    };
  }

  if (teil === "verbinden") {
    const native = calendar.status.native;
    const auswege = schrittAuswege("calendar", { makler: o.makler, allianz: o.allianzVertreter, uebersprungen: lage.uebersprungen });
    const andererWeg = (
      <Link href={schrittHref("calendar", "wahl")} className={NEBEN} data-anderer-weg>
        Anderen Kalender wählen
      </Link>
    );
    let inhalt: ReactNode;
    let satz: ReactNode = null;
    if (lage.uebersprungen && !teilErledigt("verbinden", { ...lage, uebersprungen: false })) {
      // „Mein Versicherer erlaubt das nicht“ schon gewählt: Leads buchen in den Beratungszeiten
      satz = "Sie haben angegeben, dass Ihr Versicherer das nicht erlaubt. Leads buchen dann in Ihren Beratungszeiten.";
      inhalt = <Weiter href={weiterHref} />;
    } else if ((weg === "google" || weg === "microsoft") && native.connected && !native.app) {
      inhalt = (
        <>
          <Erfolg>
            {native.label ?? "Kalender"} verbunden{native.account ? `: ${native.account}` : ""}
          </Erfolg>
          <Weiter href={weiterHref} label={weiterLabel} />
        </>
      );
    } else if (weg === "google" || weg === "microsoft") {
      const fehler = o.gcal && o.gcal !== "connected";
      satz = fehler ? null : "Termine landen dann direkt in Ihrem Kalender, nur in freien Zeiten.";
      inhalt = (
        <>
          {fehler ? (
            <p role="alert" className="mb-4 rounded-[var(--radius-md)] bg-white px-4 py-3 text-[15px] text-rose-700 shadow-[var(--shadow-sm)]" data-kalender-fehler>
              {o.gcal === "consent" ? "Ihr Unternehmen muss die Verbindung erst freigeben." : "Das hat nicht geklappt. Bitte noch einmal versuchen oder einen anderen Kalender wählen."}
            </p>
          ) : null}
          <a
            href={`/api/${weg}/connect?zurueck=einrichtung`}
            aria-disabled={readOnly || undefined}
            tabIndex={readOnly ? -1 : undefined}
            className={`${HAUPT} ${readOnly ? "pointer-events-none opacity-60" : ""}`}
            data-kalender-verbinden={weg}
          >
            {weg === "google" ? "Mit Google verbinden" : "Mit Outlook verbinden"}
          </a>
          {o.gcal === "consent" && microsoftAdminConsentUrl() ? (
            <div className="mt-4">
              <MicrosoftAdminConsent url={microsoftAdminConsentUrl()!} />
            </div>
          ) : null}
          <div className="mt-2">{andererWeg}</div>
          <StepExits laterHref={schrittHref(null)} readOnly={readOnly} skips={auswege} />
        </>
      );
    } else if (weg === "allianz") {
      inhalt = calendar.status.allianz ? (
        <>
          <div className="rounded-[var(--radius-md)] bg-white p-4 shadow-[var(--shadow-sm)]">
            <AllianzVerbunden allianz={calendar.status.allianz} disconnectAction={disconnectAllianzAction} readOnly={readOnly} appKalender={!!native.app} />
          </div>
          <Weiter href={weiterHref} label={weiterLabel} />
        </>
      ) : (
        <>
          <div className="rounded-[var(--radius-md)] bg-white p-4 shadow-[var(--shadow-sm)]" data-kalender-allianz>
            <AllianzForm action={connectAllianzAction} readOnly={readOnly} />
          </div>
          <div className="mt-2">{andererWeg}</div>
          <StepExits laterHref={schrittHref(null)} readOnly={readOnly} skips={auswege} />
        </>
      );
    } else if (native.app || lage.ics) {
      // Einladung per Mail läuft (App-Kalender) bzw. Kalender-Link hinterlegt
      inhalt = (
        <>
          {native.app ? (
            <Erfolg>Termine kommen als Einladung an {calendar.einladungAn ?? "Ihre E-Mail-Adresse"}</Erfolg>
          ) : (
            <Erfolg>Kalender-Link hinterlegt</Erfolg>
          )}
          {o.terminAdresse ? (
            <div className="mt-4">
              <TerminAdresseHilfe adresse={o.terminAdresse} />
            </div>
          ) : null}
          <Weiter href={weiterHref} label={weiterLabel} />
        </>
      );
    } else {
      // iPhone, anderer Kalender oder keiner: App-Kalender mit Einladung per Mail
      satz = "Gebuchte Termine schicken wir Ihnen als Kalendereinladung. So landen sie in jedem Kalender.";
      inhalt = (
        <>
          <ul className="mb-5 space-y-3 rounded-[var(--radius-md)] bg-white p-4 text-[15px] shadow-[var(--shadow-sm)]">
            <li className="flex items-start gap-3">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--brand)]" aria-hidden />
              <span className="min-w-0">
                Einladungen gehen an <b className="break-all">{calendar.einladungAn ?? "Ihre E-Mail-Adresse"}</b>.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Forward className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--brand)]" aria-hidden />
              <span className="min-w-0">Eigene Termine leiten Sie an Ihre persönliche Termin-Adresse weiter. Die bekommen Sie gleich.</span>
            </li>
          </ul>
          <OhneKalenderStarten action={ohneOnlineKalenderAction} readOnly={readOnly} />
          {weg === "anderer" ? (
            <Aufklapper titel="Lieber einen Kalender-Link (ICS) hinterlegen" data="ics">
              <IcsForm action={saveIcsAction} readOnly={readOnly} />
            </Aufklapper>
          ) : null}
          <div className="mt-2">{andererWeg}</div>
          {spaeter}
        </>
      );
    }
    return { ...basis, satz, inhalt };
  }

  if (teil === "zeiten") {
    const dauer = calendar.leadTimes.durationMin ?? 30;
    return {
      ...basis,
      satz: "Unser Assistent schlägt nur diese Zeiten vor, und nur, wenn Sie dann frei sind.",
      inhalt: (
        <>
          <div className="space-y-2 rounded-[var(--radius-md)] bg-white p-4 text-[15px] shadow-[var(--shadow-sm)]" data-zeiten-kurz>
            <p className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--brand)]" aria-hidden />
              <span className="min-w-0 font-semibold">{calendar.beratungszeiten ?? "Noch keine Zeiten"}</span>
            </p>
            <p className="pl-8 text-sm text-[color:var(--muted)]">Termine je {dauer} Minuten</p>
          </div>
          <div className="mt-5">
            <ZeitenStimmen weiter={n.weiter} readOnly={readOnly} />
          </div>
          <Aufklapper titel="Zeiten ändern" data="zeiten">
            <LeadTimesForm initial={calendar.leadTimes} action={saveLeadTimesAction} readOnly={readOnly} source={calendar.source} zweitrangig />
          </Aufklapper>
          {spaeter}
        </>
      ),
    };
  }

  if (teil === "video") {
    return {
      ...basis,
      satz: "Diesen Link bekommen Ihre Kunden für jeden Videotermin, z. B. Webex, Teams oder Zoom.",
      inhalt: (
        <>
          <div className="rounded-[var(--radius-md)] bg-white p-4 shadow-[var(--shadow-sm)]">
            <VideoRaumForm action={saveVideoRaumAction} readOnly={readOnly} initial={calendar.videoRoomUrl} weg={o.videoWeg} teamsLinkFehlt={calendar.teamsLinkFehlt} hauptaktion={!lage.videoDa} />
          </div>
          {lage.videoDa ? <Weiter href={weiterHref} label={weiterLabel} /> : spaeter}
        </>
      ),
    };
  }

  // Test-Einladung (App-Kalender): erst nach „Ist angekommen“ erledigt
  return {
    ...basis,
    satz: "Firmenpostfächer filtern Einladungen manchmal. Einmal testen, dann sind Sie sicher.",
    inhalt: (
      <>
        <TestEinladung absender={o.einladungAbsender} angekommen={lage.testOk} readOnly={readOnly} kompakt />
        {lage.testOk ? <Weiter href={weiterHref} label={weiterLabel} /> : spaeter}
      </>
    ),
  };
}

// ─── E-Mail-Postfach ───────────────────────────────────────────────────────────────────────────────────────────────

export function postfachBildschirmInhalt(o: {
  teilParam: string | undefined;
  rueckgabe: string | undefined;
  programm: PostfachProgramm | null;
  verbunden: boolean;
  ohnePostfach: boolean;
  readOnly: boolean;
  googleMoeglich: boolean;
  microsoftMoeglich: boolean;
}): GefuehrterBildschirm {
  const { readOnly } = o;
  const erledigt = o.verbunden || o.ohnePostfach;
  const b = postfachBildschirm({
    teil: asPostfachTeil(o.teilParam),
    programm: o.programm,
    erledigt,
    rueckgabe: o.rueckgabe,
    googleMoeglich: o.googleMoeglich,
    microsoftMoeglich: o.microsoftMoeglich,
  });
  const fertig = schrittHref(null);
  const spaeter = <StepExits laterHref={fertig} readOnly={readOnly} skips={[]} />;
  const zurWahl = schrittHref("mailbox", "wahl");

  if (b === "wahl") {
    return {
      titel: "Welches E-Mail-Programm nutzen Sie?",
      satz: "Dann schreiben Sie Leads direkt aus der App an, über Ihr eigenes Postfach.",
      unter: null,
      zurueck: null,
      gemeinsamHinweis: true,
      inhalt: (
        <>
          <AuswahlFrage art="postfach" label="Ihr E-Mail-Programm" optionen={POSTFACH_OPTIONEN} aktuell={o.programm} readOnly={readOnly} />
          {erledigt ? <Weiter href={fertig} label="Weiter" /> : spaeter}
        </>
      ),
    };
  }

  if (b === "verbinden") {
    const google = o.programm === "google";
    const consentUrl = google ? null : microsoftAdminConsentUrl();
    return {
      titel: google ? "Mit Google verbinden" : "Mit Outlook verbinden",
      satz: "Wir senden nur E-Mails, die Sie selbst auslösen, und lesen Ihr Postfach nicht.",
      unter: null,
      zurueck: zurWahl,
      gemeinsamHinweis: false,
      inhalt: (
        <>
          <a
            href={`/api/mail/connect?anbieter=${google ? "google" : "microsoft"}&von=einrichtung`}
            aria-disabled={readOnly || undefined}
            tabIndex={readOnly ? -1 : undefined}
            className={`${HAUPT} ${readOnly ? "pointer-events-none opacity-60" : ""}`}
            data-postfach-verbinden={google ? "google" : "microsoft"}
          >
            {google ? "Google-Postfach verbinden" : "Outlook-Postfach verbinden"}
          </a>
          {consentUrl ? (
            <Aufklapper titel="Firmenkonto braucht eine Freigabe Ihrer IT?" data="it-freigabe">
              <MicrosoftAdminConsent url={consentUrl} was="das Postfach" />
            </Aufklapper>
          ) : null}
          {spaeter}
        </>
      ),
    };
  }

  if (b === "ohne") {
    return {
      titel: "Dann arbeiten Sie ohne Postfach",
      satz: "E-Mails an Leads kopieren Sie im Kontakt oder öffnen sie in Ihrem Mailprogramm.",
      unter: null,
      zurueck: zurWahl,
      gemeinsamHinweis: false,
      inhalt: (
        <>
          <OhnePostfachWeiter readOnly={readOnly} />
          <Aufklapper titel="Doch verbinden (IONOS, Strato …)" data="smtp">
            <SmtpForm readOnly={readOnly} />
          </Aufklapper>
        </>
      ),
    };
  }

  // Ergebnis: nach der Anmeldung bzw. schon erledigt
  const r = postfachRueckmeldung(o.rueckgabe);
  const ok = r ? r.ok : o.verbunden;
  return {
    titel: r?.titel ?? (o.verbunden ? "Postfach verbunden" : "Sie arbeiten ohne Postfach"),
    satz: r?.text ?? (o.verbunden ? "E-Mails an Leads gehen über Ihr eigenes Postfach." : "Verbinden können Sie es jederzeit unter Einstellungen."),
    unter: null,
    zurueck: null,
    gemeinsamHinweis: false,
    inhalt: (
      <>
        <Weiter href={fertig} label="Weiter" />
        <div className="mt-2 text-center">
          <Link href={zurWahl} className={NEBEN} data-postfach-erneut>
            {ok ? "Anderes Postfach wählen" : "Erneut versuchen"}
          </Link>
        </div>
      </>
    ),
  };
}
