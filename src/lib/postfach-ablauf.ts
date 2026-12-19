// E-Mail-Postfach in der Einrichtung, Schritt für Schritt (Ole, 19.12.2026: „Das muss auch viel einfacher werden.
// Signal Iduna und Allianz Vertreter brauchen das gar nicht erst angezeigt bekommen. Dann müssen sie gefragt werden, ob
// sie Google oder Outlook verwenden, und wenn es einen Fehler gibt, dann ohne Postfach arbeiten.“)
// Rein (ohne DB und Netz), auch im Browser nutzbar.

import { istAllianzVertreter } from "@/lib/vertreter-seite";

const SI_TEXT = /signal\s*-?\s*iduna/i;
const SI_HOST = /(^|\.)signal-iduna(-agentur)?\.de$/i;
const SI_MAIL = /@signal-iduna\.(net|de)$/i;

function hostVon(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  try {
    return new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Signal-Iduna-Ausschließlichkeitsvertreter? Gleiche Hinweise wie bei der Allianz (lib/vertreter-seite.ts): Versicherer
 * in der Erstinformation, gewählte Gesellschaften, Kundenname, Agenturseite (signal-iduna-agentur.de bzw.
 * signal-iduna.de), dazu eine Login-Adresse @signal-iduna.net/.de. Nie für Makler und Mehrfachvertreter.
 */
export function istSignalIdunaVertreter(o: {
  vermittlerTyp: string | null | undefined;
  versicherer?: readonly string[] | null;
  kundenName?: string | null;
  gesellschaften?: readonly string[] | null;
  webseite?: string | null;
  emails?: readonly (string | null | undefined)[] | null;
}): boolean {
  if ((o.vermittlerTyp ?? "vertreter") !== "vertreter") return false;
  if ((o.versicherer ?? []).some((v) => SI_TEXT.test(v))) return true;
  if ((o.gesellschaften ?? []).includes("signal-iduna")) return true;
  if (SI_TEXT.test(o.kundenName ?? "")) return true;
  if ((o.emails ?? []).some((e) => SI_MAIL.test((e ?? "").trim()))) return true;
  const host = hostVon(o.webseite);
  return !!host && SI_HOST.test(host);
}

/** Datenstand eines Kunden, wie ihn Checkliste und Einrichtungsseite haben (Onboarding mit Kunde). */
export type PostfachKunde = {
  websiteInfo?: unknown;
  customer: {
    vermittlerTyp?: string | null;
    name?: string | null;
    tarifGesellschaften?: readonly string[] | null;
    erstinformation?: { versicherer?: readonly string[] | null } | null;
    agentConfig?: { allianzCalendarEnc?: string | null } | null;
    users?: readonly { email?: string | null }[] | null;
  };
};

/**
 * Postfach-Schritt entfällt: Allianz- und Signal-Iduna-Vertreter dürfen das dienstliche Postfach ohnehin nicht mit
 * anderen Programmen verbinden. Der Schritt wird weder gezeigt noch gezählt (Checkliste lässt ihn weg); an den
 * E-Mail-Funktionen ändert sich nichts (kein Postfach verbunden: Texte kopieren bzw. im eigenen Mailprogramm öffnen).
 */
export function postfachEntfaellt(k: PostfachKunde): boolean {
  const c = k.customer;
  const web = (k.websiteInfo ?? null) as { sourceUrl?: string | null; impressumUrl?: string | null } | null;
  const o = {
    vermittlerTyp: c.vermittlerTyp,
    versicherer: c.erstinformation?.versicherer ?? null,
    kundenName: c.name ?? null,
    gesellschaften: c.tarifGesellschaften ?? null,
    webseite: web?.sourceUrl || web?.impressumUrl || null,
  };
  return (
    istAllianzVertreter({ ...o, allianzVerbunden: !!c.agentConfig?.allianzCalendarEnc }) ||
    istSignalIdunaVertreter({ ...o, emails: (c.users ?? []).map((u) => u.email) })
  );
}

// ─── Ablauf ────────────────────────────────────────────────────────────────────────────────────────────────────────

export const POSTFACH_PROGRAMME = ["google", "microsoft", "anderes"] as const;
export type PostfachProgramm = (typeof POSTFACH_PROGRAMME)[number];
export const asPostfachProgramm = (v: unknown): PostfachProgramm | null =>
  (POSTFACH_PROGRAMME as readonly string[]).includes(String(v)) ? (v as PostfachProgramm) : null;

/** Gespeicherte Antwort aus Onboarding.questionnaire.postfachProgramm (Wiedereinstieg). */
export function gespeichertesProgramm(questionnaire: unknown): PostfachProgramm | null {
  const q = questionnaire && typeof questionnaire === "object" ? (questionnaire as { postfachProgramm?: unknown }) : null;
  return asPostfachProgramm(q?.postfachProgramm);
}

/** Antworten auf „Welches E-Mail-Programm nutzen Sie?“ */
export const POSTFACH_OPTIONEN: { wert: PostfachProgramm; titel: string; text: string }[] = [
  { wert: "google", titel: "Google", text: "Gmail oder Google Workspace" },
  { wert: "microsoft", titel: "Outlook", text: "Microsoft 365 oder Exchange" },
  { wert: "anderes", titel: "Etwas anderes", text: "z. B. IONOS, Strato, T-Online, GMX" },
];

export type PostfachTeil = "wahl" | "verbinden" | "ohne" | "fertig";
export const asPostfachTeil = (v: unknown): PostfachTeil | null =>
  ["wahl", "verbinden", "ohne", "fertig"].includes(String(v)) ? (v as PostfachTeil) : null;

/**
 * Welcher Bildschirm? Rücksprung aus der Anmeldung (postfach=…) und erledigter Schritt zeigen „fertig“ (die Frage
 * bleibt zum Ändern erreichbar), sonst die
 * gewählte Antwort: Google bzw. Outlook zum Verbinden (Google nur, wenn Gmail freigegeben ist), „Etwas anderes“ ohne
 * Postfach. Ohne Antwort: die Frage.
 */
export function postfachBildschirm(o: {
  teil: PostfachTeil | null;
  programm: PostfachProgramm | null;
  erledigt: boolean;
  rueckgabe: string | null | undefined;
  googleMoeglich: boolean;
  microsoftMoeglich: boolean;
}): PostfachTeil {
  if (o.rueckgabe) return "fertig";
  if (o.teil === "wahl") return "wahl";
  if (o.erledigt) return "fertig";
  const p = o.programm;
  if (o.teil === "ohne") return "ohne";
  if (!p) return "wahl";
  return programmVerbindbar(p, o) ? "verbinden" : "ohne";
}

/** Lässt sich das gewählte Programm direkt anmelden (OAuth)? Sonst geht es ohne Postfach weiter. */
export function programmVerbindbar(p: PostfachProgramm, o: { googleMoeglich: boolean; microsoftMoeglich: boolean }): boolean {
  return (p === "google" && o.googleMoeglich) || (p === "microsoft" && o.microsoftMoeglich);
}

/** Ergebnisse der Anmeldung (lib/mail/oauth-routes.ts): alles außer „connected“ heißt ohne Postfach weiter. */
export const POSTFACH_FEHLER = ["denied", "consent", "scope", "error"] as const;
export const postfachFehler = (status: string | null | undefined) => (POSTFACH_FEHLER as readonly string[]).includes(String(status));

/** Rückmeldung nach der Anmeldung, ein Satz (Sie-Form, ohne Gedankenstriche). */
export function postfachRueckmeldung(status: string | null | undefined): { ok: boolean; titel: string; text: string } | null {
  if (status === "connected") return { ok: true, titel: "Postfach verbunden", text: "E-Mails an Leads gehen jetzt über Ihr eigenes Postfach." };
  if (postfachFehler(status))
    return {
      ok: false,
      titel: "Hat nicht geklappt, kein Problem",
      text: "Sie arbeiten ohne Postfach weiter. Später unter Einstellungen erneut versuchen.",
    };
  return null;
}

/** Grund im stepSkips-Eintrag „mailbox“: ohne eigenes Postfach weiter (Service-Mails laufen weiter). */
export const OHNE_POSTFACH_GRUND = "ohne_postfach";

/** stepSkips um „mailbox: ohne Postfach“ ergänzen, vorhandene Einträge bleiben. (rein) */
export function mitOhnePostfach(stepSkips: unknown, at: Date): Record<string, unknown> {
  const prev = stepSkips && typeof stepSkips === "object" && !Array.isArray(stepSkips) ? (stepSkips as Record<string, unknown>) : {};
  return { ...prev, mailbox: { at: at.toISOString(), reason: OHNE_POSTFACH_GRUND } };
}

/** Zieladresse in der Einrichtung nach der Anmeldung (Merker „einrichtung“ beim Start, Cookie pg_mail_back). */
export const postfachEinrichtungZiel = (status: string) => `/buyer/einrichtung?schritt=mailbox&teil=fertig&postfach=${encodeURIComponent(status)}`;
