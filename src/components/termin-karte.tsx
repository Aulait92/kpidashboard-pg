"use client";

// Terminkarte im Kontakt (Ole, 17.11.2026) direkt unter den Aktionen: ein Hauptknopf je nach Zeit
// (lib/termin-karte.ts), höchstens zwei Zweitknöpfe, der Rest unter „Mehr“. Zum Wechsel der Phase
// (10 Minuten vorher, Ende) lädt die Karte die Seite sanft neu.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, ClipboardCheck, ClipboardList, MoreHorizontal, Phone, Presentation, Send, Video, CalendarSync, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { buttonClass, Card } from "@/components/ui";
import { ActionMenu } from "@/components/ui/menu";
import { NextStepButton } from "@/components/next-step";
import { RescheduleDialog } from "@/components/reschedule-dialog";
import { AngebotSendenSheet } from "@/components/angebot-senden";
import { BeratungsdokuSheet } from "@/components/beratungsdoku-sheet";
import { useToast } from "@/components/ui/toast";
import { terminArtLabel } from "@/lib/termin-art";
import { zusageOrtKurz } from "@/lib/termin-zusage";
import type { TerminAktion, TerminKartenAktionen } from "@/lib/termin-karte";
import { cn } from "@/lib/utils";

export type TerminKartenDaten = {
  id: string;
  /** „Heute, 10:00“ (auf dem Server formatiert) */
  wann: string;
  mode: string;
  meetUrl: string | null;
  zugesagt: boolean;
  /** Wo der Lead zum Termin ist (Zusage auf der Buchungsseite, lib/termin-zusage.ts): zuhause | buero | unterwegs */
  zusageOrt?: string | null;
  komplettcheck: boolean;
  erschienen: boolean;
  /** Termin hat schon begonnen (für „Läuft“ statt „Gleich“) */
  begonnen: boolean;
  /** als vorbereitet markiert */
  vorbereitet?: boolean;
};

const LABEL: Record<TerminAktion, string> = {
  vorbereiten: "Vorbereiten",
  videocall: "Videocall starten",
  anrufen: "Anrufen",
  ergebnis: "Ergebnis eintragen",
  angebot: "Angebot senden",
  praesentation: "Präsentation",
  verschieben: "Verschieben",
  beratungsdoku: "Beratungsdokumentation",
};
/** Beratungsdokumentation (Paket B): als Hauptknopf ausgeschrieben, als Zweitknopf kurz (Handy, halbe Breite) */
const BD_HAUPT = "Beratungsdokumentation erstellen";
const BD_ZWEIT = "Dokumentation";
const ICON: Record<TerminAktion, LucideIcon> = {
  vorbereiten: ClipboardList,
  videocall: Video,
  anrufen: Phone,
  ergebnis: Check,
  angebot: Send,
  praesentation: Presentation,
  verschieben: CalendarSync,
  beratungsdoku: ClipboardCheck,
};

export function TerminKarte({
  t,
  a,
  leadId,
  name,
  source,
  phone,
}: {
  t: TerminKartenDaten;
  a: TerminKartenAktionen;
  leadId: string;
  name: string;
  source: string | null;
  phone: string | null;
  /** Nicht mehr genutzt: „Angebot senden“ öffnet überall das Blatt aus P3 (Ole, 18.11.2026) */
  mailReady?: boolean;
}) {
  const router = useRouter();
  const [verschieben, setVerschieben] = useState(false);
  const [angebotOffen, setAngebotOffen] = useState(false);
  const [dokuOffen, setDokuOffen] = useState(false);
  const toast = useToast();
  const wechsel = a.naechsterWechsel ? new Date(a.naechsterWechsel).getTime() : null;

  // Sanft zur nächsten Phase umschalten (nur wenn bald, Timer höchstens 6 Stunden)
  useEffect(() => {
    if (wechsel == null) return;
    const ms = wechsel - Date.now() + 1000;
    if (ms <= 0 || ms > 6 * 60 * 60 * 1000) return;
    const id = window.setTimeout(() => router.refresh(), ms);
    return () => window.clearTimeout(id);
  }, [wechsel, router]);

  const vorbereitung = `/buyer/termine/${t.id}/vorbereitung?von=kontakt`;
  const href: Partial<Record<TerminAktion, string>> = {
    vorbereiten: vorbereitung,
    praesentation: `/buyer/termine/${t.id}/praesentation`,
    ...(t.meetUrl ? { videocall: t.meetUrl } : {}),
    ...(phone ? { anrufen: `tel:+${phone}` } : {}),
  };
  // Ein Blatt für alle Stellen (P3): über die App senden oder „Habe ich selbst gesendet“
  const angebotMail = () => setAngebotOffen(true);

  // Schon vorbereitet: „Vorbereitung“ (ansehen) statt „Vorbereiten“
  const beschriftung = (x: TerminAktion) => (x === "vorbereiten" && t.vorbereitet ? "Vorbereitung" : LABEL[x]);

  function knopf(x: TerminAktion, haupt: boolean) {
    const variant = haupt ? "primary" : "secondary";
    const size = haupt ? "md" : "sm";
    const cls = cn("w-full min-w-0 overflow-hidden whitespace-nowrap @xl:w-auto [&_svg]:shrink-0", !haupt && "gap-1 px-2 @xl:gap-1.5 @xl:px-3");
    const Icon = ICON[x];
    if (x === "ergebnis") {
      return (
        <NextStepButton
          key={x}
          leadId={leadId}
          name={name}
          source={source}
          appointmentId={t.id}
          resultMissing
          className={buttonClass(variant, size, cn(cls, "rounded-[var(--radius-sm)] border-transparent", !haupt && "border-[color:var(--border)]"))}
        />
      );
    }
    if (x === "verschieben") {
      return (
        <button key={x} type="button" onClick={() => setVerschieben(true)} className={buttonClass(variant, size, cls)} data-termin-aktion={x}>
          <Icon className={haupt ? "h-4 w-4" : "h-3.5 w-3.5"} /> <span className="truncate">{beschriftung(x)}</span>
        </button>
      );
    }
    if (x === "angebot") {
      return (
        <button key={x} type="button" onClick={angebotMail} className={buttonClass(variant, size, cls)} data-termin-aktion={x}>
          <Icon className={haupt ? "h-4 w-4" : "h-3.5 w-3.5"} /> <span className="truncate">{beschriftung(x)}</span>
        </button>
      );
    }
    if (x === "beratungsdoku") {
      return (
        <button key={x} type="button" onClick={() => setDokuOffen(true)} className={buttonClass(variant, size, cls)} aria-label={BD_HAUPT} data-termin-aktion={x}>
          <Icon className={haupt ? "h-4 w-4" : "h-3.5 w-3.5"} /> {haupt ? BD_HAUPT : BD_ZWEIT}
        </button>
      );
    }
    const h = href[x];
    if (!h) return null;
    // Eigene Links statt ButtonLink, damit die Merkmale am Knopf selbst stehen (Erklärvideo klickt [data-termin-vorbereiten])
    const daten = { "data-termin-aktion": x, ...(x === "vorbereiten" ? { "data-termin-vorbereiten": "" } : {}), ...(x === "praesentation" ? { "data-termin-praesentation": "" } : {}) };
    const inhalt = (
      <>
        <Icon className={haupt ? "h-4 w-4" : "h-3.5 w-3.5"} /> <span className="truncate">{beschriftung(x)}</span>
      </>
    );
    return h.startsWith("/") ? (
      <Link key={x} href={h} className={buttonClass(variant, size, cls)} {...daten}>
        {inhalt}
      </Link>
    ) : (
      <a key={x} href={h} className={buttonClass(variant, size, cls)} {...(x === "videocall" ? { target: "_blank", rel: "noreferrer" } : {})} {...daten}>
        {inhalt}
      </a>
    );
  }

  const machbar = (x: TerminAktion) => x === "verschieben" || x === "angebot" || x === "ergebnis" || x === "beratungsdoku" || !!href[x];
  const mehr = a.mehr.filter(machbar);
  const zweit = a.zweit.filter(machbar);
  const status =
    a.phase === "jetzt" ? (t.begonnen ? "Läuft" : "Gleich") : a.phase === "nachher" ? (t.erschienen ? "Erschienen" : "Vorbei") : null;

  return (
    <Card className="mb-5 @container" menus>
      <div className="flex flex-col gap-3 px-5 py-4 @xl:flex-row @xl:items-center" data-termin-karte={a.phase} data-termin-haupt={a.haupt}>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <CalendarClock className="h-5 w-5 shrink-0 text-[color:var(--brand)]" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="whitespace-nowrap font-semibold">{t.wann} Uhr</span>
              {status ? (
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                    a.phase === "jetzt" ? "bg-blue-50 text-blue-700 ring-blue-200" : t.erschienen ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-zinc-100 text-zinc-700 ring-zinc-200",
                  )}
                  data-termin-status
                >
                  {status}
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[color:var(--muted)]">
              <span>{terminArtLabel(t.mode)}</span>
              {/* Zusage des Leads (Kalenderfrage im Chat bzw. „Ja, passt“), Ole 17.11.2026 */}
              {t.zugesagt ? (
                <span className="font-medium text-emerald-700" data-termin-zugesagt>
                  · zugesagt{zusageOrtKurz(t.zusageOrt) ? `, ${zusageOrtKurz(t.zusageOrt)}` : ""}
                </span>
              ) : null}
              {t.komplettcheck ? <span className="font-medium text-[color:var(--brand-dark)]" data-termin-komplettcheck>· Komplettcheck</span> : null}
              {t.vorbereitet ? <span className="font-medium text-emerald-700" data-termin-vorbereitet>· vorbereitet</span> : null}
            </div>
          </div>
        </div>
        {/* Handy: Hauptknopf über die ganze Breite, darunter Zweitknöpfe und „Mehr“ */}
        <div className="flex flex-col gap-2 @xl:flex-row @xl:items-center">
          {knopf(a.haupt, !a.ruhig)}
          {zweit.length || mehr.length ? (
            <div className="grid gap-2 @xl:flex @xl:items-center [&>*]:min-w-0" style={{ gridTemplateColumns: [...zweit.map(() => "minmax(0,1fr)"), ...(mehr.length ? ["auto"] : [])].join(" ") }}>
              {zweit.map((x) => knopf(x, false))}
              {mehr.length ? (
                <ActionMenu
                  label="Mehr"
                  labelClassName="sr-only @xl:not-sr-only"
                  chevronClassName="hidden @xl:block"
                  icon={MoreHorizontal}
                  items={mehr.map((x) => ({
                    label: beschriftung(x),
                    icon: ICON[x],
                    onSelect: () => {
                      if (x === "verschieben") return setVerschieben(true);
                      if (x === "angebot") return angebotMail();
                      if (x === "beratungsdoku") return setDokuOffen(true);
                      const h = href[x];
                      if (!h) return;
                      if (x === "videocall") window.open(h, "_blank", "noreferrer");
                      else window.location.href = h;
                    },
                  }))}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <RescheduleDialog appointmentId={t.id} open={verschieben} onClose={() => setVerschieben(false)} onChanged={() => router.refresh()} />
      <BeratungsdokuSheet
        ziel={dokuOffen ? { appointmentId: t.id, name } : null}
        onClose={() => setDokuOffen(false)}
        onError={(message) => toast.show({ message, tone: "error" })}
        onDone={(message) => {
          toast.show({ message });
          router.refresh();
        }}
      />
      <AngebotSendenSheet
        ziel={angebotOffen ? { appointmentId: t.id, name } : null}
        onClose={() => setAngebotOffen(false)}
        onError={(message) => toast.show({ message, tone: "error" })}
        onDone={(message) => {
          setAngebotOffen(false);
          toast.show({ message });
          router.refresh();
        }}
      />
    </Card>
  );
}
