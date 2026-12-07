// Zahlarten beim Hinterlegen bzw. Bezahlen über Stripe Checkout (Ole, 14.11.2026):
// SEPA-Lastschrift zuerst und vorausgewählt (bei 1.190 € im Monat ca. 0,35 € statt ca. 18 €
// mit Karte), danach Karte mit Apple Pay und Google Pay. Exotische Zahlarten (Kakao Pay,
// Naver Pay, Payco, PIX, BLIK, MB Way, Bancontact, Klarna usw.) gibt es nicht.
//
// Warum eine eigene Auswahl vor Stripe: Checkout sortiert die Zahlarten selbst nach
// Relevanz; weder die Reihenfolge in allowed_payment_method_types noch eine
// Payment-Method-Configuration legt die Anzeige-Reihenfolge fest (Stripe-Doku
// „Payment method integration options“). Ab API-Version 2026-09-30 gibt es für Checkout
// auch kein payment_method_types mehr, nur noch allowed_payment_method_types als Filter.
// Deshalb wählt der Kunde bei uns (Lastschrift vorausgewählt), und Checkout bekommt genau
// diese Zahlart. Apple Pay und Google Pay laufen in Checkout über „card“.

// Überweisung (Ole, 17.11.2026): nur auf Anfrage, wenn Ole sie am Angebot freigegeben hat (lib/ueberweisung.ts).
// Kein Stripe Checkout, sondern Rechnung mit Zahlungsziel über die Stripe-Banküberweisung.
export type Zahlart = "sepa" | "card" | "ueberweisung";

// Karte zuerst und vorausgewählt (Ole, 07.12.2026, nach dem Fall Kuhn): Stripe hat die erste Lastschrift eines neuen
// Kunden ohne Angabe von Gründen blockiert, aufgefallen erst Tage später. Eine Karte wird sofort geprüft.
export const ZAHLART_STANDARD: Zahlart = "card";

/** Hinweis unter der Auswahl (Ole, 14.11.2026). */
export const ZAHLART_HINWEIS = "Am schnellsten per Karte: sofort bestätigt, danach wird monatlich automatisch abgebucht.";
/** Hinweis bei Jahreszahlung (Zahlweise im Angebot gewählt, Ole 18.11.2026). */
export const ZAHLART_HINWEIS_JAHR = "Am schnellsten per Karte: sofort bestätigt, danach wird jährlich automatisch abgebucht.";
/** Hinweis bei 6 Monaten im Voraus (Laufzeit 6 Monate, Ole 18.11.2026). */
export const ZAHLART_HINWEIS_HALBJAHR = "Am schnellsten per Karte: sofort bestätigt, danach wird alle 6 Monate automatisch abgebucht.";

export const ZAHLART_OPTIONEN: { value: Zahlart; label: string; detail: string }[] = [
  { value: "card", label: "Karte, Apple Pay oder Google Pay", detail: "Empfohlen. Sofort bestätigt, keine Wartezeit." },
  { value: "sepa", label: "Lastschrift (SEPA)", detail: "Mit IBAN. Die erste Abbuchung dauert einige Tage." },
];

/** Auswahl „Per Überweisung zahlen“ (nur, wenn am Angebot freigegeben). */
export function ueberweisungOption(tage: number): { value: Zahlart; label: string; detail: string } {
  return { value: "ueberweisung", label: "Per Überweisung zahlen", detail: `Rechnung per E-Mail, zahlbar innerhalb von ${tage} Tagen.` };
}

/**
 * Formularwert lesen: „sepa“ ist Lastschrift, „ueberweisung“ nur mit Freigabe am Angebot, alles andere Karte
 * (Standard seit 07.12.2026).
 */
export function parseZahlart(v: unknown, opts: { ueberweisung?: boolean } = {}): Zahlart {
  if (v === "card") return "card";
  if (v === "sepa") return "sepa";
  if (v === "ueberweisung" && opts.ueberweisung) return "ueberweisung";
  return ZAHLART_STANDARD;
}

type CheckoutType = "sepa_debit" | "card";

/**
 * Filter für Checkout (allowed_payment_method_types). Ohne Wahl: Lastschrift und Karte
 * (inkl. Apple Pay und Google Pay), nichts sonst.
 */
export function allowedPaymentMethodTypes(zahlart?: Zahlart | null): CheckoutType[] {
  if (zahlart === "sepa") return ["sepa_debit"];
  if (zahlart === "card") return ["card"];
  return ["sepa_debit", "card"];
}
