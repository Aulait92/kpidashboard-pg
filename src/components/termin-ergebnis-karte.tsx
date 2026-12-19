"use client";

// „Wie lief der Termin am …?“ (UX-Entwurf 19.12.2026). Wer: Vermittler nach einem Termin, oft am Handy zwischen zwei
// Gesprächen. Aufgabe: das Ergebnis mit einem Tipp eintragen. Steht im Kontakt ganz oben vor den Aktionen, solange
// das Ergebnis fehlt, und ersetzt dort die Terminkarte mit „Ergebnis eintragen“ und das Fenster, das sich von selbst
// öffnete. Nutzt nur die bestehenden Aktionen (appointmentOutcomeResult, LostSheet, Abschluss mit einem Tipp).

import { useState, useTransition } from "react";
import { CalendarCheck, Send, ThumbsDown, Trophy } from "lucide-react";
import { appointmentOutcomeResult, type InboxResult } from "@/app/buyer/inbox-actions";
import { abschlussEinTipp } from "@/components/abschluss-nachher";
import { emitBdFrage } from "@/components/beratungsdoku-frage";
import { LostSheet, NextStepButton, useStepDone } from "@/components/next-step";
import { Button, Card } from "@/components/ui";

export function TerminErgebnisKarte({
  appointmentId,
  leadId,
  name,
  tag,
  detail,
}: {
  appointmentId: string;
  leadId: string;
  name: string;
  /** „Donnerstag, 17.12.“ (auf dem Server formatiert) */
  tag: string;
  /** „Telefonat, 10:00 Uhr“ */
  detail: string;
}) {
  const { done } = useStepDone();
  const [busy, start] = useTransition();
  const [lost, setLost] = useState(false);
  const run = (message: string, action: () => Promise<InboxResult>) =>
    start(async () => {
      const res = await action();
      done(res, message);
      if (res.ok && res.bdFrage) emitBdFrage({ appointmentId, name });
    });

  return (
    <Card className="mt-4" data-termin-ergebnis-karte>
      <div className="px-5 py-4">
        <div className="flex items-start gap-3">
          <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--brand)]" />
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold">Wie lief der Termin am {tag}?</h2>
            <p className="text-xs text-[color:var(--muted)]">{detail}</p>
          </div>
        </div>
        {/* Handy: untereinander, damit „Kein Interesse“ nicht abgeschnitten wird; ab sm nebeneinander */}
        <div className="mt-3 grid gap-1.5 sm:grid-cols-3 [&_button]:min-w-0 [&_button]:px-2">
          <Button
            size="md"
            icon={Trophy}
            disabled={busy}
            onClick={() => abschlussEinTipp(leadId, name, (v, sp) => run(`${name}: Abschluss`, () => appointmentOutcomeResult(appointmentId, "closed", v, sp)))}
            data-ergebnis="abschluss"
          >
            Abschluss
          </Button>
          <Button
            size="md"
            icon={Send}
            disabled={busy}
            onClick={() => run(`${name}: Angebot steht auf Heute unter „Angebote senden“`, () => appointmentOutcomeResult(appointmentId, "offer", null))}
            data-ergebnis="angebot"
          >
            <span className="truncate">Angebot folgt</span>
          </Button>
          <Button size="md" icon={ThumbsDown} disabled={busy} onClick={() => setLost(true)} data-ergebnis="kein-interesse">
            <span className="truncate">Kein Interesse</span>
          </Button>
        </div>
        {/* Seltenes (nicht erschienen, später, neuer Termin) im bekannten Fenster */}
        <NextStepButton
          leadId={leadId}
          name={name}
          appointmentId={appointmentId}
          label="Etwas anderes"
          className="mt-2 border-transparent bg-transparent px-0 text-[color:var(--muted)] hover:bg-transparent hover:text-[color:var(--foreground)] [&_svg]:hidden"
        />
      </div>
      {lost ? <LostSheet leadId={leadId} name={name} appointmentId={appointmentId} onClose={() => setLost(false)} onDone={done} /> : null}
    </Card>
  );
}
