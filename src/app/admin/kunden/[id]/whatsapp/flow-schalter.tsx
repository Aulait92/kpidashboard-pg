import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { FLOW_LABEL, parseFlow, waehleFlow } from "@/lib/whatsapp/meta-signup-shared";
import { setKundeFlowAction, setStandardFlowAction } from "./flow-actions";

const SELECT = "min-h-10 rounded-[var(--radius-md)] border border-[color:var(--border)] bg-[color:var(--surface)] px-3 py-2 text-base sm:text-sm";

/** Kundenakte › WhatsApp: welcher Weg gilt, welcher lief zuletzt, und ein Schalter für diesen Kunden. */
export function WaFlowKunde({
  customerId,
  konfiguriert,
  kunde,
  standard,
  gelaufen,
}: {
  customerId: string;
  konfiguriert: boolean;
  kunde: string | null;
  standard: string | null;
  gelaufen: string | null;
}) {
  const gilt = waehleFlow({ konfiguriert, kunde, standard });
  const lief = parseFlow(gelaufen);
  return (
    <form action={setKundeFlowAction} className="mb-4 space-y-1 text-sm" data-wa-flow-kunde>
      <input type="hidden" name="customerId" value={customerId} />
      <label className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
        <span className="font-medium">Weg zum Verbinden</span>
        <AutoSubmitSelect name="flow" defaultValue={parseFlow(kunde) ?? ""} className={SELECT} disabled={!konfiguriert}>
          <option value="">Standard ({FLOW_LABEL[waehleFlow({ konfiguriert, standard })]})</option>
          <option value="einladung">{FLOW_LABEL.einladung}</option>
          <option value="meta_fenster">{FLOW_LABEL.meta_fenster}</option>
        </AutoSubmitSelect>
      </label>
      <p className="text-[color:var(--muted)]">
        {konfiguriert ? `Gilt jetzt: ${FLOW_LABEL[gilt]}.` : "Meta-Fenster ist nicht eingerichtet (Umgebungsvariablen fehlen), es gilt die Einladung."}
        {lief ? ` Zuletzt verbunden über: ${FLOW_LABEL[lief]}.` : ""}
      </p>
    </form>
  );
}

/** Einstellungen › WhatsApp: Standardweg für alle Kunden ohne eigene Einstellung. */
export function WaFlowStandard({ konfiguriert, standard }: { konfiguriert: boolean; standard: string | null }) {
  return (
    <form action={setStandardFlowAction} className="space-y-1 p-5 text-sm" data-wa-flow-standard>
      <label className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
        <span className="font-medium">WhatsApp verbinden, Standardweg</span>
        <AutoSubmitSelect name="flow" defaultValue={parseFlow(standard) ?? "einladung"} className={SELECT} disabled={!konfiguriert}>
          <option value="einladung">{FLOW_LABEL.einladung}</option>
          <option value="meta_fenster">{FLOW_LABEL.meta_fenster}</option>
        </AutoSubmitSelect>
      </label>
      <p className="text-[color:var(--muted)]">
        {konfiguriert
          ? "Gilt für alle Kunden ohne eigene Einstellung (Kundenakte › WhatsApp)."
          : "Meta-Fenster ist nicht eingerichtet: META_WA_APP_ID, META_WA_ES_CONFIG_ID und META_WA_SOLUTION_ID fehlen."}
      </p>
    </form>
  );
}
