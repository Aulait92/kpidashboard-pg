// „Kein WhatsApp“ je Nummer statt je Lead (Ole, 19.12.2026, Fall Barg). Rein, getestet in tests/unit/termin-ersatz.test.ts.
//
// Anlass: Der Lead buchte auf /book mit einer anderen Handynummer als im Formular. Das Erstanschreiben ging danach noch an
// die Formular-Nummer, kam mit „kein WhatsApp“ zurück, und die Sperre am Lead (Lead.waUnavailableAt) blockierte auch die
// Termin-Nachrichten an die Nummer aus der Buchung. Jetzt:
//   - Die Sperre merkt sich die Nummer (Lead.waUnavailablePhone) und greift nur für diese Nummer (waGesperrtFuer).
//   - Nach einer Buchung mit anderer Nummer geht kein Erstanschreiben mehr an die Formular-Nummer (erstanschreibenNachBuchung).

import { phoneKey } from "@/lib/vertrieb/dubletten";

/** Gilt „kein WhatsApp“ des Leads für diese Zielnummer? Ältere Sperren ohne Nummer gelten für Lead.phone. */
export function waGesperrtFuer(lead: { waUnavailableAt: Date | null; waUnavailablePhone?: string | null; phone?: string | null }, to: string | null | undefined): boolean {
  if (!lead.waUnavailableAt) return false;
  const gesperrt = phoneKey(lead.waUnavailablePhone ?? lead.phone ?? null);
  // Ohne bekannte Nummer: wie bisher für den ganzen Lead
  if (!gesperrt) return true;
  return gesperrt === phoneKey(to ?? null);
}

/**
 * Erstanschreiben, wenn der Lead schon einen Termin gebucht hat: Lief die Buchung über eine andere Nummer als die aus dem
 * Formular, geht nichts mehr an die Formular-Nummer (der Kontakt läuft über die Nummer aus der Buchung).
 */
export function erstanschreibenNachBuchung(o: { formPhone: string | null | undefined; buchungsNummern: readonly (string | null | undefined)[] }): "senden" | "ueberspringen" {
  const form = phoneKey(o.formPhone ?? null);
  const andere = o.buchungsNummern.some((n) => {
    const k = phoneKey(n ?? null);
    return !!k && k !== form;
  });
  return andere ? "ueberspringen" : "senden";
}
