"use client";

import { eingangKurz } from "@/lib/kontakt-liste";
import { berlinTodayIso } from "@/lib/offer-pricing";
import { oeffneLeadMail } from "@/components/lead-mail";
import { KUENDIGUNG_TODO, POLICE_TODO, versichererAusKuendigung } from "@/lib/vertraege-shared";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  Ban,
  BellRing,
  CalendarPlus,
  Check,
  ChevronDown,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Phone,
  PhoneCall,
  PhoneMissed,
  PhoneOff,
  Pencil,
  ShieldX,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { deleteOwnTestLeadAction } from "@/app/buyer/testlead-actions";
import { TestLeadBadge } from "@/components/test-lead-badge";
import { UebertragungKnoepfe } from "@/components/uebertragung-knoepfe";
import { eraseLeadAction, setLeadStatusAction, updateLeadDetailsAction } from "@/app/buyer/actions";
import { startLeadChatAction } from "@/app/buyer/lead-manual-actions";
import { ManualTerminForm, SlotPicker } from "@/components/lead-booking";
import { callbackOutcomeResult, clearFollowUpResult, followUpNotReachedResult, setFollowUpResult } from "@/app/buyer/inbox-actions";
import { falscheNummerResult } from "@/app/buyer/next-step-actions";
import { Button, Card } from "@/components/ui";
import { ActionSheet, Sheet, type SheetAction } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { StornoDialog, type StornogrundOption } from "@/components/storno-dialog";
import { PHASE_DOT, findPhaseIn, statusToneClass, type LeadStatus, type PipelinePhase } from "@/lib/products";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CallOutcomeSheet, useCallReturn, useLeadResult } from "@/components/call-outcome";
import { abschlussEinTipp } from "@/components/abschluss-nachher";
import { emitLeadAction, LostSheet, useStepDone } from "@/components/next-step";
import { gebeugt } from "@/lib/ansprache";

// Kopf des Lead-Details: Status antippen → Phase wählen; darunter eine Reihe
// mit den Aktionen. Alles Seltene steckt unter „Mehr".

type Props = {
  /** Eigenes Postfach verbunden: E-Mail aus der App. */
  mailReady?: boolean;
  /** E-Mail-Funktionen beim Kunden aus („Meine Gesellschaft erlaubt das nicht“): E-Mail-Knopf und Hinweis ausblenden */
  mailOff?: boolean;
  leadId: string;
  name: string | null;
  createdAt: string;
  phone: string | null;
  email: string | null;
  status: string | null;
  statusLabel: string;
  phases: readonly PipelinePhase[];
  conversationId: string | null;
  bookingSlug: string | null;
  followUpAt: string | null;
  followUpNote: string | null;
  /** Wiedervorlage des Assistenten (Lead bat um später): Zeitpunkt und Anlass. */
  botRecall?: { at: string; note: string | null } | null;
  stornoOptions: StornogrundOption[];
  storniert: boolean;
  canErase?: boolean;
  /** Tage im aktuellen Status (auf dem Server berechnet). */
  daysInPhase?: number | null;
  /** Neue Oberfläche: nach „Anrufen“ und Rückkehr automatisch „Wie lief's?“ fragen. */
  askAfterCall?: boolean;
  /** Produkt (Lead.source): Beitrag beim Abschluss (Monats-/Jahresbeitrag) bzw. kein Feld bei festem Satz. */
  source?: string | null;
  /** WhatsApp im Konto verbunden (für „WhatsApp-Gespräch starten“). */
  whatsappConnected?: boolean;
  /** Ein Termin steht an: Die Terminkarte darunter übernimmt, „Termin“ wandert unter „Mehr“. */
  hasUpcomingAppointment?: boolean;
  /** Testlead (lib/testlead.ts): Abzeichen „Test“ und „Testlead löschen“ unter „Mehr“. */
  isTest?: boolean;
  /** Neben dem Namen, z. B. Etikett „Einwilligung“ (components/einwilligung-kontakt.tsx) */
  nameZusatz?: React.ReactNode;
  /** Terminkarte darunter hat den Hauptknopf: „Anrufen“ ruhig statt blau (eine Hauptaktion je Seite) */
  anrufenNeutral?: boolean;
  /** Vorlagen mit Stufe „aus“ (Einstellungen → Assistent): kein Mail-Vorschlag in der Aufgabe */
  mailAus?: string[];
  /** Wiedervorlage „Übertragung bei … bestätigt?“ mit laufender Übertragung: Ein-Klick „Bestätigt“ / „Abgelehnt“ */
  uebertragung?: { versicherer: string; beitragFragen: boolean } | null;
};

/**
 * Mail-Vorschlag in der Aufgabe (Paket M6): „Police da?“ → Willkommens-Mail (Police-PDF aus den Dokumenten hängt der
 * Dialog an), „Alten Vertrag kündigen“ → Kündigung mit vorausgefülltem Versicherer und Musterkündigung als PDF.
 */
function aufgabeMail(note: string | null, mailAus: string[] = []): { label: string; vorlage: string; felder?: { versicherer?: string } } | null {
  if (!note) return null;
  if (note.startsWith(POLICE_TODO) && !mailAus.includes("willkommen")) return { label: "Willkommens-Mail", vorlage: "willkommen" };
  if (note.startsWith(KUENDIGUNG_TODO) && !mailAus.includes("kuendigung")) {
    return { label: "Kündigung vorbereiten", vorlage: "kuendigung", felder: { versicherer: versichererAusKuendigung(note) ?? undefined } };
  }
  return null;
}

/** Öffnet „Angaben bearbeiten“ im Kontakt (components/lead-stammdaten-edit.tsx). */
export const STAMMDATEN_OPEN_EVENT = "pg:stammdaten-open";
const openStammdaten = () => window.dispatchEvent(new Event(STAMMDATEN_OPEN_EVENT));

const QUICK = [
  { label: "Morgen", days: 1 },
  { label: "In 3 Tagen", days: 3 },
  { label: "In 1 Woche", days: 5 },
  { label: "In 2 Wochen", days: 10 },
];

export function LeadHeaderActions(p: Props) {
  const router = useRouter();
  const toast = useToast();
  const [, start] = useTransition();
  const [open, setOpen] = useState<"phase" | "more" | "followup" | "storno" | "erase" | "lost" | "termin" | "chat" | null>(null);
  const { done: stepDone } = useStepDone();
  const [erasing, setErasing] = useState(false);
  const [note, setNote] = useState(p.followUpNote ?? "");
  const [date, setDate] = useState("");
  const phase = findPhaseIn(p.phases, p.status);
  const [afterCall, setAfterCall] = useState(false);
  const markCall = useCallReturn(() => setAfterCall(true));

  // Abschluss mit einem Tipp (P4): sofort speichern, Beitrag und Glückwunsch danach im Blatt (abschluss-nachher)
  function askWin() {
    abschlussEinTipp(p.leadId, p.name ?? "Kontakt", (v, sp) => setStatus("Abschluss" as LeadStatus, "Abschluss", v, undefined, sp));
  }

  function setStatus(status: LeadStatus, label: string, closeValue?: number | null, disqualifyReason?: string, sparte?: string | null) {
    // Verloren (Kein Interesse, Disqualifiziert): Grund wählen, Warnung unter 6 Anrufversuchen (Ole, 14.11.2026)
    if ((status === "Disqualifiziert" || status === "Kein Interesse") && !disqualifyReason) {
      setTimeout(() => setOpen("lost"), 0);
      return;
    }
    start(async () => {
      const res = await setLeadStatusAction(p.leadId, status, {
        ...(closeValue !== undefined ? { closeValue } : {}),
        ...(disqualifyReason ? { disqualifyReason } : {}),
        ...(sparte ? { sparte } : {}),
      });
      if (!res.ok) return toast.show({ message: res.error, tone: "error" });
      toast.show({ message: `Status: ${label}`, feiern: res.gewonnen ? p.leadId : null });
      router.refresh();
      emitLeadAction(p.leadId);
    });
  }

  // Toast mit „Rückgängig“; nach „nicht erreicht“ Nachricht anbieten, sonst nach dem nächsten Schritt fragen
  const leadResult = useLeadResult(p.leadId, p.name ?? "Lead");
  const followUp = (fn: () => ReturnType<typeof setFollowUpResult>, message: string) => leadResult(message, fn);

  // Verloren mit Grund, auch über das Status-Menü (Ole, 16.11.2026)
  const LOST_KEYS_ALL = new Set(["kein-interesse", "disqualifiziert", "verloren"]);
  const phaseActions: SheetAction[] = p.phases.map((ph) => ({
    label: ph.label,
    tone: ph.key === phase?.key ? "primary" : undefined,
    onSelect: () => {
      if (ph.key === phase?.key) return;
      if (ph.key === "abschluss") askWin();
      else if (LOST_KEYS_ALL.has(ph.key)) setTimeout(() => setOpen("lost"), 0);
      else setStatus(ph.defaultStatus, ph.label);
    },
  }));

  // Nur Aktionen, die nicht schon als eigene Kachel sichtbar sind (Ole, 14.11.2026: „Wiedervorlage setzen ist doppelt“).
  // Die Kacheln E-Mail und Wiedervorlage stehen auf jeder Breite (Handy: Raster mit 3 Spalten).
  const moreActions: SheetAction[] = [
    ...(p.hasUpcomingAppointment ? [{ label: "Weiteren Termin eintragen", icon: CalendarPlus, onSelect: () => setTimeout(() => setOpen("termin"), 0) }] : []),
    ...(!p.mailReady && !p.mailOff && p.email ? [{ label: "E-Mails aus Ihrem Postfach: verbinden", icon: Mail, href: "/buyer/postfach" }] : []),
    ...(!p.storniert && p.stornoOptions.length > 0
      ? [{ label: "Stornieren", icon: Ban, tone: "danger" as const, onSelect: () => setTimeout(() => setOpen("storno"), 0) }]
      : []),
    ...(p.canErase && !p.isTest
      ? [{ label: "Daten löschen (Datenschutz)", icon: ShieldX, tone: "danger" as const, onSelect: () => setTimeout(() => setOpen("erase"), 0) }]
      : []),
    ...(p.isTest ? [{ label: "Testlead löschen", icon: Trash2, tone: "danger" as const, onSelect: () => setTimeout(deleteTest, 0) }] : []),
  ];

  function deleteTest() {
    if (!window.confirm("Testlead mit Chat und Termin löschen?")) return;
    start(async () => {
      const res = await deleteOwnTestLeadAction(p.leadId);
      if (!res.ok) return toast.show({ message: res.error ?? "Löschen hat nicht geklappt.", tone: "error" });
      toast.show({ message: "Testlead gelöscht" });
      router.push("/buyer/kontakte");
      router.refresh();
    });
  }

  function erase() {
    setErasing(true);
    start(async () => {
      const res = await eraseLeadAction(p.leadId);
      setErasing(false);
      setOpen(null);
      if (!res.ok) return toast.show({ message: res.error, tone: "error" });
      toast.show({ message: "Daten gelöscht" });
      router.refresh();
    });
  }

  const LOST_KEYS = new Set(["kein-interesse", "disqualifiziert"]);
  const stepPhases = p.phases.filter((ph) => !LOST_KEYS.has(ph.key) && ph.key !== "abschluss");
  const currentIdx = stepPhases.findIndex((ph) => ph.key === phase?.key);
  const days = p.daysInPhase ?? null;
  const won = phase?.key === "abschluss";
  const lost = !!phase && LOST_KEYS.has(phase.key);
  const showBar = !p.storniert && !won && !lost && stepPhases.length > 1;

  // Anrufen, Chat, Wiedervorlage, Mehr immer; E-Mail und Termin je nach Lage (siehe Kacheln unten)
  const tileCount = 5 + (p.hasUpcomingAppointment ? 0 : 1);

  const dueOverdue = !!p.followUpAt && berlinTodayIso(new Date(p.followUpAt)) < berlinTodayIso();
  const aufgabeVorschlag = aufgabeMail(p.followUpNote, p.mailAus);
  const dueLabel = p.followUpAt
    ? new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "numeric" }).format(new Date(p.followUpAt))
    : null;

  return (
    <>
      {/* @container: Im schmalen Fenster rechts auf „Heute“ (rund 530 px) wie am Handy der Status-Chip statt der
          Phasenleiste, deren Beschriftungen dort zu „Neuer L…“ gekürzt wurden (16.11.2026). */}
      <header className="@container mb-5">
        <div className="flex items-start justify-between gap-3">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            {p.name ?? "Lead"}
            {p.isTest ? <TestLeadBadge /> : null}
            {p.nameZusatz}
          </h1>
          {!p.storniert ? (
            <div className="hidden shrink-0 gap-2 sm:flex">
              <button
                type="button"
                onClick={() => {
                  if (won) return;
                  askWin();
                }}
                // Ruhig statt Signalfarbe (UX, Ole 15.11.2026): selten gebraucht, ausgefüllt nur im erreichten Zustand
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 text-sm font-medium transition",
                  won ? "border-emerald-600 bg-emerald-600 text-white" : "border-[color:var(--border)] bg-white text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50",
                )}
              >
                <Trophy className="h-4 w-4" /> Abschluss
              </button>
              <button
                type="button"
                onClick={() => setOpen("lost")}
                className={cn(
                  "inline-flex h-8 items-center rounded-[var(--radius-sm)] border px-3 text-sm font-medium transition",
                  lost ? "border-rose-600 bg-rose-600 text-white" : "border-[color:var(--border)] bg-white text-rose-700 hover:border-rose-300 hover:bg-rose-50",
                )}
              >
                Verloren
              </button>
            </div>
          ) : null}
        </div>
        {showBar ? (
          <ol className="mt-3 hidden overflow-hidden rounded-[var(--radius-sm)] @2xl:flex" aria-label="Phasen">
            {stepPhases.map((ph, i) => {
              const done = currentIdx >= 0 && i < currentIdx;
              const current = i === currentIdx;
              return (
                <li key={ph.key} className={cn("min-w-0", current ? "flex-[1.6]" : "flex-1")}>
                  <button
                    type="button"
                    onClick={() => !current && setStatus(ph.defaultStatus, ph.label)}
                    title={current ? undefined : `Auf „${ph.label}“ setzen`}
                    className={cn(
                      "relative flex h-8 w-full items-center justify-center truncate px-4 text-xs font-medium transition [clip-path:polygon(0_0,calc(100%-10px)_0,100%_50%,calc(100%-10px)_100%,0_100%,10px_50%)]",
                      i === 0 && "[clip-path:polygon(0_0,calc(100%-10px)_0,100%_50%,calc(100%-10px)_100%,0_100%)]",
                      current
                        ? "bg-emerald-600 text-white"
                        : done
                          ? "bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                          : "bg-[color:var(--surface-sunken,#f1f5f9)] text-[color:var(--muted)] hover:bg-slate-200",
                    )}
                  >
                    <span className="truncate">
                      {current && days ? `${days} ${days === 1 ? "Tag" : "Tage"} · ` : ""}
                      {ph.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[color:var(--muted)]">
          {p.storniert ? (
            <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-800">Storniert</span>
          ) : (
            <button
              type="button"
              onClick={() => setOpen("phase")}
              className={cn(
                // unsichtbar vergrößerte Tippfläche (40 px), Chip bleibt klein (UX Runde 4)
                "relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition hover:opacity-80 after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-['']",
                statusToneClass(p.status),
                showBar && "@2xl:hidden",
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", PHASE_DOT[phase?.key ?? "neu"] ?? "bg-zinc-400")} />
              {p.statusLabel}
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          )}
          {/* Relativ wie in der Liste (UX-Runde 19.11.2026): „vor 4 Min.“ zeigt, wie dringend der Anruf ist */}
          <span suppressHydrationWarning title={new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(p.createdAt))}>
            eingegangen {eingangKurz(new Date(p.createdAt))}
          </span>
        </div>

        {/* Schmal (Handy, Fenster rechts auf Heute): Kacheln mit Symbol über dem Text; 4 in einer Reihe, sonst 3 je Reihe,
            ab 448 px Breite alle in einer Reihe. Breit (ab 672 px, Container-Abfrage): Knöpfe in einer Zeile. */}
        <div
          className={cn(
            "mt-4 grid gap-1.5 @2xl:flex @2xl:flex-wrap @2xl:gap-2",
            tileCount === 4 ? "grid-cols-4" : tileCount === 5 ? "grid-cols-3 @md:grid-cols-5" : "grid-cols-3 @md:grid-cols-6",
          )}
        >
          {/* Grundsatz (Ole, 14.11.2026): Kein Knopf ist grau ohne Erklärung. Fehlt etwas, sagt das Antippen, was und wie es weitergeht. */}
          <ActionTile
            icon={Phone}
            label="Anrufen"
            href={p.phone ? `tel:+${p.phone}` : undefined}
            onClick={p.phone && p.askAfterCall ? () => markCall(p.leadId, p.leadId) : undefined}
            primary={!p.anrufenNeutral}
            title={p.phone ? formatPhone(p.phone) : undefined}
            explain={{ title: "Keine Telefonnummer hinterlegt", text: "Tragen Sie die Nummer bei den Angaben ein, dann können Sie direkt anrufen.", actions: [{ label: "Angaben ändern", onClick: openStammdaten }] }}
          />
          <ActionTile
            icon={MessageCircle}
            label="Chat"
            href={p.conversationId ? `/buyer/chats?c=${p.conversationId}` : undefined}
            onClick={p.conversationId ? undefined : () => setOpen("chat")}
          />
          {/* E-Mail direkt sichtbar (Ole, 14.11.2026: war unter „Mehr“ versteckt). Öffnet immer den Dialog (17.11.2026):
              über die App, im eigenen Mailprogramm oder Text kopieren; bei „E-Mail-Funktionen aus“ nur die beiden letzten. */}
          <ActionTile
            icon={Mail}
            label="E-Mail"
            onClick={p.email ? () => oeffneLeadMail(undefined, undefined, p.leadId) : undefined}
            explain={{ title: "Keine E-Mail-Adresse hinterlegt", text: "Tragen Sie die Adresse bei den Angaben ein, dann können Sie direkt schreiben.", actions: [{ label: "Angaben ändern", onClick: openStammdaten }] }}
          />
          {/* Steht schon ein Termin an, zeigt die Terminkarte ihn (Verschieben, Vorbereiten); kein zweiter Knopf (16.11.2026) */}
          {p.hasUpcomingAppointment ? null : <ActionTile icon={CalendarPlus} label="Termin" onClick={() => setOpen("termin")} />}
          {/* Wiedervorlage direkt neben Anrufen/Chat/Termin (Ole, 13.11.2026: war zu versteckt). Steht schon eine an,
              Ole, 16.11.2026: Kachel bleibt auch, wenn schon eine ansteht („fand es besser, den großen Knopf hier zu haben“). */}
          <ActionTile
            icon={BellRing}
            label="Wiedervorlage"
            onClick={!p.storniert ? () => setOpen("followup") : undefined}
            explain={{ title: "Lead ist storniert", text: "Für stornierte Leads gibt es keine Wiedervorlage mehr. Ist die Stornierung abgelehnt worden, ändern Sie zuerst den Status." }}
          />
          <ActionTile icon={MoreHorizontal} label="Mehr" onClick={() => setOpen("more")} />
        </div>
        {/* Anruf-Ergebnis mit einem Tipp (Ole, 27.11.2026: Lohmanns Team ruft vom Bürotelefon an und schrieb das Ergebnis
            als Notiz). Sekundär, damit „Anrufen“ die Hauptaktion bleibt; „Erreicht“ öffnet die Auswahl Termin, Angebot … */}
        {p.phone && p.askAfterCall && !won && !lost && !p.storniert ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5" data-anruf-ergebnis>
            <span className="w-full text-xs text-[color:var(--muted)] sm:w-auto sm:pr-1">Angerufen?</span>
            {/* Handy 390 px (Wochentest 02.12.2026): „Falsche Nummer“ passte mit Symbol nicht in ein Drittel, das Symbol
                rutschte in die nächste Zeile. Am Handy nur Text, ab sm mit Symbol (wie admin/heute-list.tsx). */}
            <div className="grid flex-1 grid-cols-3 gap-1.5 sm:flex sm:flex-none [&_button]:min-w-0 [&_button]:whitespace-nowrap [&_svg]:hidden sm:[&_svg]:block">
              <Button variant="secondary" icon={PhoneCall} onClick={() => setAfterCall(true)} className="h-10 px-2 text-sm sm:h-8 sm:px-3">
                Erreicht
              </Button>
              <Button
                variant="secondary"
                icon={PhoneMissed}
                onClick={() => followUp(() => (p.followUpAt ? followUpNotReachedResult(p.leadId) : callbackOutcomeResult(p.leadId, "not_reached")), `${p.name ?? "Lead"}: nicht erreicht`)}
                className="h-10 px-2 text-sm sm:h-8 sm:px-3"
              >
                Nicht erreicht
              </Button>
              <Button
                variant="secondary"
                icon={PhoneOff}
                onClick={() => followUp(() => falscheNummerResult(p.leadId), `${p.name ?? "Lead"}: falsche Nummer eingetragen`)}
                className="h-10 px-2 text-sm sm:h-8 sm:px-3"
              >
                Falsche Nummer
              </Button>
            </div>
          </div>
        ) : null}
        {/* Handy (Ole, 16.11.2026: „Wo kann ich auf gewonnen/verloren setzen?“): oben rechts ist dafür kein Platz.
            UX-Runde 19.11.2026: unter den Aktionen, damit „Anrufen“ als Erstes kommt; ruhiger und flacher */}
        {!p.storniert ? (
          <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:hidden" data-gewonnen-verloren>
            <button
              type="button"
              onClick={() => !won && askWin()}
              className={cn(
                "inline-flex h-10 items-center justify-center gap-1.5 rounded-[var(--radius-md)] border text-sm font-medium",
                won ? "border-emerald-600 bg-emerald-600 text-white" : "border-[color:var(--border)] bg-white text-emerald-700",
              )}
            >
              <Trophy className="h-4 w-4" /> Abschluss
            </button>
            <button
              type="button"
              onClick={() => setOpen("lost")}
              className={cn(
                "inline-flex h-10 items-center justify-center rounded-[var(--radius-md)] border text-sm font-medium",
                lost ? "border-rose-600 bg-rose-600 text-white" : "border-[color:var(--border)] bg-white text-rose-700",
              )}
            >
              Verloren
            </button>
          </div>
        ) : null}

        {p.botRecall ? (
          <div className="mt-4 flex items-center gap-3 rounded-[var(--radius-md)] border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-900" data-bot-recall-bar>
            <BellRing className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">
              <b>
                Wiedervorlage vom Assistenten{" "}
                {new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(p.botRecall.at))} Uhr
              </b>
              {" · meldet sich per WhatsApp"}
              {p.botRecall.note ? ` · ${p.botRecall.note}` : ""}
            </span>
          </div>
        ) : null}

        {dueLabel ? (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-md)] border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm text-violet-900" data-followup-bar>
            <BellRing className="h-4 w-4 shrink-0" />
            {/* line-clamp am inneren Text: sonst schaut die 3. Zeile im Innenabstand hervor */}
            <button type="button" onClick={() => setOpen("followup")} className="-my-2 min-w-0 flex-1 py-2 text-left">
              <span className="line-clamp-2">
                <b>Wiedervorlage {dueLabel}</b>
                {dueOverdue ? <b className="text-rose-700"> · überfällig</b> : null}
                {p.followUpNote ? ` · ${p.followUpNote}` : ""}
              </span>
            </button>
            {/* Handy: nur Symbole (40 px), damit das Datum nicht abgeschnitten wird */}
            <Button variant="ghost" icon={Pencil} onClick={() => setOpen("followup")} aria-label="Wiedervorlage ändern" className="h-10 min-w-10 shrink-0 px-2.5 sm:h-8 sm:min-w-0 sm:px-3" data-followup-edit>
              <span className="hidden sm:inline">Ändern</span>
            </Button>
            <Button variant="ghost" icon={Check} onClick={() => followUp(() => clearFollowUpResult(p.leadId), "Wiedervorlage erledigt")} aria-label="Wiedervorlage erledigt" className="h-10 min-w-10 shrink-0 px-2.5 sm:h-8 sm:min-w-0 sm:px-3">
              <span className="hidden sm:inline">Erledigt</span>
            </Button>
            {p.uebertragung ? (
              <div className="w-full pl-7">
                <UebertragungKnoepfe leadId={p.leadId} ziel={{ versicherer: p.uebertragung.versicherer }} beitragFragen={p.uebertragung.beitragFragen} />
              </div>
            ) : null}
            {aufgabeVorschlag ? (
              <div className="w-full pl-7">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Mail}
                  onClick={() => oeffneLeadMail(aufgabeVorschlag.vorlage, aufgabeVorschlag.felder, p.leadId)}
                  data-aufgabe-mail={aufgabeVorschlag.vorlage}
                >
                  {aufgabeVorschlag.label}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      {p.askAfterCall ? (
        <CallOutcomeSheet
          target={afterCall ? { leadId: p.leadId, name: p.name ?? "Lead", source: p.source, kind: p.followUpAt ? "followup" : "lead" } : null}
          bookingSlug={p.bookingSlug}
          onClose={() => setAfterCall(false)}
          onPick={(message, action) => followUp(action, message)}
        />
      ) : null}
      <ActionSheet open={open === "phase"} onClose={() => setOpen(null)} title="Phase ändern" actions={phaseActions} />
      <ActionSheet open={open === "more"} onClose={() => setOpen(null)} title={p.name ?? "Lead"} actions={moreActions} />
      {open === "lost" ? (
        <LostSheet
          leadId={p.leadId}
          name={p.name ?? "Lead"}
          onClose={() => setOpen(null)}
          onDone={(res, message) => {
            stepDone(res, message);
            emitLeadAction(p.leadId);
          }}
        />
      ) : null}


      {open === "termin" ? (
        <TerminSheet leadId={p.leadId} bookingSlug={p.bookingSlug} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); router.refresh(); emitLeadAction(p.leadId); }} />
      ) : null}
      {open === "chat" ? (
        <ChatStartSheet
          leadId={p.leadId}
          name={p.name}
          phone={p.phone}
          whatsappConnected={!!p.whatsappConnected}
          onClose={() => setOpen(null)}
          onStarted={(conversationId) => {
            setOpen(null);
            router.push(`/buyer/chats?c=${conversationId}`);
          }}
        />
      ) : null}

      <Sheet open={open === "followup"} onClose={() => setOpen(null)} title="Wiedervorlage" message="Erscheint am Tag auf „Heute“.">
        <div className="space-y-3 p-5">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Worum geht's? (optional)"
            className="h-11 w-full rounded-[var(--radius-sm)] border border-[color:var(--border)] px-3 text-base outline-none focus:border-[color:var(--brand)]"
          />
          <div className="grid grid-cols-2 gap-2">
            {QUICK.map((q) => (
              <Button
                key={q.label}
                size="md"
                onClick={() => {
                  setOpen(null);
                  followUp(() => setFollowUpResult(p.leadId, { days: q.days }, note), `Wiedervorlage: ${q.label}`);
                }}
              >
                {q.label}
              </Button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-[color:var(--border)] px-3 text-sm"
              aria-label="Datum wählen"
            />
            <Button
              variant="primary"
              size="md"
              disabled={!date}
              onClick={() => {
                setOpen(null);
                followUp(() => setFollowUpResult(p.leadId, { date }, note), "Wiedervorlage gesetzt");
              }}
            >
              Setzen
            </Button>
          </div>
          {p.followUpAt ? (
            <Button
              variant="ghost"
              icon={X}
              className="w-full"
              onClick={() => {
                setOpen(null);
                followUp(() => clearFollowUpResult(p.leadId), "Wiedervorlage entfernt");
              }}
            >
              Wiedervorlage entfernen
            </Button>
          ) : null}
        </div>
      </Sheet>

      <Sheet
        open={open === "erase"}
        onClose={() => setOpen(null)}
        title="Daten löschen?"
        message="Für Löschwünsche nach DSGVO. Name, Telefon, E-Mail, Angaben, Notizen, Chats und Termine werden endgültig gelöscht. Für Abrechnung und Zahlen bleibt ein anonymer Eintrag."
      >
        <div className="space-y-2 p-5">
          <p className="text-xs text-[color:var(--muted)]">Termine in Ihrem eigenen Kalender bitte zusätzlich dort löschen.</p>
          <Button variant="danger" size="md" icon={ShieldX} className="w-full" disabled={erasing} onClick={erase}>
            {erasing ? "Wird gelöscht …" : "Endgültig löschen"}
          </Button>
        </div>
      </Sheet>

      {open === "storno" ? (
        <StornoDialog
          leadId={p.leadId}
          leadName={p.name}
          leadCreatedAt={new Date(p.createdAt)}
          stornoOptions={p.stornoOptions}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}

type Explain = { title: string; text: string; actions?: { label: string; href?: string; onClick?: () => void }[] };

function ActionTile({
  icon: Icon,
  label,
  href,
  onClick,
  primary,
  external,
  title,
  explain,
}: {
  icon: typeof Phone;
  label: string;
  href?: string;
  onClick?: () => void;
  primary?: boolean;
  external?: boolean;
  title?: string;
  /** Fehlt etwas (kein href/onClick): Antippen erklärt, was fehlt und was man tun kann. */
  explain?: Explain;
}) {
  const [why, setWhy] = useState(false);
  const disabled = !href && !onClick;
  const cls = cn(
    "flex min-w-0 flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] px-1.5 py-2.5 text-center text-xs font-semibold leading-tight transition @2xl:flex-row @2xl:gap-2 @2xl:px-4 @2xl:text-sm",
    primary
      ? "bg-[color:var(--brand)] text-white hover:bg-[color:var(--brand-dark)]"
      : "border border-[color:var(--border)] bg-white text-[color:var(--foreground)] shadow-[var(--shadow-sm)] hover:border-[color:var(--border-strong)]",
    disabled && (explain ? "opacity-50" : "pointer-events-none opacity-40"),
  );
  const inner = (
    <>
      <Icon className="h-5 w-5 @2xl:h-4 @2xl:w-4" />
      <span>{title && primary ? <><span className="@2xl:hidden">{label}</span><span className="hidden @2xl:inline">{title}</span></> : label}</span>
    </>
  );
  if (href) {
    return (
      <a href={href} className={cls} onClick={onClick} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {inner}
      </a>
    );
  }
  if (disabled && explain) {
    return (
      <>
        <button type="button" onClick={() => setWhy(true)} className={cls} aria-label={`${label}: ${explain.title}`} data-action-explain>
          {inner}
        </button>
        <Sheet open={why} onClose={() => setWhy(false)} title={explain.title}>
          <div className="space-y-3 p-5 text-sm">
            <p className="text-[color:var(--muted)]">{explain.text}</p>
            {explain.actions?.length ? (
              <div className="flex flex-wrap gap-2">
                {explain.actions.map((a) =>
                  a.href ? (
                    <a key={a.label} href={a.href} className="inline-flex items-center rounded-[var(--radius-sm)] bg-[color:var(--brand)] px-4 py-2 font-semibold text-white">
                      {a.label}
                    </a>
                  ) : (
                    <Button
                      key={a.label}
                      variant="primary"
                      size="md"
                      onClick={() => {
                        setWhy(false);
                        a.onClick?.();
                      }}
                    >
                      {a.label}
                    </Button>
                  ),
                )}
              </div>
            ) : null}
          </div>
        </Sheet>
      </>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cls}>
      {inner}
    </button>
  );
}

/** „Termin“: über die Buchungsseite (mit Kalender) oder von Hand eintragen (Ole, 14.11.2026). */
function TerminSheet({ leadId, bookingSlug, onClose, onSaved }: { leadId: string; bookingSlug: string | null; onClose: () => void; onSaved: () => void }) {
  return (
    <Sheet open onClose={onClose} title="Termin">
      <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5 text-sm" data-termin-sheet>
        {bookingSlug ? (
          <div className="space-y-2" data-termin-kalender>
            <p className="font-semibold">Freie Zeit in Ihrem Kalender</p>
            <SlotPicker leadId={leadId} onBooked={onSaved} />
          </div>
        ) : (
          <div className="space-y-2 rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950" data-termin-ohne-kalender>
            {/* UX Runde 4: eine Hauptaktion je Fenster („Termin eintragen“), Kalender verbinden daher als Zweitknopf */}
            <p>Mit verbundenem Kalender wählen Sie hier freie Zeiten, und der Termin landet direkt in Ihrem Kalender.</p>
            <a href="/buyer/kalender" className="inline-flex min-h-10 items-center rounded-[var(--radius-sm)] border border-amber-300 bg-white px-4 py-2 font-semibold text-amber-950 hover:border-amber-400">
              Kalender verbinden
            </a>
          </div>
        )}
        <div className="space-y-3" data-termin-manuell>
          <p className="font-semibold">{bookingSlug ? "Oder von Hand eintragen" : "Termin von Hand eintragen"}</p>
          <ManualTerminForm leadId={leadId} onSaved={onSaved} />
        </div>
      </div>
    </Sheet>
  );
}

/** „Chat“ ohne Verlauf: WhatsApp-Gespräch mit freigegebener Vorlage starten oder erklären, was fehlt. */
function ChatStartSheet({
  leadId,
  name,
  phone,
  whatsappConnected,
  onClose,
  onStarted,
}: {
  leadId: string;
  name: string | null;
  phone: string | null;
  whatsappConnected: boolean;
  onClose: () => void;
  onStarted: (conversationId: string) => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const go = () =>
    start(async () => {
      setError(null);
      const r = await startLeadChatAction(leadId);
      if (r.ok) return onStarted(r.conversationId);
      if (r.reason === "exists" && r.conversationId) return onStarted(r.conversationId);
      setError(r.error);
    });
  return (
    <Sheet open onClose={onClose} title="WhatsApp-Gespräch starten">
      <div className="space-y-3 p-5 text-sm" data-chat-start>
        {!whatsappConnected ? (
          <>
            <p className="text-[color:var(--muted)]">WhatsApp ist in Ihrem Konto noch nicht verbunden. Danach schreibt Ihr Assistent neue Leads automatisch an.</p>
            <a href="/buyer/einrichtung#whatsapp" className="inline-flex rounded-[var(--radius-sm)] bg-[color:var(--brand)] px-4 py-2 font-semibold text-white">
              WhatsApp verbinden
            </a>
          </>
        ) : !phone ? (
          <>
            <p className="text-[color:var(--muted)]">Keine Mobilnummer hinterlegt. Tragen Sie die Nummer bei den Angaben ein.</p>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                onClose();
                openStammdaten();
              }}
            >
              Angaben ändern
            </Button>
          </>
        ) : (
          <>
            <p className="text-[color:var(--muted)]">
              Mit {gebeugt(name) ?? "diesem Lead"} gibt es noch keinen Chat. Wir senden die freigegebene Erstnachricht (passend zur Ansprache) an +{phone}. Antwortet der Lead, geht es im Chat weiter.
            </p>
            {error ? <p className="rounded-[var(--radius-sm)] bg-rose-50 px-3 py-2 text-rose-800">{error}</p> : null}
            <Button variant="primary" size="md" icon={MessageCircle} className="w-full" disabled={pending} onClick={go}>
              {pending ? "Wird gesendet …" : "Erstnachricht senden"}
            </Button>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** Notizen: speichern sich beim Verlassen des Feldes von selbst (Diktieren entfernt, Ole 15.11.2026). */
export function LeadNotes({ leadId, initial }: { leadId: string; initial: string }) {
  const toast = useToast();
  const [value, setValue] = useState(initial);
  const saved = useRef(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  useEffect(() => {
    if (state !== "saved") return;
    const t = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(t);
  }, [state]);
  async function save() {
    if (value === saved.current) return;
    setState("saving");
    const fd = new FormData();
    fd.set("leadId", leadId);
    fd.set("bearbeitungsstatus", "");
    fd.set("notizen", value);
    const res = await updateLeadDetailsAction({}, fd);
    if (res.error) {
      setState("idle");
      toast.show({ message: res.error, tone: "error" });
      return;
    }
    saved.current = value;
    setState("saved");
  }
  return (
    <Card className="mt-6">
      <div className="flex items-center justify-between gap-3 border-b border-[color:var(--border)] px-5 py-3">
        <h2 className="text-[15px] font-semibold tracking-tight">Notizen</h2>
        <span className="text-xs text-[color:var(--muted)]">
          {state === "saving" ? "Speichert …" : state === "saved" ? "Gespeichert" : ""}
        </span>
      </div>
      <textarea
        rows={5}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => void save()}
        placeholder="Was wurde besprochen? Nächster Schritt?"
        className="block w-full resize-y px-5 py-4 text-base outline-none"
      />
    </Card>
  );
}
