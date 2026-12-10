// Abschluss zurücknehmen (Ole, 10.12.2026): auf welchen Status geht der Lead zurück?

import { isValidLeadStatus, type LeadStatus } from "@/lib/products";
import { isLostStatus } from "@/lib/lead-lost";

export const STATUS_NACH_RUECKNAHME_STANDARD: LeadStatus = "In Beratung";

/**
 * Letzter aktiver Status vor dem letzten Abschluss laut Verlauf („Status: In Beratung“). Verloren-Status, „Neuer Lead“
 * und Unbekanntes zählen nicht; ohne Treffer „In Beratung“.
 */
export function statusVorAbschluss(verlauf: { kind: string; text: string }[]): LeadStatus {
  let ende = verlauf.length;
  for (let i = verlauf.length - 1; i >= 0; i--) {
    if (verlauf[i].kind === "abschluss") {
      ende = i;
      break;
    }
  }
  for (let i = ende - 1; i >= 0; i--) {
    const e = verlauf[i];
    if (e.kind !== "status") continue;
    const m = /^Status: ([^(]+?)(?: \(.*\))?$/.exec(e.text.trim());
    const s = m?.[1]?.trim();
    if (s && isValidLeadStatus(s) && s !== "Abschluss" && s !== "Neuer Lead" && !isLostStatus(s)) return s;
  }
  return STATUS_NACH_RUECKNAHME_STANDARD;
}
