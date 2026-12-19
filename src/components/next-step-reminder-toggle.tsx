"use client";

// Einstellungen: tägliche Erinnerung um 8 Uhr „Leads ohne nächsten Schritt“ an bzw. aus (je Login). Seit der UX-Runde
// 19.11.2026 ohne Symbol und mit dem gleichen Schalter wie die übrigen Zeilen (das Symbol ließ die Zeile wie einen Link wirken).

import { useState, useTransition, useId } from "react";
import { setNextStepReminderAction } from "@/app/buyer/next-step-actions";
import { useToast } from "@/components/ui/toast";
import { Switch } from "@/components/ui/switch";

export function NextStepReminderToggle({ initial, disabled = false }: { initial: boolean; disabled?: boolean }) {
  const schalterId = useId();
  const toast = useToast();
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const toggle = () =>
    start(async () => {
      const next = !on;
      setOn(next);
      const res = await setNextStepReminderAction(next);
      if (!res.ok) {
        setOn(!next);
        return toast.show({ message: res.error, tone: "error" });
      }
      toast.show({ message: next ? "Tägliche Erinnerung an" : "Tägliche Erinnerung aus" });
    });
  return (
    <div className="flex min-h-[64px] items-center gap-4 px-5 py-3" data-next-step-reminder>
      <label htmlFor={schalterId} className="min-w-0 flex-1 cursor-pointer">
        <span className="block font-medium">Tägliche Erinnerung um 8 Uhr</span>
        <span className="block text-sm text-[color:var(--muted)]">Per Push und E-Mail, wenn Leads keinen nächsten Schritt haben oder ein Termin-Ergebnis fehlt</span>
      </label>
      <Switch
        checked={on}
        id={schalterId}
        aria-label="Tägliche Erinnerung"
        disabled={pending || disabled}
        onClick={toggle}
      />
    </div>
  );
}
