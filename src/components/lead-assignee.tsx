"use client";

import { useState, useTransition } from "react";
import { UserRound } from "lucide-react";
import { reassignLeadAction } from "@/app/buyer/team/actions";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm";

/** Zuständigkeit eines Leads (nur Inhaber mit Team). */
export function LeadAssignee({
  leadId,
  current,
  members,
  readOnly,
}: {
  leadId: string;
  current: string | null;
  /** costHint: Hinweis, falls das Zuteilen einen weiteren aktiven Verkäufer kostet (lib/seats.ts) */
  members: { id: string; name: string; costHint?: string | null }[];
  readOnly: boolean;
}) {
  const [value, setValue] = useState(current ?? "");
  const [pending, start] = useTransition();
  const toast = useToast();
  const bestaetigen = useConfirm();
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white px-4 py-3">
      <UserRound className="h-4 w-4 text-[color:var(--muted)]" />
      <label htmlFor={`zustaendig-${leadId}`} className="text-sm font-medium">Zuständig</label>
      <select
        id={`zustaendig-${leadId}`}
        value={value}
        disabled={readOnly || pending}
        onChange={async (e) => {
          const next = e.target.value;
          const prev = value;
          const hint = members.find((m) => m.id === next)?.costHint;
          if (hint && !(await bestaetigen({ title: hint, confirmLabel: "Übergeben" }))) return;
          setValue(next);
          start(async () => {
            const res = await reassignLeadAction(leadId, next || null);
            if (!res.ok) {
              setValue(prev);
              toast.show({ message: res.error ?? "Das hat nicht geklappt.", tone: "error" });
            } else {
              toast.show({ message: next ? `Lead an ${members.find((m) => m.id === next)?.name} übergeben` : "Zuständigkeit entfernt" });
            }
          });
        }}
        className="h-11 rounded-[var(--radius-sm)] border border-[color:var(--border)] bg-white px-2.5 text-base outline-none focus:border-[color:var(--brand)] sm:h-9 sm:text-sm"
      >
        <option value="">Niemand (nur Inhaber)</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    </div>
  );
}
