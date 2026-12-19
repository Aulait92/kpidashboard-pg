"use client";

// Wochen-Mail „Ihr Team diese Woche“ an bzw. aus (Ole, 27.11.2026); gleicher Schalter wie die übrigen Zeilen.

import { useState, useTransition, useId } from "react";
import { setTeamWocheMailAction } from "./actions";
import { useToast } from "@/components/ui/toast";
import { Switch } from "@/components/ui/switch";

export function TeamWocheToggle({ initial, disabled = false }: { initial: boolean; disabled?: boolean }) {
  const schalterId = useId();
  const toast = useToast();
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const toggle = () =>
    start(async () => {
      const next = !on;
      setOn(next);
      const res = await setTeamWocheMailAction(next);
      if (!res.ok) {
        setOn(!next);
        return toast.show({ message: res.error, tone: "error" });
      }
      toast.show({ message: next ? "Wochen-Mail an" : "Wochen-Mail aus" });
    });
  return (
    <div className="flex min-h-[64px] items-center gap-4 px-5 py-3" data-team-woche>
      <label htmlFor={schalterId} className="min-w-0 flex-1 cursor-pointer">
        <span className="block font-medium">Wochen-Mail „Ihr Team diese Woche“</span>
        <span className="block text-sm text-[color:var(--muted)]">Montags: Anrufe, Termine und fällige Wiedervorlagen je Person</span>
      </label>
      <Switch
        checked={on}
        id={schalterId}
        aria-label="Wochen-Mail an das Team"
        disabled={pending || disabled}
        onClick={toggle}
      />
    </div>
  );
}
