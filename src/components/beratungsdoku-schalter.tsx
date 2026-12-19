"use client";

// Schalter „Beratungsdokumentation nach dem Termin“ (Paket B, Ole 18.11.2026): Einstellungen und, optional eingeklappt,
// die Einrichtung. Standard aus; aus = nichts davon sichtbar. Nur Inhaber ändern ihn (Server prüft).

import { useState, useTransition, useId } from "react";
import { useToast } from "@/components/ui/toast";
import { beratungsdokuSchalterAction } from "@/app/buyer/beratungsdoku-actions";
import { Switch } from "@/components/ui/switch";

export const BD_SCHALTER_TITEL = "Beratungsdokumentation nach dem Termin";
export const BD_SCHALTER_TEXT = "Am Termin vorbefüllt erstellen und per E-Mail senden, Ihr Kunde bestätigt den Erhalt per Klick.";

export function BeratungsdokuSchalter({ an: start, darf }: { an: boolean; darf: boolean }) {
  const schalterId = useId();
  const [an, setAn] = useState(start);
  const [pending, go] = useTransition();
  const toast = useToast();
  const umschalten = () =>
    go(async () => {
      const neu = !an;
      setAn(neu);
      const r = await beratungsdokuSchalterAction(neu);
      if (!r.ok) {
        setAn(!neu);
        toast.show({ message: "Das kann nur der Inhaber des Kontos ändern.", tone: "error" });
        return;
      }
      toast.show({ message: neu ? "Eingeschaltet: Sie finden es nach dem Termin an der Terminkarte." : "Ausgeschaltet" });
    });
  return (
    <div className="flex items-center gap-3 px-4 py-3.5" data-bd-schalter={an ? "an" : "aus"}>
      <label htmlFor={schalterId} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-[15px] font-medium">{BD_SCHALTER_TITEL}</span>
        <span className="block text-sm text-[color:var(--muted)]">{BD_SCHALTER_TEXT}</span>
      </label>
      <Switch
        checked={an}
        id={schalterId}
        aria-label={BD_SCHALTER_TITEL}
        disabled={pending || !darf}
        onClick={umschalten}
      />
    </div>
  );
}
