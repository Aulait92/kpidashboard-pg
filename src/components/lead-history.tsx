"use client";

// Lead-Verlauf (Ole, 13.11.2026): Notiz schreiben → „Speichern“ → steht als Eintrag im Verlauf,
// zusammen mit Anrufen, Statuswechseln, Wiedervorlagen, Abschluss und Police.

import { useEffect, useRef, useState, useTransition } from "react";
import { BellRing, CheckCircle2, UserCheck, UserPen, FileCheck2, FileText, Loader2, Mail, Phone, RefreshCw, StickyNote, Trash2, Trophy } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm";
import { addLeadNoteAction, deleteLeadNoteAction, setPolicyDoneAction, abschlussZuruecknehmenAction } from "@/app/buyer/lead-history-actions";
import { falscheNummerResult } from "@/app/buyer/next-step-actions";
import { useRouter } from "next/navigation";
import type { LeadHistoryEntry, LeadHistoryKind } from "@/lib/lead-history";
import { cn } from "@/lib/utils";
import { oeffneLeadMail } from "@/components/lead-mail";
import { MailEintrag } from "@/components/mail-verlauf";
import { emitLeadAction } from "@/components/next-step";

const ICON: Record<LeadHistoryKind, typeof Phone> = {
  notiz: StickyNote,
  anruf: Phone,
  status: RefreshCw,
  wiedervorlage: BellRing,
  abschluss: Trophy,
  police: FileCheck2,
  dokument: FileText,
  email: Mail,
  stammdaten: UserPen,
  zuteilung: UserCheck,
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function LeadHistory({
  leadId,
  initial,
  legacyNote,
  readOnly = false,
}: {
  leadId: string;
  initial: LeadHistoryEntry[];
  /** Nicht mehr genutzt (E-Mail steht unter „Mehr“ im Kopf des Kontakts), bleibt für Aufrufer erhalten. */
  mailReady?: boolean;
  /** Bisherige Notiz aus dem alten Notizfeld (nur Anzeige). */
  legacyNote?: string | null;
  readOnly?: boolean;
}) {
  const toast = useToast();
  const router = useRouter();
  const [history, setHistory] = useState(initial);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  // Neue Daten vom Server (z. B. nach Wiedervorlage oder Anruf) übernehmen
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setHistory(initial);
  }

  const save = () =>
    start(async () => {
      const res = await addLeadNoteAction(leadId, text);
      if (!res.ok) return toast.show({ message: res.error, tone: "error" });
      setHistory(res.history);
      setText("");
      // Notiz als Anruf-Ergebnis erkannt (Ole, 27.11.2026): Versuch gezählt bzw. bei falscher Nummer der nächste Schritt
      const h = res.hinweis;
      if (h?.art === "falsche_nummer") {
        toast.show({
          message: `Notiz gespeichert. ${h.text}`,
          durationMs: 10000,
          actionLabel: h.mail ? "Richtige Nummer per E-Mail erfragen" : "Als falsche Daten abschließen",
          onAction: () =>
            start(async () => {
              const r = await falscheNummerResult(leadId);
              if (!r.ok) return toast.show({ message: r.error, tone: "error" });
              toast.show({ message: r.weg === "mail" ? "E-Mail mit der Bitte um die richtige Nummer gesendet" : "Verloren: falsche Daten" });
              router.refresh();
              emitLeadAction(leadId);
            }),
        });
      } else toast.show({ message: h ? `Notiz gespeichert. ${h.text}` : "Notiz gespeichert" });
      if (h) router.refresh();
      emitLeadAction(leadId);
    });
  // Notiz löschen mit „Rückgängig“ (UX-Paket 1, 19.12.2026): sofort ausblenden, endgültig erst nach dem Toast.
  // Verlässt man die Seite vorher, wird sofort gelöscht; schlägt das fehl, bleibt die Notiz (nichts geht verloren).
  const [ausgeblendet, setAusgeblendet] = useState<string[]>([]);
  const wartend = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const endgueltig = (id: string) => {
    wartend.current.delete(id);
    start(async () => {
      const res = await deleteLeadNoteAction(leadId, id);
      setAusgeblendet((a) => a.filter((x) => x !== id));
      if (!res.ok) return toast.show({ message: res.error, tone: "error" });
      setHistory(res.history);
    });
  };
  const remove = (id: string) => {
    setAusgeblendet((a) => [...a, id]);
    wartend.current.set(
      id,
      setTimeout(() => endgueltig(id), 6500),
    );
    toast.show({
      message: "Notiz gelöscht",
      actionLabel: "Rückgängig",
      onAction: () => {
        clearTimeout(wartend.current.get(id));
        wartend.current.delete(id);
        setAusgeblendet((a) => a.filter((x) => x !== id));
      },
    });
  };
  useEffect(() => {
    const map = wartend.current;
    return () => {
      for (const [id, t] of map) {
        clearTimeout(t);
        void deleteLeadNoteAction(leadId, id);
      }
      map.clear();
    };
  }, [leadId]);

  return (
    <Card className="mt-6" data-lead-history>
      <div className="flex items-center justify-between gap-3 border-b border-[color:var(--border)] px-5 py-3">
        <h2 className="text-[15px] font-semibold tracking-tight">Notizen & Verlauf</h2>
        <div className="flex items-center gap-2">
        {/* E-Mail nur noch über „Mehr“ im Kopf des Kontakts (UX-Entwurf 19.12.2026: Knopf war doppelt) */}
        </div>
      </div>
      {!readOnly ? (
        <div className="border-b border-[color:var(--border)] px-5 py-4">
          <textarea aria-label="Notiz"
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim()) {
                e.preventDefault();
                save();
              }
            }}
            placeholder="Was wurde besprochen? Nächster Schritt?"
            className="block w-full resize-y rounded-[var(--radius-sm)] border border-[color:var(--border)] px-3 py-2.5 text-base outline-none focus:border-[color:var(--brand)]"
            data-note-input
          />
          <div className="mt-2 flex justify-end">
            <Button variant="primary" size="md" disabled={!text.trim() || pending} onClick={save} data-note-save>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Speichern
            </Button>
          </div>
        </div>
      ) : null}
      {history.length === 0 && !legacyNote ? (
        <p className="px-5 py-4 text-sm text-[color:var(--muted)]">Noch keine Einträge. Anrufe, Wiedervorlagen und Abschlüsse erscheinen hier von selbst.</p>
      ) : (
        <ol className="divide-y divide-[color:var(--border)]">
          {history.filter((h) => !ausgeblendet.includes(h.id)).map((h) => {
            const Icon = ICON[h.kind] ?? StickyNote;
            const note = h.kind === "notiz";
            return (
              <li key={h.id} className="flex gap-3 px-5 py-3" data-history-kind={h.kind}>
                <span
                  className={cn(
                    "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                    note ? "bg-amber-100 text-amber-800" : h.kind === "abschluss" || h.kind === "police" ? "bg-emerald-100 text-emerald-700" : "bg-[color:var(--surface-sunken,#f1f5f9)] text-[color:var(--muted)]",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  {h.mail ? (
                    <MailEintrag mail={h.mail} />
                  ) : (
                    <p className={cn("whitespace-pre-line break-words text-[15px]", !note && "text-[color:var(--foreground,#0f172a)]")}>{h.text}</p>
                  )}
                  <p className="mt-0.5 text-xs text-[color:var(--muted)]">
                    {when(h.at)}
                    {h.author ? ` · ${h.author}` : ""}
                  </p>
                </div>
                {note && h.mine && !readOnly ? (
                  <button
                    type="button"
                    onClick={() => remove(h.id)}
                    aria-label="Notiz löschen"
                    className="-my-1.5 -mr-2 flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-full text-[color:var(--muted)] hover:bg-[color:var(--surface-sunken,#f1f5f9)] hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </li>
            );
          })}
          {legacyNote ? (
            <li className="flex gap-3 px-5 py-3">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                <StickyNote className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-line break-words text-[15px]">{legacyNote}</p>
                <p className="mt-0.5 text-xs text-[color:var(--muted)]">Frühere Notiz</p>
              </div>
            </li>
          ) : null}
        </ol>
      )}
    </Card>
  );
}

/** Abschluss-Karte: Beitrag, geschätzte Provision und „Police fertig machen“. */
export function AbschlussCard({
  leadId,
  closedAt,
  beitrag,
  provision,
  policyDoneAt,
  readOnly = false,
  mailVorschlag = false,
  unterlagenMail = false,
  children,
}: {
  leadId: string;
  closedAt: string | null;
  beitrag: string | null;
  provision: string | null;
  policyDoneAt: string | null;
  readOnly?: boolean;
  /** Nach „Police erledigt“ die Willkommens-Mail vorschlagen (Postfach verbunden, Vorlage vorhanden) */
  mailVorschlag?: boolean;
  /** „Unterlagen fehlen?“ neben „Police erledigt“ (Paket M6; Vorlage vorhanden, Stufe nicht „aus“) */
  unterlagenMail?: boolean;
  /** Verträge (Cross-Selling) unter dem ersten Abschluss. */
  children?: React.ReactNode;
}) {
  const toast = useToast();
  const [doneAt, setDoneAt] = useState(policyDoneAt);
  const [vorschlag, setVorschlag] = useState(false);
  const [pending, start] = useTransition();
  // Versehentlich abgeschlossen (Ole, 10.12.2026): zurück auf den Status davor
  const bestaetigen = useConfirm();
  const zuruecknehmen = async () => {
    if (!(await bestaetigen({ title: "Abschluss zurücknehmen?", message: "Der Kontakt ist danach wieder aktiv, der Vertrag zählt nicht mehr.", confirmLabel: "Zurücknehmen", tone: "danger" }))) return;
    start(async () => {
      const res = await abschlussZuruecknehmenAction(leadId);
      if (!res.ok) return toast.show({ message: res.error, tone: "error" });
      toast.show({ message: "Abschluss zurückgenommen, Kontakt wieder aktiv" });
      window.location.reload();
    });
  };
  const toggle = (next: boolean) =>
    start(async () => {
      const res = await setPolicyDoneAction(leadId, next);
      if (!res.ok) return toast.show({ message: res.error, tone: "error" });
      setDoneAt(next ? new Date().toISOString() : null);
      setVorschlag(next && mailVorschlag);
      toast.show({ message: next ? "Police abgehakt" : "Police wieder offen" });
    });
  const day = (iso: string) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
  return (
    <Card className="mb-5 border-emerald-200" data-abschluss-card>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
        <div className="flex items-center gap-2 font-semibold text-emerald-800">
          <Trophy className="h-5 w-5" /> Abschluss{closedAt ? ` am ${day(closedAt)}` : ""}
        </div>
        <div className="text-sm">
          <span className="text-[color:var(--muted)]">Beitrag </span>
          <b>{beitrag ?? "nicht eingetragen"}</b>
        </div>
        <div className="text-sm">
          <span className="text-[color:var(--muted)]">Provision </span>
          <b>{provision ?? "keine Angabe"}</b>
        </div>
      </div>
      {children}
      <div className="flex flex-wrap items-center gap-3 border-t border-[color:var(--border)] px-5 py-3 text-sm">
        {doneAt ? (
          <>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Police fertig gemacht am {day(doneAt)}</span>
            {vorschlag ? (
              <Button variant="primary" size="sm" onClick={() => oeffneLeadMail("willkommen", undefined, leadId)} data-willkommen-mail>
                <Mail className="h-4 w-4" /> Willkommens-Mail schreiben
              </Button>
            ) : null}
            {!readOnly ? (
              <button type="button" disabled={pending} onClick={() => toggle(false)} className="ml-auto text-xs text-[color:var(--muted)] underline">
                Wieder öffnen
              </button>
            ) : null}
          </>
        ) : (
          <>
            <FileCheck2 className="h-4 w-4 text-amber-600" />
            <span className="font-medium">Nächster Schritt: Police fertig machen</span>
            {!readOnly && unterlagenMail ? (
              // Paket M6: fehlende Angaben per E-Mail anfordern (Ankreuzliste im Dialog, Erinnerung nach 3 Tagen automatisch)
              <Button variant="ghost" size="sm" className="ml-auto" icon={Mail} onClick={() => oeffneLeadMail("unterlagen_fehlen", undefined, leadId)} data-unterlagen-mail>
                Unterlagen fehlen?
              </Button>
            ) : null}
            {!readOnly ? (
              <Button variant="primary" size="sm" className={unterlagenMail ? "" : "ml-auto"} disabled={pending} onClick={() => toggle(true)} data-police-done>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Police erledigt
              </Button>
            ) : null}
          </>
        )}
      </div>
      {!readOnly ? (
        <div className="border-t border-[color:var(--border)] px-5 py-0.5 text-right">
          <button type="button" disabled={pending} onClick={zuruecknehmen} className="inline-flex min-h-10 items-center text-xs text-[color:var(--muted)] underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)]" data-abschluss-zuruecknehmen>
            Abschluss zurücknehmen
          </button>
        </div>
      ) : null}
    </Card>
  );
}
