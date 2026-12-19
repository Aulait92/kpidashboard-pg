import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { erstinfoRelevant, loadErstinfo } from "@/lib/erstinformation";

// Warnung auf „Heute“: ohne Erstinformation (§ 15 VersVermV) fehlt im ersten WhatsApp-Kontakt eine Pflichtangabe.
export async function ErstinfoHeuteHint({ customerId, owner }: { customerId: string; owner: boolean }) {
  if (!(await erstinfoRelevant(customerId).catch(() => false))) return null;
  const e = await loadErstinfo(customerId).catch(() => null);
  if (!e || e.vollstaendig) return null;
  // Einzeilig mit Link (UX-Entwurf 19.12.2026): die Liste der fehlenden Angaben steht in der Einrichtung
  return (
    <div className="mb-5 flex items-center gap-2 rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900" data-erstinfo-heute>
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate" title={`Es fehlt: ${e.fehlt.join(", ")}`}>
        <b>Erstinformation unvollständig</b>
        {owner ? null : ", bitte den Inhaber fragen"}
      </span>
      {owner ? (
        <Link href="/buyer/einrichtung?schritt=erstinfo#erstinfo" className="shrink-0 font-semibold underline">
          Ergänzen
        </Link>
      ) : null}
    </div>
  );
}
