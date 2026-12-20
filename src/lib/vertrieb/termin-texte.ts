// Texte der öffentlichen Vertriebs-Buchungsseite (/termin) in Du und Sie (Ole, 20.12.2026).
// Eingebettet auf performancegrowth.de/termin (?einbetten=1) spricht die Seite wie die Webseite in Du-Form; direkt
// aufgerufen (persönliche Links aus Mails, /termin?k=…, /termin/entscheidung) bleibt sie in Sie-Form.
// Die Einwilligung (TERMIN_CONSENT_TEXT) ist in der Ich-Form und bleibt in beiden Fassungen gleich.

import { a, type Ansprache } from "@/lib/ansprache";
import type { InputError } from "@/lib/vertrieb/buchung";

export const anspracheTermin = (embed: boolean): Ansprache =>
  embed ? "du" : "sie";

/** Einstieg des Standard-Termintyps (meta-leads-call), statt Fachsprache („planbare Neukunden über Meta“). */
export const EINSTIEG = {
  du: "15 Minuten am Telefon mit Ole. Wir schauen gemeinsam, ob unsere Leads zu deinem Geschäft passen.",
  sie: "15 Minuten am Telefon mit Ole. Wir schauen gemeinsam, ob unsere Leads zu Ihrem Geschäft passen.",
} as const;

/** Bisheriger Untertitel (Migration 20261119120000); gilt wie der neue Einstieg, falls er noch gespeichert ist. */
const EINSTIEG_ALT =
  "15 Minuten, kostenlos: Wir klären, ob planbare Neukunden über Meta für Sie passen.";

/**
 * Untertitel unter dem Titel: der Einstieg in passender Ansprache, solange der gespeicherte Untertitel einer der
 * Standardtexte ist. Ein im Admin eigens geschriebener Untertitel wird unverändert gezeigt.
 */
export function einstiegText(
  subtitle: string | null,
  an: Ansprache,
): string | null {
  const s = subtitle?.trim() ?? "";
  if (s === EINSTIEG.sie || s === EINSTIEG.du || s === EINSTIEG_ALT)
    return EINSTIEG[an];
  return s || null;
}

/** Bestätigungstext der Danke-Seite (Termintyp meta-leads-call) in Du, wenn eingebettet. Eigene Texte bleiben. */
const BESTAETIGUNG_SIE =
  "Ich rufe Sie zur vereinbarten Zeit an. Wenn Sie mögen, sehen Sie sich vorher das kurze Video an.";
const BESTAETIGUNG_DU =
  "Ich rufe dich zur vereinbarten Zeit an. Wenn du magst, sieh dir vorher das kurze Video an.";
export function bestaetigungText(
  confirmText: string | null,
  an: Ansprache,
): string | null {
  if (an === "du" && confirmText?.trim() === BESTAETIGUNG_SIE)
    return BESTAETIGUNG_DU;
  return confirmText;
}

export function terminTexte(an: Ansprache) {
  return {
    angaben: a(an, "Deine Angaben", "Ihre Angaben"),
    rolle: a(an, "Du bist", "Sie sind"),
    keineZeiten: a(
      an,
      "Gerade sind keine Zeiten online frei. Schreib uns, wir finden einen Termin.",
      "Gerade sind keine Zeiten online frei. Schreiben Sie uns, wir finden einen Termin.",
    ),
    nichtVerfuegbar: a(
      an,
      "Schreib uns gern, wir melden uns mit einem Terminvorschlag.",
      "Schreiben Sie uns gern, wir melden uns mit einem Terminvorschlag.",
    ),
    dankeTitel: a(
      an,
      "Vielen Dank, dein Termin steht",
      "Vielen Dank, Ihr Termin steht",
    ),
    videoTitel: a(
      an,
      "Vorbereitung auf deinen Termin",
      "Vorbereitung auf Ihren Termin",
    ),
  };
}

/** Fehlermeldungen der Buchung (Server-Aktion), je Ansprache. */
export function eingabeFehler(an: Ansprache): Record<InputError, string> {
  return {
    name: a(
      an,
      "Bitte gib deinen Vor- und Nachnamen an.",
      "Bitte geben Sie Ihren Vor- und Nachnamen an.",
    ),
    email: a(
      an,
      "Bitte gib eine gültige E-Mail-Adresse an.",
      "Bitte geben Sie eine gültige E-Mail-Adresse an.",
    ),
    phone: a(
      an,
      "Bitte gib eine gültige Telefonnummer an.",
      "Bitte geben Sie eine gültige Telefonnummer an.",
    ),
    role: a(
      an,
      "Bitte wähle, ob du Vertreter oder Makler bist.",
      "Bitte wählen Sie, ob Sie Vertreter oder Makler sind.",
    ),
    consent: a(
      an,
      "Bitte bestätige die Einwilligung.",
      "Bitte bestätigen Sie die Einwilligung.",
    ),
  };
}

export function buchungsFehler(an: Ansprache) {
  return {
    unavailable: a(
      an,
      "Die Online-Buchung ist gerade nicht verfügbar. Bitte schreib uns an ole.kannapinn@performancegrowth.de.",
      "Die Online-Buchung ist gerade nicht verfügbar. Bitte schreiben Sie uns an ole.kannapinn@performancegrowth.de.",
    ),
    slot: a(
      an,
      "Diese Uhrzeit ist nicht mehr buchbar. Bitte wähle eine andere.",
      "Diese Uhrzeit ist nicht mehr buchbar. Bitte wählen Sie eine andere.",
    ),
    taken: a(
      an,
      "Diese Uhrzeit ist gerade vergeben worden. Bitte wähle eine andere.",
      "Diese Uhrzeit ist gerade vergeben worden. Bitte wählen Sie eine andere.",
    ),
    error: a(
      an,
      "Etwas ist schiefgelaufen. Bitte versuch es erneut.",
      "Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut.",
    ),
    not_found: "Dieser Link ist ungültig.",
    closed: "Dieser Termin kann nicht mehr geändert werden.",
    zeit: a(an, "Bitte wähle eine Uhrzeit.", "Bitte wählen Sie eine Uhrzeit."),
    zuViele: a(
      an,
      "Gerade gehen sehr viele Buchungen ein. Bitte versuch es in ein paar Minuten erneut.",
      "Gerade gehen sehr viele Buchungen ein. Bitte versuchen Sie es in ein paar Minuten erneut.",
    ),
  } as const;
}
