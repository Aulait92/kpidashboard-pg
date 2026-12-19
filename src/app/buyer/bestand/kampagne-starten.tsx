"use client";

// „Starten“ eines Kampagnenentwurfs (UX-Paket 1, 19.12.2026): vorher ging die Kampagne mit einem Tipp los. Jetzt
// eine Rückfrage mit der Zahl der Empfänger, an gleicher Stelle und mit gleichem Knopf.

import { useTransition } from "react";
import { buttonClass } from "@/components/ui";
import { useConfirm } from "@/components/ui/confirm";
import { toggleCampaignAction } from "./actions";

export function KampagneStartenKnopf({ id, name, empfaenger, readOnly }: { id: string; name: string; empfaenger: number; readOnly: boolean }) {
  const bestaetigen = useConfirm();
  const [pending, start] = useTransition();
  return (
    <form
      action={toggleCampaignAction}
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const n = new Intl.NumberFormat("de-DE").format(empfaenger);
        const ok = await bestaetigen({
          title: `Kampagne „${name}“ starten?`,
          message: empfaenger > 0 ? `${n} ${empfaenger === 1 ? "Empfänger bekommt" : "Empfänger bekommen"} die Nachricht. Pausieren können Sie jederzeit.` : "Pausieren können Sie jederzeit.",
          confirmLabel: empfaenger > 0 ? `An ${n} Empfänger senden` : "Starten",
        });
        if (ok) start(() => toggleCampaignAction(fd));
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className={buttonClass("secondary", "sm")} disabled={readOnly || pending} data-kampagne-starten>
        Starten
      </button>
    </form>
  );
}
