// Ersatzkette für Termin-Nachrichten, reiner Teil (Ole, 19.12.2026, Fall Barg). Datenbank-Teil: lib/termin-ersatz-server.ts.
// Getestet in tests/unit/termin-ersatz.test.ts.
//
// Geht eine Termin-Nachricht per WhatsApp nicht (kein WhatsApp für die Nummer, Sendefehler, Vorlage fehlt, Meta 131049,
// kein Chat bzw. kein verbundenes Konto, außerhalb des Fensters ohne Vorlage), springt der Ersatz an:
//   - E-Mail, wenn eine Adresse da ist. Bestätigung und Verschiebung gehen ohnehin per Mail (Einladung bzw. Kalender), die
//     Vortags-Mail läuft immer mit; neu sind die Mails „1 Stunde vorher“, „15 Minuten vorher“ und „wartet im Videoraum“.
//   - SMS (seven.io) nur am Kalendertag des Termins (Europe/Berlin), Ole 19.12.2026 wegen der Kosten: 1 Stunde, 15 Minuten,
//     „wartet im Videoraum“ sowie Bestätigung bzw. Verschiebung, wenn sie am Termintag rausgehen. Vortag: nur E-Mail.
// Als erledigt gilt die Nachricht, sobald ein Kanal zugestellt hat; ein Eintrag je Termin, Nachricht und Zeit (TerminErsatz).
// SMS-Texte kurz, nur zum Termin, ohne Werbung, Sie- und Du-Fassung, ohne Gedankenstriche.

import { a, type Ansprache } from "@/lib/ansprache";
import { ohneGedankenstriche } from "@/lib/gedankenstriche";
import { angebotErsatzSatz } from "@/lib/termin-zusage";

// nicht_erreicht (Ole, 19.12.2026, lib/termin-strecke-server.ts): Telefontermin, Berater hat gerade vergeblich angerufen
export type ErsatzArt = "bestaetigung" | "verschiebung" | "vortag" | "stunde" | "gleich" | "wartet" | "nicht_erreicht";

/** Bezeichnung im Verlauf. */
export const ERSATZ_LABEL: Record<ErsatzArt, string> = {
  bestaetigung: "Terminbestätigung",
  verschiebung: "Terminverschiebung",
  vortag: "Erinnerung am Vortag",
  stunde: "Erinnerung 1 Stunde vorher",
  gleich: "Erinnerung 15 Minuten vorher",
  wartet: "Nachricht „wartet im Videoraum“",
  nicht_erreicht: "Nachricht „gerade angerufen“",
};

/** Vom Vermittler übersprungene Erinnerung (Appointment.erinnerungenUebersprungen, Paket P6) je Art. */
export const UEBERSPRUNGEN_KEY: Partial<Record<ErsatzArt, string>> = { vortag: "vortag", stunde: "stunde", gleich: "gleich" };

/** Arten, für die der Ersatz eine eigene E-Mail schickt (die übrigen haben ihre Mail schon). */
export const ERSATZ_MAIL_ARTEN: ReadonlySet<ErsatzArt> = new Set(["stunde", "gleich", "wartet"]);

/** WhatsApp-Zweck (Message.purpose) einer Termin-Nachricht → Art. „reminder“ ist Vortag bzw. Rückfall der 1-h-Erinnerung. */
export function ersatzArtVonZweck(purpose: string | null | undefined, o: { gesendetAt: Date; startsAt: Date }): ErsatzArt | null {
  switch (purpose) {
    case "booking_confirmation":
      return "bestaetigung";
    case "reschedule":
      return "verschiebung";
    case "reminder_soon":
    case "reminder_soon_angebot":
      return "stunde";
    case "reminder_angebot":
      return "vortag";
    case "reminder_start":
      return "gleich";
    case "appt_waiting":
      return "wartet";
    case "termin_nicht_erreicht":
      return "nicht_erreicht";
    case "reminder":
      return o.startsAt.getTime() - o.gesendetAt.getTime() <= 2 * 3600_000 ? "stunde" : "vortag";
    default:
      return null;
  }
}

/** Zwecke, deren Zustellfehler den Ersatz auslösen. */
export const ERSATZ_ZWECKE: ReadonlySet<string> = new Set(["booking_confirmation", "reschedule", "reminder", "reminder_soon", "reminder_start", "appt_waiting", "termin_nicht_erreicht", "reminder_angebot", "reminder_soon_angebot"]);

const TZ = "Europe/Berlin";
const berlinTag = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** Geht die Nachricht am Kalendertag des Termins (Berlin) raus? */
export function amTermintag(startsAt: Date, now: Date): boolean {
  return berlinTag(startsAt) === berlinTag(now);
}

export type ErsatzPlan = { mail: "senden" | "einladung" | "vorhanden" | "keine"; sms: boolean };

/**
 * Welche Kanäle der Ersatz nutzt (rein). mail: „senden“ = eigene Ersatz-Mail, „einladung“ = Bestätigungs-Mail (Einladung,
 * falls noch nicht raus), „vorhanden“ = Mail läuft schon anderswo (Vortags-Mail, Verschiebung über den Kalender).
 * sms: nur am Termintag.
 */
export function ersatzPlan(art: ErsatzArt, o: { startsAt: Date; now: Date }): ErsatzPlan {
  // „Gerade angerufen“: keine E-Mail (kommt zu spät), nur SMS
  const mail = art === "nicht_erreicht" ? "keine" : ERSATZ_MAIL_ARTEN.has(art) ? "senden" : art === "bestaetigung" ? "einladung" : "vorhanden";
  const sms = art === "wartet" || art === "nicht_erreicht" || amTermintag(o.startsAt, o.now);
  return { mail, sms };
}

/**
 * Warum WhatsApp nicht ging (aus dem Fehler beim Senden). null = kein Ersatz (kein Kontakt aus der Pipeline bzw. vom
 * Vermittler übersprungen). „abgemeldet“ (STOPP): nur E-Mail, keine SMS.
 */
export function ersatzGrund(err: unknown): string | null {
  const name = err instanceof Error ? (err.name !== "Error" ? err.name : err.constructor.name) : "";
  const msg = err instanceof Error ? err.message : String(err);
  if (name === "WhatsAppKeinLeadError" || name === "UebersprungenError") return null;
  if (name === "WhatsAppOptOutError") return "abgemeldet";
  if (name === "WhatsAppUnavailableError") return "kein_whatsapp";
  if (name === "WhatsAppNoConsentError") return "keine_einwilligung";
  if (name === "NoTemplateError" || /Keine freigegebene WhatsApp-Vorlage/.test(msg)) return "vorlage";
  if (/Kein verbundenes WhatsApp-Konto/.test(msg)) return "kein_konto";
  return "fehler";
}

/** Grund für den Verlauf. */
export const GRUND_TEXT: Record<string, string> = {
  kein_whatsapp: "kein WhatsApp für diese Nummer",
  keine_einwilligung: "keine Einwilligung für WhatsApp",
  abgemeldet: "von WhatsApp abgemeldet",
  vorlage: "keine freigegebene WhatsApp-Vorlage",
  kein_konto: "WhatsApp nicht verbunden",
  kein_chat: "kein WhatsApp-Chat",
  zustellung: "WhatsApp nicht zustellbar",
  fehler: "Sendefehler",
};

/** „11:00 Uhr“ (Berlin). */
export function uhrzeit(d: Date): string {
  return `${new Intl.DateTimeFormat("de-DE", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d)} Uhr`;
}

/** „heute, 19.12., um 11:00 Uhr“ bzw. am anderen Tag „Montag, 21.12., um 11:00 Uhr“. */
export function smsWannText(d: Date, now: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("de-DE", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${amTermintag(d, now) ? "heute" : p.weekday}, ${p.day}.${p.month}., um ${uhrzeit(d)}`;
}

export type ErsatzSmsInput = {
  art: ErsatzArt;
  an: Ansprache;
  /** Vermittler im Nominativ bzw. Dativ (vermittlerName): „Herr Barg“ / „Herrn Barg“, Du „Ole“ */
  person: { nom: string; dat: string };
  startsAt: Date;
  now: Date;
  mode: string;
  meetUrl?: string | null;
  ort?: string | null;
  /** Verwalten-Seite (/book/manage/<token>) zum Verschieben */
  manageUrl?: string | null;
  /** Anrufnummer des Beraters (nicht_erreicht: zum Zurückrufen) */
  anrufnummer?: string | null;
  /** Angaben vollständig (Ole, 20.12.2026, lib/termin-zusage-server.ts angebotFuerErinnerung): Vortag und 1 Stunde nennen das Angebot */
  angebot?: boolean;
};

/** SMS-Text der Ersatzkette (rein): Zeit, wer, Zugang (Videolink bzw. „ruft Sie an“), Link zum Verschieben. */
export function ersatzSmsText(o: ErsatzSmsInput): string {
  const an = o.an;
  const video = o.mode === "video" && o.meetUrl ? o.meetUrl : null;
  const uhr = uhrzeit(o.startsAt);
  const wann = smsWannText(o.startsAt, o.now);
  const art = o.mode === "video" ? "per Video" : o.mode === "onsite" ? "vor Ort" : "per Telefon";
  const zugang = video
    ? `Videoraum: ${video}`
    : o.mode === "onsite"
      ? o.ort?.trim()
        ? `Adresse: ${o.ort.replace(/\s+/g, " ").trim()}`
        : "Vor Ort in der Agentur."
      : `${o.person.nom} ruft ${a(an, "dich", "Sie")} an.`;
  const zugangSatz = /[.!?]$/.test(zugang) ? zugang : `${zugang}.`;
  const verschieben = o.manageUrl ? ` Verschieben: ${o.manageUrl}` : "";
  const dein = a(an, "Dein", "Ihr");
  let t: string;
  switch (o.art) {
    case "bestaetigung":
      t = `${dein} Termin mit ${o.person.dat} ist bestätigt: ${wann} ${art}. ${zugangSatz}${verschieben}`;
      break;
    case "verschiebung":
      t = `${dein} Termin mit ${o.person.dat} wurde verschoben. Neue Zeit: ${wann} ${art}. ${zugangSatz}${verschieben}`;
      break;
    case "vortag":
      t = `Erinnerung: ${dein} Termin mit ${o.person.dat} ist ${wann} ${art}. ${o.angebot ? `${angebotErsatzSatz(an, "vortag", o.person.nom)} ` : ""}${zugangSatz}${verschieben}`;
      break;
    case "stunde":
      // Bei weniger als 2 Std. Vorlauf kommt sie 30 Minuten vorher (Ole, 19.12.2026)
      t = `${o.startsAt.getTime() - o.now.getTime() <= 45 * 60_000 ? "In 30 Minuten" : "In einer Stunde"}, um ${uhr}, ist ${a(an, "dein", "Ihr")} Termin mit ${o.person.dat} ${art}. ${o.angebot ? `${angebotErsatzSatz(an, "stunde", o.person.nom)} ` : ""}${zugangSatz}${verschieben}`;
      break;
    case "nicht_erreicht":
      t = `${o.person.nom} hat ${a(an, "dich", "Sie")} gerade angerufen. Passt es gerade nicht? ${
        o.anrufnummer ? a(an, `Ruf gern zurück: ${o.anrufnummer}.`, `Rufen Sie gern zurück: ${o.anrufnummer}.`) : `${o.person.nom} versucht es gleich noch einmal.`
      }${o.manageUrl ? ` Neuer Termin: ${o.manageUrl}` : ""}`;
      break;
    case "gleich":
      t = video
        ? `Gleich geht es los: ${o.person.nom} wartet um ${uhr} im Videoraum auf ${a(an, "dich", "Sie")}: ${video}.${verschieben}`
        : o.mode === "onsite"
          ? `Gleich geht es los: ${a(an, "dein", "Ihr")} Termin mit ${o.person.dat} um ${uhr} vor Ort. ${zugangSatz}${verschieben}`
          : `Gleich geht es los: ${o.person.nom} ruft ${a(an, "dich", "Sie")} um ${uhr} an.${verschieben}`;
      break;
    case "wartet":
      t = video
        ? `${o.person.nom} wartet schon im Videoraum auf ${a(an, "dich", "Sie")}: ${video}`
        : `${o.person.nom} wartet auf ${a(an, "dich", "Sie")}, ${a(an, "dein", "Ihr")} Termin war um ${uhr}.${verschieben}`;
      break;
  }
  return ohneGedankenstriche(t.replace(/\s{2,}/g, " ").trim());
}

/** Für den Verlauf: ohne persönliche Links. */
export function ersatzSmsFuerVerlauf(text: string): string {
  return text.replace(/https?:\/\/\S+?(?=[.,]?(\s|$))/g, "(Link)");
}

/** Hat seven.io wegen fehlenden Guthabens abgelehnt? (Rückgabecode 500 „zu wenig Guthaben“) */
export function smsGuthabenLeer(r: { status: string; code?: string | null; error?: string | null }): boolean {
  if (r.status !== "failed") return false;
  return r.code === "500" || /guthaben|credit|balance/i.test(r.error ?? "");
}

/** Kanäle für die Buchungs-Erfolgsseite: „per WhatsApp und E-Mail“, „per E-Mail und SMS“ … (rein). */
export function kanaeleText(k: { whatsapp: boolean; email: boolean; sms: boolean }): string | null {
  const l = [k.whatsapp ? "WhatsApp" : null, k.email ? "E-Mail" : null, k.sms ? "SMS" : null].filter((x): x is string => !!x);
  if (!l.length) return null;
  return `per ${l.length === 1 ? l[0] : `${l.slice(0, -1).join(", ")} und ${l[l.length - 1]}`}`;
}

/**
 * Satz zur Bestätigung auf der Buchungs-Erfolgsseite (rein): nennt die Kanäle, die wirklich gehen, und bei abweichender
 * Handynummer die Nummer („Die Bestätigung geht an +49 176 …“). kurz: Fassung b des Splittests wa_weiter_knopf.
 */
export function bestaetigungSatz(
  an: Ansprache,
  o: { mode: string; ort?: string | null; kanaele: { whatsapp: boolean; email: boolean; sms: boolean }; nummer?: string | null; kurz?: boolean },
): string {
  const per = kanaeleText(o.kanaele);
  const adresse = o.mode === "onsite" && o.ort ? `Adresse: ${o.ort}. ` : "";
  const anruf = o.mode === "phone" ? a(an, "Wir rufen dich an. ", "Wir rufen Sie an. ") : "";
  const anrufLang = o.mode === "phone" ? a(an, "Wir rufen dich zur vereinbarten Zeit an. ", "Wir rufen Sie zur vereinbarten Zeit an. ") : "";
  const kanal = o.kanaele.whatsapp ? "WhatsApp" : "SMS";
  const nummer = o.nummer && (o.kanaele.whatsapp || o.kanaele.sms) ? ` ${a(an, `Die ${kanal} geht an deine Nummer`, `Die ${kanal} geht an Ihre Nummer`)} ${o.nummer}.` : "";
  if (!per) return `${adresse}${o.kurz ? anruf : anrufLang}`.trim();
  if (o.kurz) {
    const was = o.mode === "video" ? "Bestätigung und Link zum Videocall kommen" : "Bestätigung kommt";
    return `${adresse}${anruf}${was} ${per}.${nummer}`.trim();
  }
  const was =
    o.mode === "video"
      ? a(an, `Die Bestätigung mit dem Link zum Videocall bekommst du ${per}.`, `Die Bestätigung mit dem Link zum Videocall bekommen Sie ${per}.`)
      : a(an, `Die Bestätigung bekommst du ${per}.`, `Die Bestätigung bekommen Sie ${per}.`);
  return `${adresse}${anrufLang}${was}${nummer}`.trim();
}
