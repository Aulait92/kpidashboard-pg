"use client";

import { useState, useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { einrichtungZuruecksetzenAction } from "@/app/admin/whatsapp/settings/actions";

/** Kundenakte, nur interne Testkunden: Einrichtung von vorne (lib/einrichtung-zuruecksetzen.ts). */
export function EinrichtungZuruecksetzen({ customerId, name }: { customerId: string; name: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const los = () => {
    if (
      !window.confirm(
        `Einrichtung von „${name}“ zurücksetzen?\n\nAngaben, Provisionen, Erstinformation, Service-Mails, Kranken/BU/Leben, Beratungsdoku, App-Schritt und Livegang werden zurückgesetzt. Verbindungen (Meta, WhatsApp, Kalender, Postfach), Leads und Nachrichten bleiben.`,
      )
    )
      return;
    start(async () => {
      const r = await einrichtungZuruecksetzenAction(customerId);
      setMsg(r.ok ? { ok: true, text: r.text } : { ok: false, text: r.error });
    });
  };
  return (
    <div className="mt-3 border-t border-slate-100 pt-3" data-einrichtung-zuruecksetzen>
      <button type="button" onClick={los} disabled={pending} className="btn-ghost inline-flex items-center gap-1.5">
        <RotateCcw className="h-4 w-4" /> {pending ? "Setzt zurück …" : "Einrichtung zurücksetzen"}
      </button>
      <p className="mt-1 text-xs text-slate-500">Zum erneuten Durchgehen der Einrichtung. Verbindungen, Leads und Nachrichten bleiben.</p>
      {msg ? <p className={`mt-1 text-sm ${msg.ok ? "text-emerald-700" : "text-rose-700"}`} role="status">{msg.text}</p> : null}
    </div>
  );
}
