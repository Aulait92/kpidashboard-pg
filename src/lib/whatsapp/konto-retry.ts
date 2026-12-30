// Neuer Versuch nach vorübergehendem Kontofehler (Ole, 30.12.2026, Fall Valtureon): Das WhatsApp-Konto des Kunden war bei
// Meta gesperrt (131031 „Business Account locked“), das Erstanschreiben an einen neuen Lead ging nicht raus, und niemand
// versuchte es erneut. Jetzt merkt die App solche Leads vor (Lead.waRetryUntil) und der WhatsApp-Cron versucht es erneut
// (lib/whatsapp/konto-retry-server.ts). Rein, ohne Datenbank, getestet (tests/unit/konto-retry.test.ts).
//
// Codes (Meta, WhatsApp Cloud API, „Error codes“, https://developers.facebook.com/docs/whatsapp/cloud-api/support/error-codes):
//   131031 Business Account locked (gesperrt bzw. eingeschränkt, z. B. Richtlinie oder Verifizierung)
//   131042 Business eligibility payment issue (Zahlungsmittel des WhatsApp-Kontos)
//   131057 Account in maintenance mode (z. B. Durchsatz-Umstellung)
//   133010 Phone number not registered (Nummer bei der Cloud API abgemeldet, z. B. nach der Sperre)
//   130429 Rate limit hit (Durchsatz der Nummer), 131056 Pair rate limit (zu viele Nachrichten an denselben Empfänger)
// Alle liegen bei uns bzw. Meta und erledigen sich, sobald das Konto wieder freigegeben ist bzw. das Limit abläuft.
// Bewusst NICHT: „kein WhatsApp“ (131026, 1013, lib/whatsapp/kein-whatsapp.ts), Abmeldung (131050), Vorlagenfehler
// (132xxx), Fehler am Empfänger (131047 Fenster, 131049 Meta-Drosselung von Marketing).

import { imVersandfenster, type Stunden } from "@/lib/versandruhe";

/** Meta-Fehlercodes, nach denen die Nachricht später automatisch erneut versucht wird. */
export const KONTO_RETRY_CODES: ReadonlySet<number> = new Set([131031, 131042, 131057, 133010, 130429, 131056]);

/** Neue Versuche bis 72 Stunden nach Eingang des Leads. */
export const KONTO_RETRY_FENSTER_MS = 72 * 60 * 60 * 1000;
/** Abstand zwischen zwei automatischen Versuchen. */
export const KONTO_RETRY_ABSTAND_MS = 2 * 60 * 60 * 1000;
/** Nur Mo bis Sa (kein Feiertag) 8 bis 20 Uhr (Europe/Berlin). */
export const KONTO_RETRY_STUNDEN: Stunden = { von: 8, bis: 20 };

/** Lead-Status, bei denen das Erstanschreiben noch nachgeholt wird. */
export const RETRY_ERST_STATUS: readonly (string | null)[] = [null, "Neuer Lead"];
/** Lead-Status, bei denen mit gebuchtem Termin die Terminbestätigung nachgeholt wird. */
export const RETRY_TERMIN_STATUS: readonly (string | null)[] = [null, "Neuer Lead", "Termin vereinbart"];

/**
 * Code eines vorübergehenden Kontofehlers aus einem Meta-Code, einem outreachStatus („failed: Meta 131031“) bzw. der
 * Fehlermeldung beim Senden („360dialog 400: {… "code":131031 …}“). null = kein solcher Fehler. Nur ganze Zahlen,
 * nicht Teil einer längeren Ziffernfolge (z. B. einer Telefonnummer).
 */
export function kontoRetryCode(x: number | string | null | undefined): number | null {
  if (x == null) return null;
  if (typeof x === "number") return KONTO_RETRY_CODES.has(x) ? x : null;
  for (const m of x.matchAll(/(?<!\d)(\d{6})(?!\d)/g)) {
    const n = Number(m[1]);
    if (KONTO_RETRY_CODES.has(n)) return n;
  }
  return null;
}

/** Ende der Versuche für einen Lead (Eingang + 72 Stunden). */
export function retryBis(createdAt: Date): Date {
  return new Date(createdAt.getTime() + KONTO_RETRY_FENSTER_MS);
}

/** Darf jetzt (automatisch) ein neuer Versuch laufen? Vorgemerkt, Frist offen, 2 Stunden seit dem letzten, Versandfenster. */
export function retryFaellig(l: { waRetryUntil: Date | null; waRetryAt: Date | null }, now: Date): boolean {
  if (!l.waRetryUntil || l.waRetryUntil.getTime() <= now.getTime()) return false;
  if (l.waRetryAt && now.getTime() - l.waRetryAt.getTime() < KONTO_RETRY_ABSTAND_MS) return false;
  return imVersandfenster(now, KONTO_RETRY_STUNDEN);
}

export type RetryLage = {
  status: string | null;
  /** Der Lead hat im Chat geschrieben */
  antwort: boolean;
  /** Kommender gebuchter Termin */
  termin: boolean;
  /** Erstanschreiben ist angekommen (Nachricht ohne Zustellfehler) */
  erstOk: boolean;
  /** Terminbestätigung ist angekommen (seit der Buchung, ohne Zustellfehler) */
  bestaetigungOk: boolean;
};

/**
 * Was der neue Versuch tut (rein): Erstanschreiben, mit Termin stattdessen die Terminbestätigung, sonst nichts mehr
 * (Vormerkung endet). Hat der Lead geantwortet, ist er nicht mehr neu bzw. ist die Nachricht schon angekommen: fertig.
 */
export function retryAktion(l: RetryLage): { aktion: "erstanschreiben" | "termin" } | { aktion: "fertig"; grund: string } {
  if (l.antwort) return { aktion: "fertig", grund: "antwort" };
  if (l.termin) {
    if (!RETRY_TERMIN_STATUS.includes(l.status?.trim() || null)) return { aktion: "fertig", grund: "status" };
    return l.bestaetigungOk ? { aktion: "fertig", grund: "zugestellt" } : { aktion: "termin" };
  }
  if (!RETRY_ERST_STATUS.includes(l.status?.trim() || null)) return { aktion: "fertig", grund: "status" };
  return l.erstOk ? { aktion: "fertig", grund: "zugestellt" } : { aktion: "erstanschreiben" };
}
