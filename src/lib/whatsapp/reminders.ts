// Termin-Nachrichten per WhatsApp: Bestätigung direkt nach einer Buchung, Verschiebung und die drei Erinnerungen des
// Show-up-Pakets (Ole, 17.11.2026; Regeln und Texte in lib/showup.ts): Vortag (ca. 24 h vorher, mit Vortags-Mail),
// 1 Stunde vorher, 15 Minuten vorher (nur Video mit Link). Alle laufen über sendWhatsAppNotice (Freitext im
// 24h-Fenster, sonst freigegebene Vorlage; fehlt die neue Fassung, gilt die bisherige Vorlage).

import { sendLeadEmail } from "@/lib/calendar/lead-email";
import { prisma } from "@/lib/prisma";
import { DABEI_PAYLOADS, firstNameOf, KNOPF, NoTemplateError, pickTemplate, sendWhatsAppNotice, templateVersionOfName, VORBEREITUNG_PAYLOADS } from "@/lib/whatsapp/templates";
import { anrufnummerSatz, bestaetigungV8Text, bisTerminText, kurzVorherText, vorbereitungFrageSatz, vortagV6Params, vortagV6Text, wochentagUhrzeit } from "@/lib/termin-strecke-texte";
import { a, anredeZeile, asAnsprache, type Ansprache } from "@/lib/ansprache";
import { ansprechpartner } from "@/lib/lead-anrede";
import { advisorDisplayName } from "@/lib/advisor-name";
import { splitHealthAnswers } from "@/lib/gesundheitsdaten";
import { WhatsAppKeinLeadError } from "@/lib/whatsapp/nur-leads";
import { terminNutzenSatz, vermittlerName, zeitKurz } from "@/lib/whatsapp/gespraech";
import { mitentscheiderHinweis } from "@/lib/whatsapp/mitentscheider-server";
import { ERINNERUNG, erinnerungFaellig, gleichText, terminArtWort, uhrKurz, vortagParams, zugangText } from "@/lib/showup";
import { ersatzGrund, type ErsatzArt } from "@/lib/termin-ersatz";
import { kurzVorherAngebotText, kurzVorherAngebotZugang, morgenFaellig, morgenText, MORGEN, vortagAngebotParams, vortagAngebotText, type AngebotErinnerung } from "@/lib/termin-zusage";

/**
 * WhatsApp ging nicht (Fehler beim Senden bzw. kein Chat): Ersatzkette per E-Mail und am Termintag per SMS (Ole, 19.12.2026,
 * lib/termin-ersatz-server.ts). grund als Text oder der Fehler; kein Ersatz bei Kontakten außerhalb der Pipeline.
 */
export async function terminNachrichtErsatz(
  termin: { appointmentId?: string | null; customerId: string; leadId?: string | null; to?: string | null; startsAt: Date },
  art: ErsatzArt,
  ursache: unknown,
  now = new Date(),
) {
  const grund = typeof ursache === "string" ? ursache : ersatzGrund(ursache);
  if (!grund) return null;
  const m = await import("@/lib/termin-ersatz-server");
  const id = await m.terminZu(termin).catch(() => null);
  if (!id) return null;
  return m.terminErsatz(id, art, { now, grund });
}

/** Ansprache des Kunden (Sie/Du) für Texte an Leads. */
export async function anspracheOf(customerId: string): Promise<Ansprache> {
  // Ohne Datenbank (z. B. Unit-Tests) bzw. bei Fehlern: Standard „Sie“
  const c = await prisma.customer.findUnique({ where: { id: customerId }, select: { leadAddress: true } }).catch(() => null);
  return asAnsprache(c?.leadAddress);
}

const TZ = "Europe/Berlin";

export function formatWhenDE(d: Date): string {
  return `${new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  }).format(d)} Uhr`;
}

function modeLabel(mode: string): string {
  return mode === "video" ? "Videocall" : mode === "onsite" ? "Termin vor Ort" : "Telefonat";
}

/** „Ihr Telefonat“ / „Ihren Videocall“ (akk = Akkusativ). */
function terminWort(mode: string, an: Ansprache, akk = false): string {
  if (mode === "onsite") return `${a(an, akk ? "deinen" : "dein", akk ? "Ihren" : "Ihr")} Termin vor Ort`;
  return mode === "video" ? `${a(an, akk ? "deinen" : "dein", akk ? "Ihren" : "Ihr")} Videocall` : `${a(an, "dein", "Ihr")} Telefonat`;
}

/** Verschieben per Chat (statt Link zur Verwaltungsseite). */
function chatHint(an: Ansprache): string {
  return a(an, "Falls etwas dazwischenkommt, antworte einfach hier, dann finden wir eine neue Zeit.", "Falls etwas dazwischenkommt, antworten Sie einfach hier, dann finden wir eine neue Zeit.");
}

function linkOrHint(mode: string, meetUrl: string | null, an: Ansprache = "du", ort?: string | null): string {
  if (mode === "onsite") return ort?.trim() ? `Adresse: ${ort.trim()}` : "Vor Ort in der Agentur.";
  return mode === "video" && meetUrl ? meetUrl : a(an, "Wir rufen dich an.", "Wir rufen Sie an.");
}

/** Kurzer Vorbereitungshinweis in der Bestätigung (wie in der Vorlage v4). */
function prepHint(an: Ansprache): string {
  return a(an, "Zur Vorbereitung: Leg dir gern deine bisherigen Unterlagen zum Thema bereit, falls vorhanden.", "Zur Vorbereitung: Legen Sie sich gern Ihre bisherigen Unterlagen zum Thema bereit, falls vorhanden.");
}

/**
 * Kfz (Ole, 22.11.2026): Die Bestätigung bittet gleich um die beiden Unterlagen, damit der Berater den Beitrag vorab
 * rechnen kann. Steht in der Vorlage im freien Feld {{4}} (keine neue Meta-Vorlage), ohne Zeilenumbruch.
 */
export function kfzUnterlagenSatz(an: Ansprache): string {
  return a(
    an,
    "Damit der Beitrag vorab gerechnet werden kann, schick bitte hier ein Foto von deinem Fahrzeugschein (Vorderseite) und von der letzten Rechnung deiner Kfz-Versicherung.",
    "Damit der Beitrag vorab gerechnet werden kann, schicken Sie bitte hier ein Foto von Ihrem Fahrzeugschein (Vorderseite) und von der letzten Rechnung Ihrer Kfz-Versicherung.",
  );
}

/**
 * Bestätigung nach Buchung (z. B. über die Buchungsseite, Dankeseite des Leadformulars, Vermittler, Assistent).
 * Fenster zu (Ole, 26.11.2026, Kundenfall Schwarzkopf): Vorlage ab v5 mit „Ihr Termin bei Herrn Schwarzkopf“ und der
 * Frage nach der Vorbereitung [Ja, gern] [Lieber im Termin]; die Antwort öffnet das 24-h-Fenster, „Ja, gern“ startet die
 * Vorbereitungsstrecke (termin-strecke.ts vorbereitungAntwort), ohne Antwort einmal nach etwa 3 Std. nachfragen
 * (runVorbereitungNachfassen). Bis zur Freigabe der v5 bei Meta die freigegebene v4 (ohne Frage, wie bisher).
 * Fenster offen: Freitext wie bisher, die Strecke startet von selbst (Assistent bzw. runBuchungsseiteNachholen).
 * Anrede des Leads nur aus Angaben („Guten Tag Herr Müller“), sonst mit vollem Namen; nie aus dem Vornamen geraten.
 */
export async function sendBookingConfirmation(opts: {
  customerId: string;
  to: string;
  name: string | null;
  leadId?: string | null;
  startsAt: Date;
  mode: string;
  meetUrl: string | null;
  /** Adresse bei Terminen vor Ort */
  ort?: string | null;
  /** Link zum Absagen/Verschieben: nur noch für E-Mail/Kalender; per WhatsApp wird im Chat verschoben. */
  manageUrl?: string | null;
  /** Termin (für den Merker der Vorbereitungsfrage); ohne: der kommende Termin zur Startzeit */
  appointmentId?: string | null;
}): Promise<void> {
  const an = await anspracheOf(opts.customerId);
  // Terminstrecke (Ole, 19.12.2026): Dauer und Anrufnummer (Telefontermin) aus dem Termin
  const termin = opts.appointmentId
    ? await prisma.appointment.findUnique({ where: { id: opts.appointmentId }, select: { endsAt: true, calendarKey: true, leadId: true } }).catch(() => null)
    : null;
  const { terminDauerMin, anrufnummerFuer, kontaktkarteSenden } = await import("@/lib/termin-strecke-server");
  const dauer = terminDauerMin({ startsAt: opts.startsAt, endsAt: termin?.endsAt ?? null });
  const anrufnummer = opts.mode === "phone" ? await anrufnummerFuer({ customerId: opts.customerId, leadId: opts.leadId ?? termin?.leadId ?? null, calendarKey: termin?.calendarKey ?? null }).catch(() => null) : null;
  const who = await ansprechpartner({ customerId: opts.customerId, leadId: opts.leadId, phone: opts.to, name: opts.name });
  const kontakt = who.kontakt;
  // Verschieben per Knopf „Termin verschieben“ (v4) bzw. per Chat (ältere Vorlagen: Satz im Parameter)
  // Kfz-Unterlagen nicht mehr in der Bestätigung (Ole, 26.11.2026: „zu früh, erstmal den Lead zum Antworten bringen“).
  // Die Bitte um Fahrzeugschein und Rechnung kommt in der Strecke nach „Ja, gern“ (lib/policen/bitte.ts).
  const kfz: string | null = null;
  // Mitentscheider laut Funnel bzw. Chat (Ole, 28.12.2026): Satz, dass er beim Termin dabei sein soll. Im Freitext und in
  // den Vorlagen bis v7 ({{4}}); v8 hat keinen freien Platzhalter, dort kommt der Satz nach „Ja, ich bin da“ (dabeiAntwort)
  const mitentscheider = await import("@/lib/whatsapp/mitentscheider-server")
    .then((m) => m.mitentscheiderHinweisFuerLead({ customerId: opts.customerId, leadId: opts.leadId ?? termin?.leadId ?? null, phone: opts.to, an }))
    .catch(() => null);
  const params = [firstNameOf(opts.name), formatWhenDE(opts.startsAt), modeLabel(opts.mode), [linkOrHint(opts.mode, opts.meetUrl, an, opts.ort), kfz, mitentscheider].filter(Boolean).join(" ")];
  const legacyParams = [...params.slice(0, 3), `${params[3]} ${chatHint(an)}`];
  // „Guten Tag Frau Schneider, Ihr Videocall mit Herrn Kannapinn ist bestätigt: …“ (Nennungsregel, lib/vermittler-nennung.ts)
  const person = vermittlerName(an, { name: who.vermittler.name, anrede: who.vermittler.anrede, fallback: who.advisor || who.firm });
  // Ab v8 (Ole, 19.12.2026): „Herr Schmidt hält sich Montag, 21.12., 10 Uhr, 30 Minuten nur für Sie frei. Können Sie …?“
  const v8 = [params[0], wochentagUhrzeit(opts.startsAt), String(dauer)];
  // Freitext im offenen Fenster: gleicher Satz ohne Frage (die Strecke stellt im Chat selbst die nächste Frage), mit Zugang
  const satz = bestaetigungV8Text(an, { beraterNom: person.nom, startsAt: opts.startsAt, dauerMin: dauer }).replace(/ (Können Sie|Kannst du) den Termin sicher wahrnehmen\?$/, "");
  const zugang =
    opts.mode === "video" && opts.meetUrl
      ? `Hier der Link zum Videocall: ${opts.meetUrl}`
      : opts.mode === "onsite"
        ? linkOrHint("onsite", null, an, opts.ort)
        : (anrufnummerSatz(an, person.nom, anrufnummer) ?? a(an, `${person.nom} ruft dich zur vereinbarten Zeit an.`, `${person.nom} ruft Sie zur vereinbarten Zeit an.`));
  const text = `${anredeZeile(an, kontakt)} ${satz} ${zugang}${mitentscheider ? `\n\n${mitentscheider}` : ""}\n\n${kfz ?? prepHint(an)} Bis dann! 🙂`;
  const r = await sendWhatsAppNotice({
    customerId: opts.customerId,
    to: opts.to,
    purpose: "booking_confirmation",
    params: v8,
    legacyParams,
    // v8: Termin, Dauer; v6/v7: Datum, Art, Link; ältere mit dem Satz zum Verschieben (wie bisher)
    paramsFor: ({ version }) => (version >= 8 ? v8 : version >= 6 ? params : legacyParams),
    buttonPayloadsFor: (version) => (version >= 8 ? [...DABEI_PAYLOADS] : version >= 6 ? [...VORBEREITUNG_PAYLOADS] : null),
    text,
    // Vorlage ab v7: Berater als Platzhalter (wie im Freitext der zuständige Berater, Ole 08.12.2026)
    berater: who,
    leadId: opts.leadId ?? null,
    contactName: opts.name,
    anrede: kontakt,
    // Vorlage ab v5: [Ja, gern] [Lieber im Termin]; im offenen Fenster wie bisher „Termin verschieben“
    buttonPayloads: [...VORBEREITUNG_PAYLOADS],
    textButtons: [KNOPF.terminVerschieben],
    textPayloads: [KNOPF.terminVerschieben],
  }).catch(async (err) => {
    // WhatsApp nicht möglich: Bestätigung per E-Mail (Einladung) und am Termintag per SMS, dann wie bisher weiterwerfen
    await terminNachrichtErsatz({ appointmentId: opts.appointmentId, customerId: opts.customerId, leadId: opts.leadId, to: opts.to, startsAt: opts.startsAt }, "bestaetigung", err).catch(() => null);
    // Vorübergehender Kontofehler (z. B. Meta 131031, Konto gesperrt; Ole, 30.12.2026): später automatisch neu versuchen
    if (opts.leadId) {
      await (await import("@/lib/whatsapp/konto-retry-server")).kontoRetryVormerken(opts.leadId, err instanceof Error ? err.message : String(err)).catch(() => false);
    }
    throw err;
  });
  // Freitext beim Telefontermin: Kontaktkarte des Beraters gleich hinterher (im offenen Fenster)
  if (r.mode === "text" && opts.mode === "phone" && anrufnummer) {
    await kontaktkarteSenden({ customerId: opts.customerId, to: opts.to, leadId: opts.leadId ?? null, calendarKey: termin?.calendarKey ?? null, name: who.vermittler.name || who.advisor, firma: who.firm }).catch(() => false);
  }
  // Vorlage mit der Frage nach der Vorbereitung (v5 bis v7) bzw. der Zusage (ab v8): merken (Antwort per Knopf, Nachfrage
  // nach etwa 3 Stunden, entfällt, wenn alle Angaben da sind)
  if (r.mode === "template" && (r.version ?? 0) >= 5) {
    const { vorbereitungGefragt } = await import("@/lib/whatsapp/termin-strecke");
    await vorbereitungGefragt(r.conversationId, { appointmentId: opts.appointmentId ?? null, leadId: opts.leadId ?? null, startsAt: opts.startsAt }, "bestaetigung").catch((e) =>
      console.error("[bestaetigung vorbereitung]", e instanceof Error ? e.message.slice(0, 120) : e),
    );
  }
}

/** Termin für die Nachfrage nach etwa 3 Stunden: „Montag, 30.11., 16:00 Uhr“ (wie in der Bestätigung). */
export function terminFuerNachfrage(d: Date): string {
  return formatWhenDE(d);
}

/**
 * Nachfrage zur Vorbereitung nach etwa 3 Stunden (Vorlage booking_prep_nudge, Knöpfe wie die Bestätigung ab v5). Im offenen
 * Fenster als Freitext mit Knöpfen. NoTemplateError, solange die Vorlage nicht freigegeben ist (der Aufrufer lässt es).
 */
export async function sendVorbereitungNachfrage(opts: { customerId: string; to: string; name: string | null; leadId: string | null; startsAt: Date }): Promise<void> {
  const an = await anspracheOf(opts.customerId);
  const who = await ansprechpartner({ customerId: opts.customerId, leadId: opts.leadId, phone: opts.to, name: opts.name });
  const kontakt = who.kontakt;
  const person = vermittlerName(an, { name: who.vermittler.name, anrede: who.vermittler.anrede, fallback: who.advisor || who.firm });
  const wann = terminFuerNachfrage(opts.startsAt);
  // v4 (Ole, 19.12.2026): „damit Herr Schmidt im Termin schon konkrete Zahlen für Sie hat: Haben Sie eine Minute für 3 kurze Fragen?“
  const text = `${anredeZeile(an, kontakt)} ${vorbereitungFrageSatz(an, person.nom)}`;
  await sendWhatsAppNotice({
    customerId: opts.customerId,
    to: opts.to,
    purpose: "booking_prep_nudge",
    params: [firstNameOf(opts.name)],
    // v3: mit dem Termin
    paramsFor: ({ version }) => (version >= 4 || version === 0 ? [firstNameOf(opts.name)] : [firstNameOf(opts.name), wann]),
    textButtons: [KNOPF.los, KNOPF.imTermin],
    text,
    berater: who,
    leadId: opts.leadId,
    contactName: opts.name,
    anrede: kontakt,
    buttonPayloads: [...VORBEREITUNG_PAYLOADS],
  });
}

/**
 * Termin wurde vom Berater-Team verschoben (z. B. wegen Abwesenheit): neue
 * Zeit + Link, um selbst eine andere Zeit zu wählen. Ohne Grund.
 */
export async function sendRescheduleNotice(opts: {
  customerId: string;
  to: string;
  name: string | null;
  leadId?: string | null;
  startsAt: Date;
  mode: string;
  meetUrl: string | null;
  manageUrl: string | null;
}): Promise<void> {
  const an = await anspracheOf(opts.customerId);
  const who = await ansprechpartner({ customerId: opts.customerId, leadId: opts.leadId, phone: opts.to, name: opts.name });
  const change = a(an, "Passt dir die Zeit nicht? Antworte einfach hier, dann finden wir eine andere.", "Passt Ihnen die Zeit nicht? Antworten Sie einfach hier, dann finden wir eine andere.");
  // v4: Frage „Passt die neue Zeit?“ mit Knöpfen „Ja, passt“/„Bitte verschieben“; ältere Vorlagen mit Satz im Parameter
  const params = [firstNameOf(opts.name), formatWhenDE(opts.startsAt), modeLabel(opts.mode), linkOrHint(opts.mode, opts.meetUrl, an)];
  const legacyParams = [...params.slice(0, 3), `${params[3]} ${change}`];
  const person = vermittlerName(an, { name: who.vermittler.name, anrede: who.vermittler.anrede, fallback: who.advisor || who.firm });
  const text =
    `${anredeZeile(an, who.kontakt)} wir mussten ${a(an, "deinen", "Ihren")} Termin mit ${person.dat} leider verschieben. Neue Zeit: ${params[1]} (${params[2]}).` +
    `\n\n${a(an, "Danke für dein Verständnis! Passt dir die neue Zeit?", "Danke für Ihr Verständnis! Passt Ihnen die neue Zeit?")}`;
  const send = (purpose: "reschedule" | "booking_confirmation") =>
    sendWhatsAppNotice({
      customerId: opts.customerId,
      to: opts.to,
      purpose,
      params,
      legacyParams,
      text,
      // Rückfall Bestätigungs-Vorlage: Knopf „Termin verschieben“ passt auch zum Freitext
      textButtons: purpose === "reschedule" ? undefined : [],
      berater: who,
      leadId: opts.leadId ?? null,
      contactName: opts.name,
      anrede: who.kontakt,
    });
  // Außerhalb des 24h-Fensters: Vorlage „Termin verschoben“. Solange sie bei Meta
  // noch nicht freigegeben ist, die Bestätigungs-Vorlage mit der neuen Zeit.
  try {
    try {
      await send("reschedule");
    } catch (err) {
      if (!(err instanceof NoTemplateError)) throw err;
      await send("booking_confirmation");
    }
  } catch (err) {
    // WhatsApp nicht möglich: am Termintag per SMS (die Mail zur Verschiebung kommt über den Kalender)
    await terminNachrichtErsatz({ customerId: opts.customerId, leadId: opts.leadId, to: opts.to, startsAt: opts.startsAt }, "verschiebung", err).catch(() => null);
    throw err;
  }
}

/** WhatsApp der Vortags-Erinnerung vom Vermittler übersprungen (nur intern, wie „kein Lead“ behandelt). */
class UebersprungenError extends Error {}

export type ReminderResult = { candidates: number; sent: number; errors: string[] };

/** „Gleich ist es so weit“: etwa so lange vor dem Termin (Ole, 15.11.2026: kurz vorher nachfragen, ob alles passt). */
export const SOON_MS = ERINNERUNG.stundeVorMs;

type TerminZeile = {
  id: string;
  customerId: string;
  conversationId: string | null;
  leadId: string | null;
  mode: string;
  startsAt: Date;
  createdAt: Date;
  meetUrl: string | null;
  ort: string | null;
  komplettcheck: boolean | null;
  reminderSentAt: Date | null;
  rescheduleRequestedAt: Date | null;
  status: string;
  erinnerungenUebersprungen: string[];
  calendarKey: string | null;
  zugesagtAt: Date | null;
  preparedAt: Date | null;
};

const terminSelect = {
  id: true,
  customerId: true,
  conversationId: true,
  leadId: true,
  mode: true,
  startsAt: true,
  createdAt: true,
  meetUrl: true,
  ort: true,
  komplettcheck: true,
  reminderSentAt: true,
  rescheduleRequestedAt: true,
  status: true,
  erinnerungenUebersprungen: true,
  calendarKey: true,
  zugesagtAt: true,
  preparedAt: true,
} as const;

/**
 * Erinnerungen mit Angebot (Ole, 20.12.2026, lib/termin-zusage.ts): Angaben vollständig und Fassung a des Splittests
 * erinnerung_angebot. null = bisherige Texte.
 */
async function angebotFuer(appt: TerminZeile, now: Date): Promise<AngebotErinnerung | null> {
  return import("@/lib/termin-zusage-server").then((m) => m.angebotFuerErinnerung(appt, now)).catch(() => null);
}

/**
 * Neue Fassung mit Angebot senden; ist ihre Vorlage bei Meta noch nicht freigegeben (Fenster zu), die bisherige Nachricht.
 * Gibt zurück, ob die Fassung mit Angebot rausging.
 */
async function mitAngebotSonstBisher(neu: (() => Promise<unknown>) | null, bisher: () => Promise<unknown>): Promise<boolean> {
  if (neu) {
    try {
      await neu();
      return true;
    } catch (err) {
      if (!(err instanceof NoTemplateError)) throw err;
    }
  }
  await bisher();
  return false;
}

/**
 * Nächste Nachrichten (Paket P6): nicht alle genannten Erinnerungen übersprungen und der Kontakt nicht pausiert („Alle
 * pausieren“, Lead.nachrichtenPausiertAt). Termine ohne Lead laufen wie bisher.
 */
export function nichtAngehalten(arten: string[]) {
  return {
    AND: [{ NOT: { erinnerungenUebersprungen: { hasEvery: arten } } }, { OR: [{ leadId: null }, { lead: { is: { nachrichtenPausiertAt: null } } }] }],
  };
}

function formAnswers(raw: unknown): { label: string; value: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => (x && typeof x === "object" && typeof x.label === "string" && typeof x.value === "string" ? [{ label: x.label, value: x.value }] : []));
}

/** Alles für die Texte einer Erinnerung: Nummer, Ansprache, Anrede, Vermittler („Herr Kannapinn“), Angaben. */
async function erinnerungsKontext(appt: TerminZeile) {
  if (!appt.conversationId) return null;
  const conv = await prisma.conversation.findUnique({
    where: { id: appt.conversationId },
    select: { contactPhone: true, contactName: true, optedOutAt: true, qualificationData: true },
  });
  if (!conv?.contactPhone) return null;
  const [an, lead, customer] = await Promise.all([
    anspracheOf(appt.customerId),
    appt.leadId ? prisma.lead.findUnique({ where: { id: appt.leadId }, select: { source: true, formData: true, name: true, tkvUmfang: true } }).catch(() => null) : null,
    prisma.customer.findUnique({ where: { id: appt.customerId }, select: { name: true } }).catch(() => null),
  ]);
  const who = await ansprechpartner({ customerId: appt.customerId, leadId: appt.leadId, phone: conv.contactPhone, name: lead?.name ?? conv.contactName });
  // Vermittler wie im Assistenten (Ole, 17.11.2026): „Herr Kannapinn“, Du „Ole“; Team: der zuständige Berater
  const fallback = who.advisor || advisorDisplayName(customer?.name) || a(an, "dein Berater", "Ihr Berater");
  const person = vermittlerName(an, { name: who.vermittler.name, anrede: who.vermittler.anrede, fallback });
  const formular = splitHealthAnswers(formAnswers(lead?.formData)).normal;
  return { conv, an, who, person, source: lead?.source ?? null, tkvUmfang: lead?.tkvUmfang ?? null, formular, angaben: conv.qualificationData, hi: anredeZeile(an, who.kontakt), optedOut: !!conv.optedOutAt };
}

/**
 * Erinnerungs-Vorlage: Platzhalter je Version der gewählten Vorlage. Ab v5 (Show-up-Paket, freigegeben 17.11.2026):
 * Wann, Nutzen, Zugang (vortagParams). Bis Meta v5 für den Kunden freigegeben hat, die bisherige v4 mit Datum/Uhrzeit,
 * Art, Link bzw. Hinweis; noch ältere bzw. von Hand angelegte Fassungen mit dem Satz zum Verschieben im letzten Parameter.
 */
function erinnerungsParams(version: number, o: { v6?: () => string[]; v5: () => string[]; v4: string[]; aelter: string[] }): string[] {
  if (version >= 6 && o.v6) return o.v6();
  if (version >= 5) return o.v5();
  return version >= 4 ? o.v4 : o.aelter;
}

/**
 * 1 Stunde vorher (Ole, 17.11.2026): „In einer Stunde ist Ihr Videotermin mit Herrn Kannapinn. Passt bei Ihnen alles?
 * Falls etwas dazwischengekommen ist, finden wir gern eine neue Zeit.“ mit „Ja, passt“ / „Bitte verschieben“, ohne Link.
 * Nicht, wenn weniger als 2 h vorher gebucht, nach „Bitte verschieben“ oder die Erinnerung gerade erst rausging.
 * Vorlage (Fenster zu): „Kurz vor dem Termin“ v5 (Terminart, Vermittler im Dativ); bis Meta sie für den Kunden
 * freigegeben hat, die bisherige v4 mit ihren Platzhaltern; ist gar keine freigegeben, die Erinnerungs-Vorlage.
 */
export async function runSoonReminders(now = new Date()): Promise<ReminderResult> {
  const due = await prisma.appointment.findMany({
    where: {
      status: "booked",
      soonReminderSentAt: null,
      customer: { dormantSince: null },
      // Ohne Chat (z. B. Buchung über die Mail-Strecke): Ersatz per E-Mail und SMS (Ole, 19.12.2026)
      OR: [{ conversationId: { not: null } }, { leadId: { not: null } }],
      startsAt: { gt: new Date(now.getTime() + 10 * 60 * 1000), lte: new Date(now.getTime() + SOON_MS) },
      ...nichtAngehalten(["stunde"]),
    },
    select: terminSelect,
    orderBy: { startsAt: "asc" },
    take: 200,
  });
  const result: ReminderResult = { candidates: due.length, sent: 0, errors: [] };
  for (const appt of due) {
    const justReminded = !!appt.reminderSentAt && now.getTime() - appt.reminderSentAt.getTime() < 90 * 60 * 1000;
    const faellig = erinnerungFaellig("stunde", appt, now);
    // Kurzer Vorlauf: 30 Minuten vorher (Ole, 19.12.2026), bis dahin warten
    if (faellig === "warten") continue;
    if (faellig !== "senden" || justReminded) {
      await prisma.appointment.update({ where: { id: appt.id }, data: { soonReminderSentAt: now } });
      continue;
    }
    const k = await erinnerungsKontext(appt);
    if (!k || k.optedOut) {
      // Kein Chat bzw. „STOPP“: Ersatz (bei „STOPP“ nur E-Mail), danach erledigt
      await terminNachrichtErsatz({ appointmentId: appt.id, customerId: appt.customerId, startsAt: appt.startsAt }, "stunde", k ? "abgemeldet" : "kein_chat", now).catch(() => null);
      await prisma.appointment.update({ where: { id: appt.id }, data: { soonReminderSentAt: new Date() } });
      continue;
    }
    const uhr = `${new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(appt.startsAt)} Uhr`;
    // Bisherige Vorlage v4: Uhrzeit, Art, Link bzw. Hinweis
    const alt = [firstNameOf(k.conv.contactName), uhr, modeLabel(appt.mode), linkOrHint(appt.mode, appt.meetUrl, k.an, appt.ort)];
    // v6 (Ole, 19.12.2026): „in einer Stunde“ bzw. „in 30 Minuten“, Zugang mit Anrufnummer beim Telefontermin
    const anrufnummer = appt.mode === "phone" ? await import("@/lib/termin-strecke-server").then((m) => m.anrufnummerFuer({ customerId: appt.customerId, leadId: appt.leadId, calendarKey: appt.calendarKey })).catch(() => null) : null;
    // Mitentscheider laut Funnel bzw. Chat (Ole, 28.12.2026): Satz im freien Platzhalter {{4}} (keine neue Vorlage)
    const mitentscheider = await mitentscheiderHinweis({ an: k.an, formular: k.formular, angaben: k.angaben, leadId: appt.leadId }).catch(() => null);
    const zugang = [(appt.mode === "phone" ? anrufnummerSatz(k.an, k.person.nom, anrufnummer) : null) ?? zugangText(k.an, k.person, appt.mode, appt.meetUrl, appt.ort), mitentscheider].filter(Boolean).join(" ");
    const v6 = { bis: bisTerminText(appt.startsAt, now), terminMit: `${terminArtWort(appt.mode)} mit ${k.person.dat}`, zugang };
    const text = kurzVorherText(k.an, k.hi, v6);
    const neu6 = [alt[0], v6.bis, v6.terminMit, v6.zugang];
    const neu = [alt[0], terminArtWort(appt.mode), k.person.dat];
    // Rückfall Erinnerungs-Vorlage: v4 Datum/Uhrzeit, Art, Link bzw. Hinweis; ab v5 wie am Vortag mit „heute um …“
    const remParams = [alt[0], formatWhenDE(appt.startsAt), alt[2], alt[3]];
    const remAelter = [...remParams.slice(0, 3), `${remParams[3]} ${chatHint(k.an)}`];
    const remV5 = () => {
      const nutzen = terminNutzenSatz({ source: k.source, formular: k.formular, angaben: k.angaben, an: k.an, person: k.person, video: appt.mode === "video", tkvUmfang: k.tkvUmfang });
      return [alt[0], ...vortagParams({ an: k.an, hi: k.hi, wann: zeitKurz(appt.startsAt, now), nutzen, komplettcheck: appt.komplettcheck === true, mode: appt.mode, meetUrl: appt.meetUrl, ort: appt.ort, person: k.person })];
    };
    // Angaben vollständig (Ole, 20.12.2026): „In einer Stunde zeigt Ihnen Herr Schmidt Ihr Angebot.“
    const angebot = await angebotFuer(appt, now);
    const zugangA = angebot ? kurzVorherAngebotZugang(k.an, { zugesagt: angebot.zugesagt, zugang }) : "";
    const sendAngebot = angebot
      ? () =>
          sendWhatsAppNotice({
            customerId: appt.customerId,
            to: k.conv.contactPhone,
            purpose: "reminder_soon_angebot",
            params: [alt[0], v6.bis, zugangA],
            text: kurzVorherAngebotText(k.an, k.hi, { bis: v6.bis, beraterNom: k.person.nom, zugang: zugangA }),
            berater: k.who,
            leadId: appt.leadId,
            contactName: k.conv.contactName,
            anrede: k.who.kontakt,
          })
      : null;
    const send = (purpose: "reminder_soon" | "reminder") =>
      sendWhatsAppNotice({
        customerId: appt.customerId,
        to: k.conv.contactPhone,
        purpose,
        params: purpose === "reminder" ? remParams : alt,
        paramsFor: ({ version }) =>
          purpose === "reminder_soon"
            ? version >= 6
              ? neu6
              : version >= 5
                ? neu
                : alt
            : erinnerungsParams(version, { v5: remV5, v4: remParams, aelter: remAelter }),
        text,
        leadId: appt.leadId,
        contactName: k.conv.contactName,
        anrede: k.who.kontakt,
      });
    try {
      // Mit Angebot, solange dessen Vorlage nicht freigegeben ist die bisherige; solange „Kurz vor dem Termin“ bei Meta
      // nicht freigegeben ist: die normale Erinnerungs-Vorlage
      await mitAngebotSonstBisher(sendAngebot, async () => {
        try {
          await send("reminder_soon");
        } catch (err) {
          if (!(err instanceof NoTemplateError)) throw err;
          // Vortags-Vorlage ab v6 sagt „morgen“: dann nicht als Rückfall (Ersatz per E-Mail und SMS greift)
          const rem = await pickTemplate(appt.customerId, "reminder", k.who.kontakt).catch(() => null);
          if (rem && templateVersionOfName(rem.tpl.name) >= 6) throw err;
          await send("reminder");
        }
      });
      await prisma.appointment.update({ where: { id: appt.id }, data: { soonReminderSentAt: new Date() } });
      result.sent++;
    } catch (err) {
      if (!(err instanceof WhatsAppKeinLeadError)) result.errors.push(`${appt.id} (kurz vorher): ${err instanceof Error ? err.message : String(err)}`);
      // WhatsApp nicht möglich: Ersatz per E-Mail und SMS (Termintag)
      await terminNachrichtErsatz({ appointmentId: appt.id, customerId: appt.customerId, startsAt: appt.startsAt }, "stunde", err, now).catch(() => null);
      // nicht endlos erneut versuchen
      await prisma.appointment.update({ where: { id: appt.id }, data: { soonReminderSentAt: new Date() } });
    }
  }
  return result;
}

/**
 * 15 Minuten vorher, nur Videotermine mit Link (Ole, 17.11.2026): „Gleich geht es los: Herr Kannapinn ist um 10 Uhr für
 * Sie im Videoraum. Der Link funktioniert direkt im Handy-Browser, ohne App: <Link>. Bis gleich!“ mit „Bitte
 * verschieben“. Im 24-h-Fenster Freitext, sonst die Vorlage „reminder_start“ (v5, eingereicht ab 17.11.2026); ohne
 * freigegebene Vorlage entfällt sie (wie bisher, als es keine 15-Min.-Erinnerung gab).
 */
export async function runStartReminders(now = new Date()): Promise<ReminderResult> {
  const due = await prisma.appointment.findMany({
    where: {
      status: "booked",
      mode: "video",
      meetUrl: { not: null },
      startReminderSentAt: null,
      customer: { dormantSince: null },
      OR: [{ conversationId: { not: null } }, { leadId: { not: null } }],
      startsAt: { gt: now, lte: new Date(now.getTime() + ERINNERUNG.gleichVorMs) },
      ...nichtAngehalten(["gleich"]),
    },
    select: terminSelect,
    orderBy: { startsAt: "asc" },
    take: 200,
  });
  const result: ReminderResult = { candidates: due.length, sent: 0, errors: [] };
  for (const appt of due) {
    // Beansprucht (nie doppelt, auch bei parallelen Läufen)
    const claimed = await prisma.appointment.updateMany({ where: { id: appt.id, startReminderSentAt: null }, data: { startReminderSentAt: now } });
    if (!claimed.count || erinnerungFaellig("gleich", appt, now) !== "senden" || !appt.meetUrl) continue;
    const k = await erinnerungsKontext(appt);
    if (!k || k.optedOut) {
      // Beansprucht ist sie schon: der Ersatz muss greifen (Ole, 19.12.2026, Fall Barg)
      const e = await terminNachrichtErsatz({ appointmentId: appt.id, customerId: appt.customerId, startsAt: appt.startsAt }, "gleich", k ? "abgemeldet" : "kein_chat", now).catch(() => null);
      if (e?.status === "erledigt" && e.zugestellt) result.sent++;
      continue;
    }
    try {
      await sendWhatsAppNotice({
        customerId: appt.customerId,
        to: k.conv.contactPhone,
        purpose: "reminder_start",
        params: [firstNameOf(k.conv.contactName), k.person.nom, uhrKurz(appt.startsAt), appt.meetUrl],
        text: gleichText({ an: k.an, hi: k.hi, person: k.person, startsAt: appt.startsAt, meetUrl: appt.meetUrl }),
        leadId: appt.leadId,
        contactName: k.conv.contactName,
        anrede: k.who.kontakt,
      });
      result.sent++;
    } catch (err) {
      if (!(err instanceof WhatsAppKeinLeadError) && !(err instanceof NoTemplateError)) result.errors.push(`${appt.id} (15 Min.): ${err instanceof Error ? err.message : String(err)}`);
      // Vor dem Versand als erledigt markiert: bei Scheitern greift der Ersatz (E-Mail und SMS)
      const e = await terminNachrichtErsatz({ appointmentId: appt.id, customerId: appt.customerId, startsAt: appt.startsAt }, "gleich", err, now).catch(() => null);
      if (e?.status === "erledigt" && e.zugestellt) result.sent++;
    }
  }
  return result;
}

/**
 * Vortags-Erinnerung (ca. 24 h vorher, nur bei mindestens 26 h Vorlauf; Ole, 17.11.2026): Nutzensatz aus den Angaben,
 * bei Komplettcheck der Satz zu den Verträgen, Zugang, „Passt es weiterhin?“ mit „Ja, passt“ / „Bitte verschieben“.
 * Dazu die Vortags-Mail (lib/calendar/lead-email.ts). Kürzer gebucht: keine Vortags-Erinnerung, dafür die 1-h-Erinnerung.
 */
export async function runReminders(now = new Date()): Promise<ReminderResult> {
  const due = await prisma.appointment
    .findMany({
      where: {
        status: "booked",
        reminderSentAt: null,
        startsAt: { gt: now, lte: new Date(now.getTime() + ERINNERUNG.vortagVorMs) },
        customer: { dormantSince: null },
        // Nächste Nachrichten (P6): WhatsApp und Mail einzeln überspringbar
        ...nichtAngehalten(["vortag", "vortag_mail"]),
      },
      select: terminSelect,
      orderBy: { startsAt: "asc" },
      take: 200,
    })
    .then((rows) => rows.filter((a) => erinnerungFaellig("vortag", a, now) === "senden"));

  const result: ReminderResult = { candidates: due.length, sent: 0, errors: [] };
  for (const appt of due) {
    const k = await erinnerungsKontext(appt);
    if (!k) {
      // Ohne Chat (Mail-Strecke, Lead ohne WhatsApp): Vortags-Mail trotzdem (Ole, 19.12.2026), SMS nur am Termintag
      const mailAus = appt.erinnerungenUebersprungen.includes("vortag_mail");
      const mail = mailAus ? { sent: false } : await sendLeadEmail(appt.id, "reminder", { now }).catch(() => ({ sent: false }));
      if (appt.leadId) await terminNachrichtErsatz({ appointmentId: appt.id, customerId: appt.customerId, startsAt: appt.startsAt }, "vortag", "kein_chat", now).catch(() => null);
      await prisma.appointment.update({ where: { id: appt.id }, data: { reminderSentAt: new Date() } });
      if (mail.sent) result.sent++;
      continue;
    }
    const nutzen = terminNutzenSatz({ source: k.source, formular: k.formular, angaben: k.angaben, an: k.an, person: k.person, video: appt.mode === "video", tkvUmfang: k.tkvUmfang });
    // Policen-Erinnerung im Nutzensatz (P2: höchstens 2 insgesamt, Schluss bei der ersten Police oder „habe keine“)
    const policen = await import("@/lib/whatsapp/termin-strecke").then((m) => m.policenVortagSatzFuer(appt, k.an, { person: k.person })).catch(() => null);
    const eingabe = { an: k.an, hi: k.hi, wann: zeitKurz(appt.startsAt, now), nutzen, komplettcheck: appt.komplettcheck === true, mode: appt.mode, meetUrl: appt.meetUrl, ort: appt.ort, person: k.person, policen };
    // v6 (Ole, 19.12.2026): „morgen um 10 Uhr schaut Herr Schmidt mit Ihnen, wo Sie … sparen können“, Anrufnummer beim Telefontermin
    const anrufnummer = appt.mode === "phone" ? await import("@/lib/termin-strecke-server").then((m) => m.anrufnummerFuer({ customerId: appt.customerId, leadId: appt.leadId, calendarKey: appt.calendarKey })).catch(() => null) : null;
    // Mitentscheider laut Funnel bzw. Chat (Ole, 28.12.2026): Satz im freien Platzhalter {{4}} (keine neue Vorlage)
    const mitentscheider = await mitentscheiderHinweis({ an: k.an, formular: k.formular, angaben: k.angaben, leadId: appt.leadId }).catch(() => null);
    const p6 = vortagV6Params(k.an, { startsAt: appt.startsAt, beraterNom: k.person.nom, komplettcheck: appt.komplettcheck === true, nutzen, zusatz: [appt.mode === "phone" ? anrufnummerSatz(k.an, k.person.nom, anrufnummer) : null, policen, mitentscheider] });
    // Bisherige Vorlage v4: Datum/Uhrzeit, Art, Link bzw. Hinweis (ältere mit Satz im Parameter)
    const params = [firstNameOf(k.conv.contactName), formatWhenDE(appt.startsAt), modeLabel(appt.mode), linkOrHint(appt.mode, appt.meetUrl, k.an, appt.ort)];
    const legacyParams = [...params.slice(0, 3), `${params[3]} ${chatHint(k.an)}`];
    // Angaben vollständig (Ole, 20.12.2026): „morgen um 11 Uhr bekommen Sie Ihr Angebot von Herrn Schmidt. …“ (ohne
    // Policen-Satz: die Angaben sind da), Anrufnummer beim Telefontermin wie bisher
    const angebot = await angebotFuer(appt, now);
    const pa = angebot ? vortagAngebotParams(k.an, { ...angebot, startsAt: appt.startsAt, beraterNom: k.person.nom, zusatz: [appt.mode === "phone" ? anrufnummerSatz(k.an, k.person.nom, anrufnummer) : null, mitentscheider] }) : null;
    let mitAngebot = false;
    // WhatsApp + E-Mail; als erledigt gilt die Erinnerung, sobald EIN Kanal
    // zugestellt hat (sonst nächster Cron-Lauf erneut, ohne Doppel-Mails).
    let delivered = false;
    // Vom Vermittler übersprungen (P6): diesen Kanal auslassen, die Erinnerung gilt dann als erledigt
    const waAus = appt.erinnerungenUebersprungen.includes("vortag");
    const mailAus = appt.erinnerungenUebersprungen.includes("vortag_mail");
    // Kein Lead zugeordnet (Allowlist, lib/whatsapp/nur-leads.ts): keine WhatsApp; als erledigt markieren, sonst Dauerschleife
    let keinLead = false;
    try {
      if (waAus) throw new UebersprungenError();
      mitAngebot = await mitAngebotSonstBisher(
        pa
          ? () =>
              sendWhatsAppNotice({
                customerId: appt.customerId,
                to: k.conv.contactPhone,
                purpose: "reminder_angebot",
                params: [params[0], ...pa],
                text: vortagAngebotText(k.an, k.hi, { uhr: pa[0], beraterDat: k.person.dat, satz: pa[1] }),
                berater: k.who,
                leadId: appt.leadId,
                contactName: k.conv.contactName,
                anrede: k.who.kontakt,
              })
          : null,
        () =>
          sendWhatsAppNotice({
            customerId: appt.customerId,
            to: k.conv.contactPhone,
            purpose: "reminder",
            params,
            legacyParams,
            paramsFor: ({ version }) => erinnerungsParams(version, { v6: () => [params[0], ...p6], v5: () => [params[0], ...vortagParams(eingabe)], v4: params, aelter: legacyParams }),
            text: vortagV6Text(k.an, k.hi, p6),
            leadId: appt.leadId,
            contactName: k.conv.contactName,
            anrede: k.who.kontakt,
          }),
      );
      delivered = true;
    } catch (err) {
      if (err instanceof WhatsAppKeinLeadError || err instanceof UebersprungenError) keinLead = true;
      else {
        result.errors.push(`${appt.id} (WhatsApp): ${err instanceof Error ? err.message : String(err)}`);
        // Vortag: Ersatz ist die Vortags-Mail unten; SMS nur, falls die Erinnerung am Termintag rausgeht
        await terminNachrichtErsatz({ appointmentId: appt.id, customerId: appt.customerId, startsAt: appt.startsAt }, "vortag", err, now).catch(() => null);
      }
    }
    const mail = mailAus ? { sent: false } : await sendLeadEmail(appt.id, "reminder", { now }).catch(() => ({ sent: false }));
    if (mail.sent) delivered = true;
    if (delivered || keinLead) {
      await prisma.appointment.update({
        where: { id: appt.id },
        data: { reminderSentAt: new Date() },
      });
      if (policen && delivered && !mitAngebot && appt.conversationId) {
        const { merke, STRECKE } = await import("@/lib/whatsapp/termin-strecke");
        await merke(appt.conversationId, STRECKE.policenErinnerung, { appointmentId: appt.id, art: "vortag" }).catch(() => null);
      }
      result.sent++;
    }
  }
  return result;
}

/** Termin-Nachrichten (Message.purpose): Sperre von 2 Stunden vor der Morgen-Nachricht. */
const TERMIN_NACHRICHT_ZWECKE = ["booking_confirmation", "booking_prep_nudge", "reschedule", "reminder", "reminder_soon", "reminder_angebot", "reminder_soon_angebot", "reminder_start", "appt_halbzeit", "termin_morgen"];

/**
 * Persönliche Nachricht am Termintag morgens (Ole, 20.12.2026, lib/termin-zusage.ts): „Guten Morgen Herr Müller, hier ist
 * Thomas Schmidt. Bis später um 11 Uhr, ich freue mich auf unser Gespräch.“ Um 8:30 Uhr (Termine vor 10 Uhr: 7:30 Uhr,
 * spätestens 75 Minuten vor Beginn, sonst entfällt sie), nur per WhatsApp (Vorlage termin_morgen, im offenen Fenster
 * Freitext), kein SMS- oder Mail-Ersatz. Nicht bei abgesagten bzw. verschobenen Terminen, nicht nach einer Termin-Nachricht
 * in den letzten 2 Stunden, nicht bei am Termintag gebuchten Terminen. Einmal je Termin (Appointment.morgenNachrichtAt,
 * vor dem Versand beansprucht). Splittest termin_morgen (b = keine Nachricht), zugeteilt nur, wenn sie gehen kann.
 */
export async function runMorgenNachricht(now = new Date()): Promise<ReminderResult & { ohneVorlage: number; ohneNachricht: number }> {
  const due = await prisma.appointment.findMany({
    where: {
      status: "booked",
      morgenNachrichtAt: null,
      rescheduleRequestedAt: null,
      conversationId: { not: null },
      customer: { dormantSince: null },
      startsAt: { gt: new Date(now.getTime() + MORGEN.abstandVorBeginnMs), lte: new Date(now.getTime() + 16 * 3600_000) },
      ...nichtAngehalten(["morgen"]),
    },
    select: { ...terminSelect, morgenNachrichtAt: true },
    orderBy: { startsAt: "asc" },
    take: 200,
  });
  const result = { candidates: due.length, sent: 0, errors: [] as string[], ohneVorlage: 0, ohneNachricht: 0 };
  for (const appt of due) {
    if (morgenFaellig(appt, now, null) !== "senden") continue;
    // Letzte Termin-Nachricht im Chat (bzw. Erinnerung laut Termin) in den letzten 2 Stunden: noch warten
    const seit = new Date(now.getTime() - MORGEN.sperreMs);
    const letzte = await prisma.message.findFirst({
      where: { conversationId: appt.conversationId!, direction: "outbound", purpose: { in: TERMIN_NACHRICHT_ZWECKE }, createdAt: { gte: seit } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    const zuletzt = [letzte?.createdAt, appt.reminderSentAt].filter((d): d is Date => !!d).sort((x, y) => y.getTime() - x.getTime())[0] ?? null;
    if (morgenFaellig(appt, now, zuletzt) !== "senden") continue;
    const k = await erinnerungsKontext(appt);
    if (!k || k.optedOut) {
      await prisma.appointment.updateMany({ where: { id: appt.id, morgenNachrichtAt: null }, data: { morgenNachrichtAt: now } });
      continue;
    }
    // Kann sie gehen? Fenster offen oder Vorlage freigegeben; sonst ohne Zuteilung erledigt (kein Ersatz)
    const fenster = await prisma.conversation.findUnique({ where: { id: appt.conversationId! }, select: { windowExpiresAt: true } });
    const offen = !!fenster?.windowExpiresAt && fenster.windowExpiresAt.getTime() > now.getTime();
    if (!offen && !(await pickTemplate(appt.customerId, "termin_morgen", k.who.kontakt).catch(() => null))) {
      await prisma.appointment.updateMany({ where: { id: appt.id, morgenNachrichtAt: null }, data: { morgenNachrichtAt: now } });
      result.ohneVorlage++;
      continue;
    }
    // Beanspruchen (nie doppelt, auch bei parallelen Läufen)
    const claimed = await prisma.appointment.updateMany({ where: { id: appt.id, morgenNachrichtAt: null }, data: { morgenNachrichtAt: now } });
    if (!claimed.count) continue;
    if (appt.leadId) {
      const { variante } = await import("@/lib/experimente");
      if ((await variante("termin_morgen", appt.leadId)) === "b") {
        result.ohneNachricht++;
        continue;
      }
    }
    const voll = k.who.advisor || k.person.nom;
    try {
      await sendWhatsAppNotice({
        customerId: appt.customerId,
        to: k.conv.contactPhone,
        purpose: "termin_morgen",
        params: [firstNameOf(k.conv.contactName), uhrKurz(appt.startsAt)],
        text: morgenText(k.an, k.hi, { beraterVoll: voll, startsAt: appt.startsAt, now }),
        berater: k.who,
        leadId: appt.leadId,
        contactName: k.conv.contactName,
        anrede: k.who.kontakt,
        textButtons: [],
      });
      result.sent++;
    } catch (err) {
      if (err instanceof NoTemplateError) result.ohneVorlage++;
      else if (!(err instanceof WhatsAppKeinLeadError)) result.errors.push(`${appt.id} (Morgen): ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return result;
}
