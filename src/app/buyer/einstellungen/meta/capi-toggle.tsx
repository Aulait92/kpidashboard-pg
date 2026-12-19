"use client";

// Schalter „Rückmeldung an Meta“ (Conversions API für CRM, Ole 15.11.2026); nur der Inhaber schaltet.

import { useState, useTransition, useId } from "react";
import { useToast } from "@/components/ui/toast";
import { setCapiEnabledAction } from "./actions";
import { Switch } from "@/components/ui/switch";

export function CapiToggle({ on: initial, canEdit }: { on: boolean; canEdit: boolean }) {
  const schalterId = useId();
  const toast = useToast();
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const toggle = () => {
    const next = !on;
    setOn(next);
    start(async () => {
      const res = await setCapiEnabledAction(next);
      if (!res.ok) {
        setOn(!next);
        toast.show({ message: res.error, tone: "error" });
      } else toast.show({ message: next ? "Rückmeldung an" : "Rückmeldung aus" });
    });
  };
  // Schalter wie in den übrigen Einstellungen (UX-Runde 19.11.2026, vorher Kästchen)
  return (
    <div className="flex items-center gap-4 p-5" data-capi-toggle>
      <label htmlFor={schalterId} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-[15px] font-semibold">Ergebnisse an Meta zurückmelden</span>
        <span className="mt-1 block text-sm text-[color:var(--muted)]">
          Meta erfährt, welche Leads aus Ihren Anzeigen erreicht wurden, einen Termin hatten oder abgeschlossen haben, und sucht gezielter nach ähnlichen
          Menschen.
        </span>
      </label>
      <Switch
        checked={on}
        id={schalterId}
        aria-label="Ergebnisse an Meta zurückmelden"
        disabled={!canEdit || pending}
        onClick={toggle}
      />
    </div>
  );
}
