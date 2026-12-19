"use client";

// „Mir zuteilen“ (Ole, 01.12.2026, lib/lead-ziehen.ts): Berater teilen sich Leads selbst zu.
// Ansicht „Team-Leads“ in Kontakte (eine Zeile je Lead, ein Knopf) und Karte im Lead-Detail.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserCheck, UserRound } from "lucide-react";
import { leadZiehenAction } from "@/app/buyer/lead-ziehen-actions";
import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm";
import { displayProduct } from "@/lib/products";
import { eingangKurz } from "@/lib/kontakt-liste";
import { fremdFrage, gehoertText, UEBERNEHMEN_KNOPF, ZIEHEN_KNOPF } from "@/lib/lead-ziehen";

export type TeamLead = { id: string; name: string | null; source: string | null; createdAt: string; lage: "frei" | "fremd"; gehoert: string | null };

function useZiehen(kostenHinweis: string | null) {
  const [pending, start] = useTransition();
  const [fertig, setFertig] = useState<string | null>(null);
  const toast = useToast();
  const router = useRouter();
  const bestaetigen = useConfirm();
  const ziehen = async (l: { id: string; lage: "frei" | "fremd"; gehoert: string | null }, ziel: string | null) => {
    // Eine Rückfrage: fremder Lead (mit Namen) und ggf. der Kostenhinweis wie beim Zuteilen durch den Inhaber
    const fremd = l.lage === "fremd" ? fremdFrage(l.gehoert ?? "jemand anderem") : null;
    if (fremd || kostenHinweis) {
      const ok = await bestaetigen({
        title: fremd ?? kostenHinweis ?? "",
        message: fremd ? (kostenHinweis ?? undefined) : undefined,
        confirmLabel: l.lage === "fremd" ? UEBERNEHMEN_KNOPF : ZIEHEN_KNOPF,
      });
      if (!ok) return;
    }
    start(async () => {
      let res = await leadZiehenAction(l.id, l.lage === "fremd");
      // Inzwischen hat ihn jemand anders genommen: dieselbe Rückfrage wie bei fremden Leads
      if (!res.ok && "bestaetigen" in res) {
        if (!(await bestaetigen({ title: `${res.bestaetigen}. Möchten Sie ihn übernehmen?`, confirmLabel: UEBERNEHMEN_KNOPF }))) return;
        res = await leadZiehenAction(l.id, true);
      }
      if (!res.ok) {
        toast.show({ message: "error" in res ? res.error : "Das hat nicht geklappt.", tone: "error" });
        return;
      }
      setFertig(l.id);
      toast.show({ message: "Der Lead gehört jetzt Ihnen" });
      if (ziel) router.push(ziel);
      else router.refresh();
    });
  };
  return { ziehen, pending, fertig };
}

function Knopf({ lage, pending, onClick, variant = "secondary" }: { lage: "frei" | "fremd"; pending: boolean; onClick: () => void; variant?: "primary" | "secondary" }) {
  return (
    <Button variant={variant} size={variant === "primary" ? "md" : "sm"} icon={UserCheck} disabled={pending} onClick={onClick} data-lead-ziehen={lage}>
      {lage === "fremd" ? UEBERNEHMEN_KNOPF : ZIEHEN_KNOPF}
    </Button>
  );
}

/** Ansicht „Team-Leads“: freie und Inhaber-Leads zuerst, dann (falls erlaubt) Leads anderer Berater. */
export function TeamLeadsListe({ leads, kostenHinweis, detailBase, detailSuffix, empty }: { leads: TeamLead[]; kostenHinweis: string | null; detailBase: string; detailSuffix: string; empty: React.ReactNode }) {
  const { ziehen, pending, fertig } = useZiehen(kostenHinweis);
  const singleProduct = new Set(leads.map((l) => l.source ?? "")).size <= 1;
  if (leads.length === 0) {
    return <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-6 text-sm text-[color:var(--muted)] shadow-[var(--shadow-md)]">{empty}</div>;
  }
  return (
    <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white shadow-[var(--shadow-md)]" data-team-leads>
      <div className="border-b border-[color:var(--border)] px-5 py-3.5">
        <h2 className="text-base font-semibold tracking-tight">
          Team-Leads <span className="font-normal text-[color:var(--muted)]">· {leads.length}</span>
        </h2>
      </div>
      <ul className="divide-y divide-[color:var(--border)]">
        {leads
          .filter((l) => l.id !== fertig)
          .map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="truncate font-medium">{l.name ?? "Ohne Namen"}</div>
                <div className="mt-0.5 text-[13px] text-[color:var(--muted)]">
                  <span suppressHydrationWarning className="tabular-nums">{eingangKurz(new Date(l.createdAt))}</span>
                  {singleProduct ? "" : ` · ${displayProduct(l.source)}`}
                </div>
                {l.lage === "fremd" && l.gehoert ? <div className="mt-0.5 text-[13px] text-amber-700">{gehoertText(l.gehoert)}</div> : null}
              </div>
              <Knopf lage={l.lage} pending={pending} onClick={() => ziehen(l, `${detailBase}${l.id}${detailSuffix}`)} />
            </li>
          ))}
      </ul>
    </div>
  );
}

/** Lead-Detail: Berater öffnet einen Lead, der ihm nicht gehört (z. B. per Link). Nach dem Übernehmen sieht er alles. */
export function LeadZiehenKarte({ lead, kostenHinweis }: { lead: TeamLead; kostenHinweis: string | null }) {
  const { ziehen, pending } = useZiehen(kostenHinweis);
  return (
    <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white px-5 py-5 shadow-[var(--shadow-md)]" data-lead-ziehen-karte>
      <div className="flex items-center gap-2 text-sm text-[color:var(--muted)]">
        <UserRound className="h-4 w-4" />
        {lead.lage === "fremd" && lead.gehoert ? gehoertText(lead.gehoert) : "Noch niemandem zugeteilt"}
      </div>
      <h1 className="mt-2 text-xl font-semibold tracking-tight">{lead.name ?? "Ohne Namen"}</h1>
      <p className="mt-0.5 text-sm text-[color:var(--muted)]">
        {displayProduct(lead.source)} · <span suppressHydrationWarning>{eingangKurz(new Date(lead.createdAt))}</span>
      </p>
      <div className="mt-4">
        <Knopf lage={lead.lage} pending={pending} variant="primary" onClick={() => ziehen(lead, null)} />
      </div>
    </div>
  );
}
