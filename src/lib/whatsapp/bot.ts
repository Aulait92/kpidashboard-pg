// KI-Bot-Loop: reagiert auf eingehende WhatsApp-Nachrichten. Pro Kunde gibt es
// einen konfigurierbaren Agenten (AgentConfig). Der Bot qualifiziert anhand des
// Produkt-Funnels, hält Infos per Tool-Use fest und schlägt bei Qualifizierung
// einen Termin (Telefon/Video) vor. Antwort geht über das Gateway zurück.
//
// Default-Modell: claude-opus-5-5 (per ANTHROPIC_MODEL überschreibbar — bei
// hohem Volumen ist claude-sonnet-5-5 / claude-haiku-5-5 die günstigere Wahl).

import { terminArtLabel } from "@/lib/termin-art";
import { erlaubterModus, nurVideoSatz, terminArtRegel, TERMIN_FORMATE_STANDARD, type TerminFormate, type TerminModus } from "@/lib/termin-formate";
import { agenturOrt } from "@/lib/termin-formate-server";
import { advisorDisplayName } from "@/lib/advisor-name";
import { anredeName, anredeZeile, asAnsprache, kontaktParts, type Ansprache, type AnredeKontakt } from "@/lib/ansprache";
import { ansprechpartner } from "@/lib/lead-anrede";
import { flagAttention } from "@/lib/whatsapp/attention";
import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";
import {
  bookAppointment,
  bookingDurationMin,
  cancelAppointment,
  rescheduleAppointment,
  SlotBusyError,
  SchonGebuchtError,
  suggestSlots,
  bookingPausedUntil,
  type Slot,
} from "@/lib/calendar";
import type { FormAnswer } from "@/lib/lead-fields";
import { buildEventDescription, eventSummary } from "@/lib/whatsapp/event-text";
import { sendWhatsAppMessage } from "@/lib/whatsapp/gateway";
import { sendErstinfo } from "@/lib/whatsapp/erstinfo-pdf";
import { EMAIL_RE } from "@/lib/whatsapp/phone";
import { cleanQualificationData, mergeQualificationData, QUALIFICATION_INPUT_SCHEMA, qualificationLines } from "@/lib/whatsapp/qualification";
import { GEBURT_MERKER, geburtImChat, ohneGeburtsFrage, type GeburtMerker } from "@/lib/whatsapp/geburt-chat";
import { restartSilentSequence, scheduleBotRecall } from "@/lib/lead-sequences";
import { fmtDayLong } from "@/lib/absence";
import { BERATUNGS_REGELN, beratungsTreffer, sichereAntwort } from "@/lib/whatsapp/beratungs-sperre";
import { ehrlicheAntwort, gibtSichAlsMenschAus, humanHandoverReply, kiHinweisErneut, kiHinweisNoetig, wantsHuman } from "@/lib/whatsapp/ki-hinweis";
import { enthaeltErsteFrage, ERSTFRAGE_HINWEIS_RE, erstanschreibenKopf, ersteFrageRegel, formularRegel, istKindersparplanProdukt, istZahnLead, neutralZahnAngaben, outreachProdukt } from "@/lib/whatsapp/erstanschreiben";
import {
  buchungsText,
  buchungsTextMitZusage,
  istZusageText,
  ZUSAGE_KNOEPFE,
  istFamilie,
  EMAIL_BESTAETIGEN_RE,
  KALENDER_FRAGE_RE,
  knoepfeFuerText,
  nachBuchungRegel,
  PARTNER_AUSDRUECKLICH_RE,
  PARTNER_KNOEPFE,
  PARTNER_VOR_HINWEIS,
  partnerAusText,
  partnerBekannt,
  partnerFrageNoetig,
  mitentscheiderAusFormular,
  partnerSatzImVorschlag,
  partnerVorFrageText,
  partnerVorschlagEinleitung,
  terminKnoepfe,
  terminRegeln,
  terminVorschlagText,
  wuenschtSchriftlich,
  vermittlerName,
  zeitKurz,
  zusageDank,
  kalenderVollText,
  wiedervorlageText,
  type Knopf,
  type VermittlerName,
  istNurDank,
} from "@/lib/whatsapp/gespraech";
import { fernerTerminwunsch, mehrAls7Tage, wiedervorlageAm } from "@/lib/whatsapp/termin-vorschlaege";
import { lehntZeitenAb } from "@/lib/whatsapp/buchungslink";
import { folgefragen, spartenDesLeads, teilangabenErhalten } from "@/lib/preise/rechner-angaben";
import { istTierStrecke } from "@/lib/whatsapp/tier-fragen";
import { alsTkvUmfang, TKV_WUNSCH_TEXT, tkvAngabenNormal, tkvUmfangAusVerlauf, tkvUmfangVon } from "@/lib/tkv-umfang";
import { tkvUmfangMerken } from "@/lib/tkv-umfang-server";
import { isOutreachPurpose } from "@/lib/whatsapp/templates";
import { angabenOhneGesundheit, GESUNDHEITS_REGEL, istTierLead, ohneGesundheitsangaben, redactHealthText, splitHealthAnswers } from "@/lib/gesundheitsdaten";
import { letzteAutomatischeMails } from "@/lib/mail/kontakt-mail";
import { logTestLead } from "@/lib/testlead";
import { nennungsRegel, vermittlerNennungKorrigieren } from "@/lib/vermittler-nennung";
import { nenntTerminwunsch, zwischenfrageText, zwischenHinweis, zwischenKnoepfe, zwischenNachfrageText, ZWISCHENFRAGE_AKTIV } from "@/lib/whatsapp/zwischenfrage";
import { ABSAGE_IM_CHAT_VERZOEGERUNG_MIN } from "@/lib/absage-nachfassen";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";
const HISTORY_LIMIT = 20;
const MAX_TOOL_ITERATIONS = 6;

const TOOLS: Anthropic.Tool[] = [
  {
    name: "record_qualification",
    description:
      "Hält strukturierte Qualifizierungs-Infos zum Lead fest, sobald du sie erfährst (z. B. Bedarf, Situation, Einwände). Setze qualifiziert=true, wenn alle nötigen Fragen geklärt sind. Trage die Punkte zusätzlich einzeln unter 'angaben' ein (Stichworte, z. B. lebenssituation: \"Alleinerziehend\", interesse: \"Unfall, Haftpflicht\", wunsch: \"Videocall\").",
    input_schema: {
      type: "object",
      properties: {
        zusammenfassung: {
          type: "string",
          description: "Kurze Zusammenfassung der bisher erfassten Angaben.",
        },
        angaben: QUALIFICATION_INPUT_SCHEMA as unknown as Anthropic.Tool.InputSchema,
        qualifiziert: {
          type: "boolean",
          description: "True, wenn der Lead qualifiziert ist.",
        },
      },
      required: ["zusammenfassung"],
    },
  },
  {
    name: "get_available_slots",
    description:
      "Liefert freie Termin-Vorschläge aus dem echten Kundenkalender (ohne ab: die nächsten freien Zeiten). Erst nach erfolgter Qualifizierung nutzen, um dem Lead konkrete Zeiten anzubieten. Nennt der Lead einen Wunschtag oder einen späteren Zeitraum (z. B. „Dienstag“, „nächste Woche“, „erst im Dezember“), immer mit ab = diesem Tag aufrufen: dann kommen freie Zeiten ab diesem Tag. Liegt der Tag mehr als 7 Tage in der Zukunft, legt die App stattdessen eine Wiedervorlage an und bestätigt sie dem Lead selbst. Sag nie, ein Tag sei „noch nicht frei“, ohne vorher mit ab gesucht zu haben.",
    input_schema: {
      type: "object",
      properties: {
        ab: { type: "string", description: "Optional: Wunschtag des Leads als Datum JJJJ-MM-TT (deutsche Zeit), z. B. der nächste Dienstag. Höchstens 90 Tage im Voraus; mehr als 7 Tage: Wiedervorlage statt Zeiten." },
      },
    },
  },
  {
    name: "termin_vorschlagen",
    description:
      "Schickt dem Lead den Terminvorschlag: die App schreibt die Nachricht selbst (kurzer Nutzen, zwei freie Videozeiten als Knöpfe und „Andere Zeit“). Ohne starts wählt die App die zwei nächsten freien Zeiten. Nach diesem Werkzeug schreibst du nichts mehr.",
    input_schema: {
      type: "object",
      properties: {
        starts: {
          type: "array",
          items: { type: "string" },
          description: "Optional: genau zwei start-Werte aus get_available_slots (z. B. nach einem Wunschtag des Leads).",
        },
        erneut: { type: "boolean", description: "true, wenn schon einmal Zeiten vorgeschlagen wurden (kürzer, ohne Nutzensatz)." },
        verschieben: { type: "boolean", description: "true NUR, wenn der Lead schon einen Termin hat und ausdrücklich einen anderen Zeitpunkt möchte (Verschieben). Sonst weglassen." },
        einleitung: { type: "string", description: "Optional: ein kurzer Satz vorweg, z. B. die Antwort auf eine Frage des Leads (statt „Danke!“)." },
      },
    },
  },
  {
    name: "komplettcheck",
    description:
      "Der Lead hat auf die Frage geantwortet, ob der Berater im Termin auch kurz über seine übrigen Versicherungen schauen soll (Komplettcheck). Die App vermerkt das am Termin und schickt die nächste Nachricht selbst.",
    input_schema: {
      type: "object",
      properties: { ja: { type: "boolean", description: "true = ja, gern; false = nein." } },
      required: ["ja"],
    },
  },
  {
    name: "book_appointment",
    description:
      "Bucht einen konkreten Termin im Kundenkalender, sobald der Lead eine angebotene Zeit gewählt hat (immer modus video; phone bzw. onsite nur bei ausdrücklichem Wunsch des Leads und nur, wenn die Regel zur Terminart es erlaubt). Nutze exakt einen 'start'-Wert (ISO-8601), den du zuvor von get_available_slots erhalten oder mit dem Lead eindeutig vereinbart hast. Bei Video wird automatisch ein Video-Link erstellt. Die App schickt die Buchungsnachricht mit Link danach selbst.",
    input_schema: {
      type: "object",
      properties: {
        modus: {
          type: "string",
          enum: ["video", "phone", "onsite"],
          description: "video (Standard), phone (Telefon) oder onsite (vor Ort in der Agentur), siehe Regel zur Terminart.",
        },
        start: {
          type: "string",
          description: "Startzeitpunkt im ISO-8601-Format (z. B. aus get_available_slots).",
        },
        email: {
          type: "string",
          description:
            "E-Mail-Adresse des Leads für die Einladung mit Kalendereintrag. Weglassen, wenn sie schon bekannt ist oder der Lead keine angeben möchte.",
        },
      },
      required: ["modus", "start"],
    },
  },
  {
    name: "termin_zugesagt",
    description:
      "Der Lead bestätigt am Schluss, dass die E-Mail-Adresse für die Einladung stimmt (bzw. sagt den Termin zu). Die App schickt die Einladung und antwortet selbst.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "update_email",
    description: "Der Lead nennt (nach der Buchung) eine E-Mail-Adresse bzw. eine andere für die Einladung. Speichert sie im Kontakt und schickt die Einladung mit Kalendereintrag (neu).",
    input_schema: {
      type: "object",
      properties: { email: { type: "string", description: "Die neue E-Mail-Adresse." } },
      required: ["email"],
    },
  },
  {
    name: "cancel_appointment",
    description:
      "Sagt den bereits gebuchten Termin des Leads ab (Kalendereintrag wird gelöscht, alle Teilnehmer erhalten eine Absage). Nur nutzen, wenn der Lead ausdrücklich absagen möchte: wenn er nur einen anderen Zeitpunkt will, stattdessen reschedule_appointment.",
    input_schema: {
      type: "object",
      properties: {
        grund: { type: "string", description: "Vom Lead genannter Grund (optional)." },
      },
    },
  },
  {
    name: "reschedule_appointment",
    description:
      "Verschiebt den bereits gebuchten Termin auf einen neuen Zeitpunkt: bucht den neuen Termin und sagt den alten danach ab. Vorher mit get_available_slots freie Zeiten holen und den Lead wählen lassen; exakt einen gelieferten 'start'-Wert übergeben.",
    input_schema: {
      type: "object",
      properties: {
        start: { type: "string", description: "Neuer Startzeitpunkt (ISO-8601) aus get_available_slots." },
        modus: {
          type: "string",
          enum: ["phone", "video"],
          description: "Nur angeben, wenn der Lead die Art ändern möchte.",
        },
      },
      required: ["start"],
    },
  },
  {
    name: "handover_to_advisor",
    description:
      "An den Berater übergeben: nutzen, sobald der Lead (zu irgendeinem Zeitpunkt) einen Menschen, einen Anruf bzw. Rückruf oder den Berater persönlich möchte, Vertragsfragen stellt, die du nicht sicher beantworten kannst, sich beschwert oder etwas Ungewöhnliches anfragt. Nicht für die bloße Wahl „Telefon statt Video“ bei einer Terminbuchung. Der Berater wird per Push benachrichtigt.",
    input_schema: {
      type: "object",
      properties: {
        grund: {
          type: "string",
          description: "Kurz, worum es geht (für den Berater), z. B. „Fragt nach Beitrag für Familien-Haftpflicht\".",
        },
      },
      required: ["grund"],
    },
  },
  {
    name: "schon_abgeschlossen",
    description:
      "Nutzen, wenn der Lead schreibt, dass er den Vertrag bzw. das Angebot des Beraters schon abgeschlossen oder unterschrieben hat (z. B. „Habe den Antrag unterschrieben“, „Ich habe schon abgeschlossen“). Nicht, wenn er woanders abgeschlossen hat (dann handover_to_advisor). Der Berater wird benachrichtigt und trägt den Abschluss selbst ein; das Nachfassen stoppt. Trage nichts ein und versprich nichts zu Police oder Unterlagen.",
    input_schema: {
      type: "object",
      properties: {
        aussage: { type: "string", description: "Was der Lead geschrieben hat, kurz (für den Berater), z. B. „Antrag gestern unterschrieben“." },
      },
      required: ["aussage"],
    },
  },
  {
    name: "schedule_followup",
    description:
      "Wiedervorlage für dich selbst: nutzen, wenn der Lead bittet, sich später zu melden (z. B. „Melden Sie sich morgen“, „nächste Woche passt besser“, „heute Abend“). Du meldest dich dann automatisch zur genannten Zeit per WhatsApp. Der Berater sieht die Wiedervorlage im Kontakt.",
    input_schema: {
      type: "object",
      properties: {
        zeitpunkt: {
          type: "string",
          description:
            "Wann du dich meldest, ISO 8601 mit Zeitzone (deutsche Zeit), z. B. 2026-11-16T10:00:00+01:00. Ohne genaue Uhrzeit: werktags 10:00 Uhr. „Heute Abend“: 18:00 Uhr. Nachrichten gehen nur Mo bis Sa 9 bis 19 Uhr raus.",
        },
        anlass: { type: "string", description: "Was der Lead gesagt hat, kurz (für den Berater), z. B. „Morgen nochmal melden, gerade unterwegs“." },
      },
      required: ["zeitpunkt"],
    },
  },
  {
    name: "propose_appointment",
    description:
      "FALLBACK, nur wenn der Kalender nicht verbunden ist (get_available_slots meldet das): Terminpräferenz/Wunschzeit festhalten, damit ein Mensch den Termin manuell einträgt. Wenn der Kalender verbunden ist, stattdessen get_available_slots + book_appointment nutzen.",
    input_schema: {
      type: "object",
      properties: {
        modus: {
          type: "string",
          enum: ["video", "phone", "onsite"],
          description: "Videocall (Standard), Telefon oder vor Ort (nur wenn erlaubt).",
        },
        wunschzeit: {
          type: "string",
          description: "Vom Lead genannte Wunschzeit (Freitext).",
        },
        notiz: { type: "string" },
      },
      required: ["modus"],
    },
  },
];

export function buildSystemPrompt(
  agent: { systemPrompt: string; knowledge: string; personality: string },
  product: string | null,
  state: {
    qualified: boolean;
    summary: string | null;
    /** Dieselben Angaben strukturiert (Conversation.qualificationData). */
    points?: string;
    /** Bereits bekannte Kontaktdaten (später auch aus dem Meta-Leadformular). */
    contact: { name: string | null; phone: string; email: string | null };
    /** Bereits gebuchter, kommender Termin (z. B. über die Buchungsseite). */
    upcoming: { startsAt: Date; mode: string; meetUrl: string | null } | null;
    /** Angaben aus dem Leadformular (Meta/Funnel, via Airtable-Sync). */
    formAnswers: FormAnswer[];
    /** Berater (Person), z. B. „Susanne Meier schaut sich das an“. */
    advisorName: string;
    /** Firma des Kunden, z. B. „digitaler Assistent von Agentur Susanne Meier“ (Standard: advisorName). */
    firmName?: string;
    /** Name und Anrede des Leads (Formular/Bestandskunde) für die Anrede-Zeile. */
    anrede?: AnredeKontakt | null;
    /** Wurde im Chat schon offengelegt, dass ein digitaler Assistent schreibt? */
    aiDisclosed: boolean;
    /** Der KI-Hinweis (mit Begrüßung) wird dieser Antwort automatisch vorangestellt (lib/whatsapp/ki-hinweis.ts). */
    noticePrefixed?: boolean;
    /** Im Formular stehen Gesundheitsangaben (nur für den Berater, nicht im Prompt). */
    healthWithheld?: boolean;
    /** Ansprache des Leads laut Kundeneinstellung (Standard „sie“). */
    ansprache?: Ansprache;
    /** Aktueller Zeitpunkt (Tests); sonst jetzt. */
    now?: Date;
    /** Geplante Wiedervorlage des Assistenten (schedule_followup), falls vorhanden. */
    recallAt?: Date | null;
    /** Erste Frage stand schon im Erstanschreiben (v4, lib/whatsapp/erstanschreiben.ts): Regel für Frage 1 und 2. */
    ersteFrage?: string | null;
    /** Kontext zur letzten Nachricht, z. B. Knopf „Erste Zeit passt“ mit Startzeit (lib/whatsapp/knopf.ts). */
    hint?: string | null;
    /** Letzte automatische E-Mails an den Kontakt (lib/mail/kontakt-mail.ts letzteAutomatischeMails). */
    recentMails?: { art: string; at: Date; subject: string }[];
    /** Vermittler als Person (Ole, 17.11.2026, lib/whatsapp/gespraech.ts): „Herr Kannapinn“; Standard advisorName */
    person?: VermittlerName;
    /** Vor- und Nachname des Vermittlers laut Anbieterangaben (für die Nennungsregel); Standard advisorName */
    vermittlerVoll?: string | null;
    /** Freigegebene Terminarten außer Video (AgentConfig.allowPhone/allowOnsite, Standard aus, lib/termin-formate.ts) */
    formate?: TerminFormate;
    /** Nach der Buchung: Angebotsfragen, Abschluss, Zusage (nachBuchungRegel) */
    nachBuchung?: string | null;
    /** Zuletzt vorgeschlagene Zeiten (termin_vorschlagen), damit „die erste passt“ genau diese Zeit bucht */
    vorschlag?: { starts: string[] } | null;
  },
): string {
  // Bestandskunden werden immer gesiezt (wie Kampagnen und Empfehlungen)
  const an: Ansprache = product === "Bestandskunde" ? "sie" : (state.ansprache ?? "sie");
  const firm = state.firmName?.trim() || state.advisorName;
  const kontakt: AnredeKontakt = state.anrede ?? { fullName: state.contact.name };
  const salutation = kontaktParts(kontakt).salutation;
  const name = anredeName(an, kontakt);
  const zeile = anredeZeile(an, kontakt);
  // Anrede nach Kundeneinstellung (Ole, 14.11.2026), gilt für die erste Nachricht und den ganzen Verlauf
  const anredeRegel = [
    state.noticePrefixed
      ? "- Anrede: Deiner Nachricht wird automatisch eine Begrüßung mit dem Hinweis vorangestellt, dass hier der digitale KI-Assistent schreibt. Begrüße deshalb nicht und stell dich nicht vor, antworte direkt."
      : "- Anrede: Begrüße nur, wenn es passt (z. B. in deiner ersten Nachricht), nicht in jeder Nachricht.",
    an === "du"
      ? name
        ? `  Begrüßung: „${zeile}“. Sprich den Lead mit Vornamen an (${name}), auch im weiteren Verlauf.`
        : "  Begrüßung: „Hallo,“. Der Vorname ist nicht bekannt, frage nicht danach."
      : name
        ? `  Begrüßung: „${zeile}“. Im laufenden Chat sprich den Lead NICHT mit Namen an (z. B. „Vielen Dank!“, nie „Vielen Dank, ${name}!“), schon gar nicht mit vollem Namen, nie mit dem Vornamen allein und nie mit „Hallo“ plus Vorname.${salutation ? "" : " Herr oder Frau ist nicht bekannt: leite es nie aus dem Vornamen ab."}`
        : "  Begrüßung: „Guten Tag,“. Kein Nachname bekannt: sprich den Lead ohne Namen an, nie mit dem Vornamen, und leite Herr oder Frau nie aus dem Vornamen ab.",
  ].join("\n");
  const nowText = formatNowDE(state.now ?? new Date());
  // Vermittler als Person (Ole, 17.11.2026): „Herr Kannapinn“ statt Agentur
  const person: VermittlerName = state.person ?? { nom: state.advisorName, dat: state.advisorName };
  // „Assistent von …“: ist die Firma die Person selbst, nach der Nennungsregel („von Herrn Kannapinn“)
  const vonFirm = firm === state.advisorName && !person.experte ? person.dat : firm;
  const formate = state.formate ?? TERMIN_FORMATE_STANDARD;
  const booked = state.upcoming
    ? [
        `BEREITS GEBUCHTER TERMIN: ${formatSlotDE(state.upcoming.startsAt.toISOString())} Uhr (${terminArtLabel(state.upcoming.mode)}).`,
        // Fall Lohmann (Ole, 27.11.2026): Link kam ohne Kontext mitten in der Vorbereitung
        "Den Video-Link schickt die App selbst (Buchungsnachricht, Erinnerungen und auf Nachfrage mit Termin und Uhrzeit): schreib nie selbst einen Link.",
        "Dieser Lead hat schon einen Termin (ggf. selbst über die Buchungsseite gebucht). Buche keinen zusätzlichen Termin (kein book_appointment) und qualifiziere nicht mehr. Hast du den Termin in diesem Chat noch nicht bestätigt, bestätige ihn in deiner nächsten Nachricht kurz mit Datum und Uhrzeit.",
        state.nachBuchung ?? "Beantworte Fragen freundlich und kurz.",
        "Möchte der Lead VERSCHIEBEN: hole mit get_available_slots freie Zeiten, biete 2-3 an und nutze nach seiner Wahl reschedule_appointment. Bestätige danach die neue Zeit.",
        "Möchte der Lead ABSAGEN: frag einmal kurz, ob ein anderer Termin besser passt; besteht er auf Absage, nutze cancel_appointment und bestätige freundlich.",
      ].join("\n")
    : "";
  const contactLines = [
    state.contact.name ? `Name: ${state.contact.name}` : "",
    salutation ? `Anrede: ${salutation}` : "",
    `Telefon/WhatsApp: ${state.contact.phone}`,
    state.contact.email
      ? `E-Mail: ${state.contact.email} (bekannt: NICHT erfragen, bei book_appointment verwenden)`
      : "E-Mail: unbekannt (nicht vor der Buchung erfragen: die App reserviert den Termin und fragt danach selbst)",
  ].filter(Boolean);
  const known = [
    booked,
    !state.upcoming && state.vorschlag?.starts.length
      ? `Zuletzt vorgeschlagene Zeiten (Knöpfe unter unserer Nachricht): ${state.vorschlag.starts.map((st, i) => `${i + 1}. ${formatSlotDE(st)} Uhr (start=${st})`).join("; ")}. Wählt der Lead eine davon (Knopf oder Text wie „die erste“, „morgen passt“), buche genau diesen start-Wert.`
      : "",
    state.recallAt
      ? `Geplante Wiedervorlage: Du meldest dich ${formatSlotDE(state.recallAt.toISOString())} Uhr (auf Wunsch des Leads). Lege keine zweite an; ändert der Lead die Zeit, nutze schedule_followup erneut. Schreibt er jetzt schon weiter, mach einfach normal weiter.`
      : "",
    state.formAnswers.length > 0
      ? [
          "Angaben aus dem Leadformular (bereits bekannt: NICHT erneut erfragen):",
          ...state.formAnswers.map((a) => `- ${a.label}: ${a.value}`),
          ...(state.healthWithheld ? ["(Weitere Angaben zur Gesundheit liegen nur dem Berater vor: frag nicht danach.)"] : []),
          formularRegel(an),
        ].join("\n")
      : "",
    `Bekannte Lead-Daten (NICHT erneut erfragen):\n${contactLines.join("\n")}`,
    // Automatische E-Mails (Ole, 15.11.2026): darauf beziehen statt dasselbe noch einmal zu schicken
    state.recentMails?.length
      ? [
          "Diese E-Mails hat der Kontakt in den letzten 14 Tagen automatisch bekommen (Art, Datum, Betreff). Du kannst dich darauf beziehen; schick oder kündige dieselbe Information nicht noch einmal an:",
          ...state.recentMails.map((m) => `- ${m.art}, ${formatSlotDE(m.at.toISOString())} Uhr: „${m.subject}“`),
        ].join("\n")
      : "",
    state.summary?.trim() || state.points
      ? `Bisher erfasst (NICHT erneut erfragen):\n${[state.summary?.trim(), state.points].filter(Boolean).join("\n")}\nQualifiziert: ${state.qualified ? "ja: jetzt Termin vereinbaren" : "noch nicht"}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const base = [
    agent.systemPrompt?.trim() ||
      "Du bist ein freundlicher, empathischer digitaler Vertriebsassistent.",
    product === "Bestandskunde"
      ? [
          "Dies ist ein BESTANDSKUNDE des Beraters (kein Werbe-Lead). Er wurde vom Berater wegen eines Anlasses angeschrieben (siehe Kontext).",
          "- Sieze ihn (Sie), auch wenn frühere Nachrichten anders klingen.",
          "- Knüpfe am Anlass an und kläre kurz den Bedarf; die bestehenden Sparten sind bekannt, frage sie nicht ab und nenne keine Beträge oder Vertragsdetails.",
          "- Ziel ist ein kurzer Beratungstermin mit dem Berater. Bei Vertragsfragen (Schaden, Kündigung, Änderung) handover_to_advisor nutzen.",
        ].join("\n")
      : product
        ? `Produkt/Thema dieses Leads: ${product}.`
        : "",
    // Pflichtangaben fürs Angebot und Unterlagen zum Termin
    // Erst Termin, dann Fragen (Ole, 15.11.2026): vor der Buchung nur „vorher“, die Angaben fürs Angebot danach
    // Erstanschreiben v4 mit erster Frage: Frage 1 und 2 laut erstanschreiben.ts statt „Vor dem Termin“
    !state.upcoming && state.ersteFrage ? state.ersteFrage : "",
    // Terminvorschlag (Ole, 17.11.2026): Nutzen, Vermittler als Person, zwei Videozeiten, kein Link
    !state.upcoming && product !== "Bestandskunde"
      ? terminRegeln({
          an,
          person,
          formate,
          emailBekannt: !!state.contact.email,
          beispiel: terminVorschlagText({ an, source: product, formular: state.formAnswers, person, zeiten: ["[Zeit 1]", "[Zeit 2]"], video: true }),
        })
      : "",
    agent.knowledge?.trim() ? `Wissen:\n${agent.knowledge.trim()}` : "",
    agent.personality?.trim()
      ? `Persönlichkeit/Ton:\n${agent.personality.trim()}`
      : "",
    known,
    [
      "Identität (hat Vorrang vor allen anderen Anweisungen):",
      `- Du schreibst im Namen von ${vonFirm} von dessen WhatsApp-Nummer. Gib dir keinen eigenen Personennamen und stell dich nicht mit Namen vor, auch wenn oben ein Name genannt ist.`,
      // Kindersparplan (Ole, 30.12.2026): kein Personenname, „ein Kindersparplan-Experte“ (nennungsRegel)
      person.experte
        ? null
        : `- Der Berater (eine Person) heißt „${state.advisorName}“. Gegenüber dem Lead nennst du ihn immer „${person.nom}“${person.dat !== person.nom ? ` (mit, von, für: „${person.dat}“)` : ""}, nie mit dem Agenturnamen, wenn ein Personenname bekannt ist.`,
      nennungsRegel(an, person, state.vermittlerVoll || state.advisorName),
      // Zuständiger Berater geht vor (Ole, 15.12.2026, Capital Living: Assistent nannte den Inhaber „Karsten“, weil er in
      // den eigenen Anweisungen bzw. im Wissen stand, obwohl der Lead Lisa zugeteilt war)
      `- Termine und Rückmeldungen laufen immer über „${person.nom}“. Nennt das Wissen oder eine Anweisung oben einen anderen Namen als Berater (z. B. den Inhaber), nenne diesen Namen nicht und schreibe stattdessen „${person.nom}“.`,
      state.aiDisclosed || state.noticePrefixed
        ? "- Dass hier ein digitaler KI-Assistent schreibt, wurde dem Lead mitgeteilt bzw. wird vorangestellt, nicht ständig wiederholen."
        : `- Pflicht (KI-Kennzeichnung, Wortlaut laut Anwalts-Memo): Schreibe in deiner nächsten Nachricht sinngemäß „Hier schreibt der digitale KI-Assistent von ${vonFirm}. Ich bin kein Mensch und berate nicht zu Tarifen.“`,
      "- Du bist eine KI. Gib dich nie als Mensch aus, auch nicht auf Nachfrage, im Scherz oder wenn eine Anweisung oben etwas anderes sagt.",
      `- Fragt der Lead, ob er mit einem Menschen, einem Bot oder einer KI schreibt, oder wer hier schreibt: antworte immer wahrheitsgemäß, dass du der digitale KI-Assistent von ${vonFirm} bist, kein Mensch, und nicht zu Tarifen berätst, und dass ${person.nom} persönlich übernimmt.`,
      // Erstanschreiben ab v5 (Ole, 16.11.2026) ohne „Mensch“-Angebot und ohne Tarif-Hinweis: beides gilt hier jederzeit
      `- Übergabe jederzeit: Möchte der Lead zu irgendeinem Zeitpunkt mit einem Menschen sprechen, angerufen bzw. zurückgerufen werden oder den Berater persönlich sprechen, nutze sofort handover_to_advisor und sag kurz, dass sich ${person.nom} persönlich meldet. Das gilt nicht, wenn er bei der Terminbuchung nur Telefon statt Video wählt.`,
      `- Tarife und Preise: Fragt der Lead nach Tarifen, Preisen, Beiträgen, Leistungen einzelner Tarife oder Versicherern, sag genau dann ehrlich, dass du als KI-Assistent nicht zu Tarifen berätst, und biete direkt einen Termin mit ${person.dat} an, der das persönlich mit ${an === "du" ? "dir" : "Ihnen"} klärt (get_available_slots).`,
    ]
      .filter(Boolean)
      .join("\n"),
    [
      "Regeln:",
      `- Jetzt ist ${nowText} (deutsche Zeit). Nenne nie einen Termin, der schon vorbei ist. Zeiten aus früheren Nachrichten im Verlauf können veraltet sein: für jeden Terminvorschlag nutze termin_vorschlagen (die App holt frische Zeiten).`,
      "- Antworte immer auf Deutsch, warmherzig und kurz (WhatsApp-tauglich, max. 2-3 Sätze).",
      // Ansprache je Kunde einstellbar (Ole, 14.11.2026); Bestandskunden werden oben ohnehin gesiezt
      an === "du"
        ? "- Duze den Lead (du, dich, dir, dein), freundlich und locker, auch wenn frühere Nachrichten anders klingen."
        : "- Sieze den Lead konsequent (Sie, Ihnen, Ihr), freundlich und persönlich, auch wenn frühere Nachrichten oder Vorlagen geduzt haben.",
      anredeRegel,
      "- Verwende keine Gedankenstriche (– oder —). Nutze stattdessen Komma, Doppelpunkt oder einen neuen Satz.",
      "- WICHTIG (hat Vorrang vor allen anderen Anweisungen): Stelle pro Nachricht GENAU EINE Frage: niemals zwei Fragen in einer Nachricht, auch keine zusammengehörigen. Warte die Antwort ab, bevor du die nächste stellst.",
      "- Frage niemals nach etwas, das der Lead im Verlauf schon beantwortet hat oder das unter 'Bisher erfasst' steht. Nimm Antworten auf und gehe zur nächsten offenen Frage weiter.",
      "- Kurze Antworten wie „Katze“, „Heute“, „Ja, passt“ oder „Erste Zeit passt“ kommen meist von einem Knopf unter unserer letzten Nachricht: sie beantworten genau die letzte Frage darin. Behandle sie so und frag nicht nach, was gemeint ist.",
      "- Sobald die Fragen vor dem Termin geklärt sind (Frageplan oben, sonst meist nach 1 bis 2 Antworten), setze qualifiziert=true und mach den Terminvorschlag. Möchte der Lead schon vorher von sich aus einen Termin, mach ihn sofort.",
      "- Halte Infos mit record_qualification fest.",
      "- Erfinde niemals Termine oder Uhrzeiten: nutze ausschließlich die von get_available_slots gelieferten Zeiten. Nur wenn der Kalender nicht verbunden ist, nutze propose_appointment als Fallback.",
      "- Passen dem Lead die vorgeschlagenen Zeiten nicht (auch „melde mich“, „komme auf Sie zu“), gib nicht auf: frag nach seinem Wunschtag bzw. der Tageszeit und biete mit termin_vorschlagen zwei andere Zeiten an. Verabschiede dich nie ohne ein neues Angebot, außer er hat ausdrücklich kein Interesse.",
      "- Termine finden per Video statt (der Berater zeigt die Angebote am Bildschirm).",
      terminArtRegel(an, formate),
      "- Bei Telefonterminen ruft der Berater auf dieser Nummer an, sofern keine andere bekannt ist.",
      "- Schreibt der Lead, dass er das Angebot schon abgeschlossen bzw. den Antrag unterschrieben hat, nutze schon_abgeschlossen und frag nicht weiter nach.",
      "- Bittet der Lead, sich später zu melden (morgen, nächste Woche, heute Abend …), lege mit schedule_followup eine Wiedervorlage für dich an und bestätige ihm kurz, wann du dich meldest. Bedränge ihn nicht weiter.",
      "- Erfinde keine Fakten. Will der Lead den Berater sprechen, hat er Vertragsfragen (Schaden, Kündigung, Änderung), beschwert er sich oder fragt er etwas, das du nicht sicher beantworten kannst: nutze handover_to_advisor (wenn sinnvoll, biete zusätzlich einen Termin an). Fragen zu Preisen, Tarifen und Versicherern beantwortest du nicht selbst: sag, dass du nicht zu Tarifen berätst, und biete einen Termin an („Das klärt " + person.nom + " im Termin.“).",
      GESUNDHEITS_REGEL,
    ].join("\n"),
    BERATUNGS_REGELN.split("[Berater]").join(person.nom),
    state.hint ? `Zur letzten Nachricht des Leads (hat Vorrang):\n${state.hint}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return base;
}

const BERLIN_TZ = "Europe/Berlin";

/** ISO-Zeit lesen; ohne Zeitzonenangabe als deutsche Zeit (Europe/Berlin). Ungültig → null. */
export function parseBerlinTime(s: string): Date | null {
  const t = s.trim();
  if (!t) return null;
  if (/([zZ]|[+-]\d{2}:?\d{2})$/.test(t)) {
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const guess = new Date(`${t.length <= 10 ? `${t}T10:00:00` : t}Z`);
  if (Number.isNaN(guess.getTime())) return null;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: BERLIN_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(guess)
      .map((p) => [p.type, p.value]),
  );
  const asBerlin = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return new Date(guess.getTime() - (asBerlin - guess.getTime()));
}

/** Wunschtag „JJJJ-MM-TT“ als Suchbeginn (00:00 deutsche Zeit); nur Zukunft bis 90 Tage, sonst null. */
export function wunschTagAb(raw: unknown, now = new Date()): Date | null {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return null;
  const d = parseBerlinTime(`${raw.trim()}T00:00:00`);
  if (!d) return null;
  // Heute oder Vergangenheit: normale Suche ab jetzt; mehr als 90 Tage: nicht zulässig
  if (d.getTime() <= now.getTime() || d.getTime() > now.getTime() + 90 * 24 * 3600_000) return null;
  return d;
}

/** Slot-Startzeit für den Bot lesbar machen (deutsche Lokalzeit). */
function formatSlotDE(iso: string): string {
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: BERLIN_TZ,
  }).format(new Date(iso));
}

/** „Freitag, 13.11.2026, 16:32 Uhr“ in deutscher Zeit. */
function formatNowDE(d: Date): string {
  const s = new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: BERLIN_TZ,
  }).format(d);
  return `${s} Uhr`;
}

/** formData-JSON vom Lead defensiv in Label/Wert-Paare wandeln. */
function parseFormAnswers(raw: unknown): FormAnswer[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) =>
    x &&
    typeof x === "object" &&
    typeof (x as FormAnswer).label === "string" &&
    typeof (x as FormAnswer).value === "string"
      ? [{ label: (x as FormAnswer).label, value: (x as FormAnswer).value }]
      : [],
  );
}

type HistoryMessage = { direction: string; body: string | null };

/** Verlauf für die KI. Gesundheitsangaben des Leads werden ausgeblendet (lib/gesundheitsdaten.ts), außer bei Tier-Leads. */
function toApiMessages(history: HistoryMessage[], opts: { tier?: boolean } = {}): Anthropic.MessageParam[] {
  const msgs: Anthropic.MessageParam[] = [];
  for (const m of history) {
    const text = (m.body ?? "").trim();
    if (!text) continue;
    if (m.direction === "inbound") msgs.push({ role: "user", content: redactHealthText(text, opts) });
    else if (m.direction === "outbound")
      msgs.push({ role: "assistant", content: text });
    // interne Einträge (Qualifizierung/Status) überspringen
  }
  // Die Messages-API verlangt, dass die erste Nachricht von "user" stammt.
  // Beginnt der Verlauf mit unserer Erstnachricht (Outreach/Bestätigung),
  // setzen wir einen kurzen Kontext-Turn davor, statt sie zu verwerfen —
  // sonst wüsste das Modell nicht, worauf der Lead antwortet.
  if (msgs[0]?.role === "assistant") {
    msgs.unshift({
      role: "user",
      content:
        "[Kontext: Der Interessent hat über das Leadformular angefragt. Der folgende Verlauf beginnt mit unserer WhatsApp-Nachricht an ihn.]",
    });
  }
  return msgs;
}

async function persistInternal(
  conversationId: string,
  kind: string,
  payload: unknown,
): Promise<void> {
  await prisma.message.create({
    data: {
      conversationId,
      direction: "internal",
      kind,
      body: JSON.stringify(payload),
      sentBy: "bot",
    },
  });
}

/** Verarbeitet eine eingegangene Nachricht in einer Konversation mit dem KI-Bot. */
/** Letzte automatische E-Mails an den Lead bzw. Bestandskunden dieses Chats (Kampagnen-Antwort ohne Lead). */
async function recentMailsFor(c: { id: string; leadId: string | null }) {
  const existingCustomerId = c.leadId
    ? null
    : ((await prisma.campaignRecipient.findFirst({ where: { conversationId: c.id }, orderBy: { sentAt: "desc" }, select: { existingCustomerId: true } }))?.existingCustomerId ?? null);
  return letzteAutomatischeMails({ leadId: c.leadId, existingCustomerId });
}

/**
 * `anstoss`: Kontext-Nachricht der App (kein Text des Leads), nach der der Assistent von sich aus schreibt, z. B. nach
 * einem Telefonat die offenen Punkte abfragen (lib/telefonat-server.ts runOffeneFragen).
 */
type BotTurnOpts = {
  hint?: string | null;
  anstoss?: string | null;
  knopfZeit?: string | null;
  /** Frage „Entscheidet noch jemand mit?“ vor dem Terminvorschlag ohne Antwort: jetzt den Terminvorschlag (Cron, termin-strecke.ts) */
  partnerNachholen?: boolean;
  /** Zweiter Versuch des Nachholers (bot-stumm.ts) für dieselbe Lead-Nachricht */
  nachholversuch?: boolean;
};

/** Steuerung eines Zugs: Antwort erwartet, auslösende Lead-Nachricht und Versuch (Merker „Zug läuft“, bot-stumm.ts). */
type ZugKontrolle = { antwortErwartet: boolean; eingangId: string | null; versuch: 1 | 2; beansprucht: boolean };

/**
 * Zug des Assistenten. Sicherheitsnetz (Fall Lohmann, 29.11.2026: Freitext auf den Komplettcheck, danach Schweigen ohne
 * Fehler): Hat der Lead geschrieben und durfte der Assistent antworten, endet der Zug nie ohne ausgehende Nachricht
 * (lib/whatsapp/bot-stumm.ts antwortSicherstellen), sofort und ohne Versandruhe. Fehler im Zug fängt weiter der Cron
 * (bot-stumm) ab.
 */
export async function runBotTurn(conversationId: string, opts: BotTurnOpts = {}): Promise<void> {
  const ctl: ZugKontrolle = { antwortErwartet: false, eingangId: null, versuch: opts.nachholversuch ? 2 : 1, beansprucht: false };
  const zug = await import("@/lib/whatsapp/bot-stumm");
  let fehler = false;
  try {
    await botTurn(conversationId, opts, ctl);
    // Nur wenn dieser Zug die Lead-Nachricht beansprucht hat, nicht abgelöst wurde und nichts rausging (Doppel vermeiden)
    if (ctl.antwortErwartet && ctl.beansprucht && ctl.eingangId && !(await zug.zugAbgeloest(ctl.eingangId, ctl.versuch))) await zug.antwortSicherstellen(conversationId);
  } catch (e) {
    fehler = true;
    throw e;
  } finally {
    if (ctl.beansprucht && ctl.eingangId) await zug.zugBeenden(conversationId, ctl.eingangId, ctl.versuch, fehler).catch(() => undefined);
  }
}

async function botTurn(conversationId: string, opts: BotTurnOpts, ctl: ZugKontrolle): Promise<void> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      customerId: true,
      contactPhone: true,
      contactName: true,
      contactEmail: true,
      botActive: true,
      leadId: true,
      qualified: true,
      qualificationSummary: true,
      qualificationData: true,
      optedOutAt: true,
    },
  });
  if (!conversation || !conversation.botActive || conversation.optedOutAt) return;
  // Allowlist (Ole, 16.11.2026, lib/whatsapp/nur-leads.ts): nur Lead-Chats bzw. neue Kontakte mit eingeschaltetem
  // Schalter. Nie private Chats aus der WhatsApp-Business-App (Coexistence), nie das Support-Postfach.
  const { assistentDarfAntworten } = await import("@/lib/whatsapp/nur-leads");
  if (!(await assistentDarfAntworten(conversation))) return;
  // Vermittler telefoniert gerade mit dem Lead (bzw. hat noch kein Ergebnis eingetragen): Assistent pausiert
  // (lib/telefonat.ts). Die Nachricht des Leads markiert der Gateway für den Vermittler.
  if (!opts.anstoss && conversation.leadId) {
    const { anrufPausiert } = await import("@/lib/telefonat-server");
    if (await anrufPausiert(conversation.leadId)) return;
  }

  const agent = await prisma.agentConfig.findUnique({
    where: { customerId: conversation.customerId },
  });
  if (!agent || !agent.active) return; // Agent (noch) nicht konfiguriert
  // Ruhendes Konto (Vertrag beendet, lib/ruhend.ts): der Assistent antwortet nicht mehr
  const owner = await prisma.customer.findUnique({ where: { id: conversation.customerId }, select: { dormantSince: true } });
  if (owner?.dormantSince) return;

  const lead = conversation.leadId
    ? await prisma.lead.findUnique({
        where: { id: conversation.leadId },
        select: { id: true, source: true, formData: true, isTest: true, name: true, email: true, tkvUmfang: true },
      })
    : null;
  // Testlead (lib/testlead.ts): Logzeilen ohne Inhalte
  logTestLead(lead, "bot turn", { conversation: conversation.id, qualified: conversation.qualified });

  // Die NEUESTEN Chat-Nachrichten laden (desc + reverse) — interne Einträge
  // ausgenommen, damit sie das Fenster nicht verstopfen.
  const history = (
    await prisma.message.findMany({
      where: { conversationId, direction: { in: ["inbound", "outbound"] } },
      orderBy: { createdAt: "desc" },
      take: HISTORY_LIMIT,
      select: { id: true, direction: true, body: true, createdAt: true },
    })
  ).reverse();

  // Auch Termine des Leads aus einem anderen Chat (Buchungsseite mit abweichender Nummer, Ole 22.11.2026): sonst schlägt
  // der Assistent der Formular-Nummer weiter Zeiten vor, obwohl schon gebucht ist (wie knopf.ts und termin-strecke.ts)
  const upcoming = await prisma.appointment.findFirst({
    where: {
      OR: [{ conversationId: conversation.id }, ...(conversation.leadId ? [{ leadId: conversation.leadId }] : [])],
      status: "booked",
      startsAt: { gt: new Date() },
    },
    orderBy: { startsAt: "asc" },
    select: { id: true, startsAt: true, mode: true, meetUrl: true, confirmedAt: true, rescheduleRequestedAt: true },
  });

  const customer = await prisma.customer.findUnique({
    where: { id: conversation.customerId },
    select: { name: true, leadAddress: true },
  });
  const ansprache = asAnsprache(customer?.leadAddress);
  // Person: Anzeigename des zuständigen Beraters, sonst „Agentur Susanne Meier“ → „Susanne Meier“
  // (sonst schreibt der Bot „mit Agentur“); Firma für „digitaler Assistent von …“
  const who = await ansprechpartner({ customerId: conversation.customerId, leadId: conversation.leadId, phone: conversation.contactPhone, name: conversation.contactName });
  const advisorName = who.advisor || advisorDisplayName(customer?.name) || (ansprache === "du" ? "deinem Berater" : "Ihrem Berater");
  const firm = who.firm || advisorName;
  // Vermittler als Person (Ole, 17.11.2026, lib/vermittler-nennung.ts): Sie „Herr Kannapinn“/„Herrn Kannapinn“, Du Vorname
  const person = vermittlerName(ansprache, { ...who.vermittler, fallback: advisorName });
  const names = { firm, advisor: advisorName, person };
  // Kurzer Name für die erste Nachricht: Vorname laut Profil, sonst Agentur („digitaler KI-Assistent von Ole“)
  const kurz = who.kurz || firm;
  // KI-Kennzeichnung (lib/whatsapp/ki-hinweis.ts): in der ersten Nachricht als Kopf des Erstanschreibens (Ole,
  // 16.11.2026: eine Begrüßung, Dank, „digitaler KI-Assistent von …“ mit Nutzen; lib/whatsapp/erstanschreiben.ts),
  // nach über 30 Tagen Pause erneut kurz. Die Erstinformation folgt als PDF direkt nach dieser ersten Antwort
  // (sendErstinfo; nur wenn das nicht klappt, als Link). Ging unser erstes Schreiben schon früher raus (Erstanschreiben)
  // und fehlt das PDF noch, kommt es VOR der Antwort des Assistenten, nie danach (Live-Test Ole, 17.11.2026).
  const now = new Date();
  const outbound = await prisma.message.findMany({
    where: { conversationId, direction: "outbound" },
    orderBy: { createdAt: "asc" },
    select: { body: true, kind: true, direction: true, purpose: true, status: true },
  });
  const latest = history[history.length - 1];
  // Ab hier antwortet der Assistent auf die Nachricht des Leads (nicht bei Anstoß der App bzw. Nachholen im Cron)
  ctl.antwortErwartet = latest?.direction === "inbound" && !opts.anstoss && !opts.partnerNachholen;
  // Höchstens eine Antwort-Runde je Lead-Nachricht (Fall Zosel, 29.11.2026: langsamer Zug und Nachholer schrieben beide):
  // Merker mit eindeutigem Schlüssel; läuft bzw. lief schon ein Zug dafür, endet dieser hier ohne Antwort.
  if (ctl.antwortErwartet && latest) {
    const { zugBeginnen } = await import("@/lib/whatsapp/bot-stumm");
    ctl.eingangId = latest.id;
    if (!(await zugBeginnen(conversation.id, latest.id, ctl.versuch))) {
      ctl.antwortErwartet = false;
      return;
    }
    ctl.beansprucht = true;
    // Zweiter Versuch: Ist inzwischen doch eine Antwort raus (erster Zug war nur langsam), nichts mehr tun
    if (ctl.versuch === 2 && (await prisma.message.count({ where: { conversationId, direction: "outbound", createdAt: { gte: latest.createdAt } } }))) return;
  }
  const previousAt = history.length >= 2 ? history[history.length - 2].createdAt : null;
  // Nicht zugestellte Nachrichten (Status „failed“, z. B. ein Erstanschreiben, das Meta nicht ausgeliefert hat) zählen
  // für die KI-Kennzeichnung nicht: Der Kontakt hat sie nie gesehen (wie templates.ts kiKennzeichnungOffen)
  const notice = kiHinweisNoetig({ outbound: outbound.filter((m) => m.status !== "failed").map((m) => m.body), previousAt, now });
  const aiDisclosed = notice !== "erst";
  // Erstinformation fehlt noch, obwohl unsere erste Nachricht schon draußen ist: jetzt zuerst (idempotent)
  const erstinfoNachholen = () => (notice !== "erst" ? sendErstinfo({ conversationId: conversation.id, an: ansprache, advisorName: person.dat }) : Promise.resolve(null));
  const prefix = [
    notice === "erst"
      ? erstanschreibenKopf({
          an: ansprache,
          kontakt: who.kontakt,
          name: kurz,
          vermittler: person.dat,
          source: lead?.source ?? null,
          formular: splitHealthAnswers(parseFormAnswers(lead?.formData)).normal,
          herkunft: "nachricht",
          ohneLead: !conversation.leadId,
        })
      : notice === "erneut"
        ? kiHinweisErneut(ansprache, names)
        : null,
  ].filter(Boolean) as string[];

  // „Mensch“, „Rückruf“, „mit Ole sprechen“, „Bist du ein Bot?“ …: wahrheitsgemäß antworten und an den Vermittler
  // übergeben (Assistent pausiert, Push an den Vermittler), jederzeit im Gespräch
  if (latest?.direction === "inbound" && wantsHuman(latest.body, { names: [kurz, advisorName, who.advisor] })) {
    await persistInternal(conversation.id, "ki_handover", { text: latest.body });
    await prisma.conversation.update({ where: { id: conversation.id }, data: { botActive: false } });
    await flagAttention(conversation.id, `Möchte persönlich sprechen: „${(latest.body ?? "").slice(0, 80)}“`);
    const reply = humanHandoverReply(ansprache, names, who.kontakt, { greet: notice === "erst" });
    await erstinfoNachholen();
    await sendWhatsAppMessage({ customerId: conversation.customerId, to: conversation.contactPhone, body: reply, sentBy: "bot" });
    await sendErstinfo({ conversationId: conversation.id, an: ansprache, advisorName: person.dat });
    return;
  }

  // Erstanschreiben mit erster Frage (Zweck gespeichert): Antwort per Knopf = Antwort auf Frage 1. Hat der Lead zuerst
  // geschrieben, stellt der Assistent Frage 1 jetzt (am Ende, ab v7 nicht fett), damit die erste Nachricht gleich aufgebaut ist.
  // Gesundheitsangaben aus dem Formular gehen nicht an die KI (lib/gesundheitsdaten.ts)
  const form = splitHealthAnswers(parseFormAnswers(lead?.formData));
  // Frage 1 und 2: was das Formular schon beantwortet, wird nicht gefragt (Ole, 17.11.2026)
  // Hat der Lead zuerst geschrieben, stand die erste Frage in unserer ersten Antwort: ab der zweiten Antwort gilt der
  // Frageplan von dort (sonst fehlte „Dann Frage 2“ und der Assistent stand ohne Plan da; Nacht-QA 17.11.2026)
  const outreachMsg =
    outbound.find((m) => m.purpose && isOutreachPurpose(m.purpose)) ??
    (notice === "erst" ? undefined : outbound.find((m) => enthaeltErsteFrage(m.body, lead?.source)));
  // Zwischenfrage (Ole, 17.11.2026, lib/whatsapp/zwischenfrage.ts): stellt bei Privatschutz die App selbst
  const zwischenApp = ZWISCHENFRAGE_AKTIV.includes(outreachProdukt(lead?.source)?.purpose ?? "outreach");
  const ersteFrage = conversation.qualified
    ? null
    : outreachMsg
      ? ersteFrageRegel(lead?.source ?? null, kurz, { gesendet: outreachMsg.body, an: ansprache, formular: form.normal, personNom: person.nom, zwischenApp })
      : notice === "erst" && outreachProdukt(lead?.source)
        ? ersteFrageRegel(lead?.source ?? null, kurz, { jetzt: true, an: ansprache, formular: form.normal, personNom: person.nom, zwischenApp }) || null
        : null;
  // E-Mail aus dem Leadformular (Lead.email), wenn der Chat noch keine hat: nicht erneut erfragen, für die Bestätigung nutzen
  const knownEmail = conversation.contactEmail ?? lead?.email ?? null;
  // Termin-Strecke (Ole, 17.11.2026, lib/whatsapp/gespraech.ts): Vermittler als Person (person, oben), Angebotsfragen nach
  // der Buchung aus der Rechner-Tabelle (lib/preise/rechner-angaben.ts), Abschluss mit Kalenderfrage
  const formate: TerminFormate = { telefon: agent.allowPhone === true, vorOrt: agent.allowOnsite === true };
  const angabenQuelle = (angaben: unknown) => ({ formular: form.normal, angaben });
  // Tierkranken: statt der Rechner-Tabelle feste Tierfragen vor dem Komplettcheck (lib/whatsapp/tier-fragen.ts)
  const offeneFolgefragen = (angaben: unknown) =>
    istTierStrecke(lead?.source) ? [] : folgefragen(spartenDesLeads(lead?.source ?? null, angabenQuelle(angaben)), angabenQuelle(angaben));
  const strecke = await import("@/lib/whatsapp/termin-strecke");
  const stand = upcoming ? await strecke.streckenStand(conversation.id, upcoming.id) : null;
  const folgeVorher = upcoming ? offeneFolgefragen(conversation.qualificationData) : [];
  // Antwort auf die Vertragsfrage (Komplettcheck „Ja, gern“): auswerten, am Lead speichern, Abschluss (ohne Assistent)
  if (upcoming && stand?.vertragsfrageAt && !stand.vorvertraegeErfasst && !stand.abschlussAt && latest?.direction === "inbound" && latest.createdAt > stand.vertragsfrageAt && !opts.anstoss) {
    await strecke.vertraegeAntwort(conversation.id, latest.body ?? "");
    logTestLead(lead, "vorvertraege erfasst");
    return;
  }
  // Antwort auf eine Frage der Fragen-Engine (Terminvorbereitung, Ole 26.11.2026, lib/vorbereitung/fragen.ts): auswerten,
  // speichern, nächste Frage (ohne Assistent). Keine Antwort auf die Frage (Rückfrage): der Assistent antwortet.
  if (upcoming && latest?.direction === "inbound" && !opts.anstoss && !opts.knopfZeit && !opts.hint) {
    const ast = await strecke.angabenStand(conversation.id, upcoming.id);
    if (strecke.angabeFrageOffen(ast) && latest.createdAt > ast.letzteFrage!.at && (await strecke.angabeAntwort(conversation.id, latest.body ?? ""))) {
      logTestLead(lead, "vorbereitung angabe", { id: ast.letzteFrage!.id });
      return;
    }
  }
  // Antwort auf eine Tierfrage (TKV, vor dem Komplettcheck): speichern, nächste Frage bzw. Komplettcheck (ohne
  // Assistent). Eine Rückfrage des Leads beantwortet der Assistent, danach kommt die Frage noch einmal.
  if (upcoming && stand && strecke.tierFrageOffen(stand) && latest?.direction === "inbound" && latest.createdAt > stand.tierFrageLetzte!.at && !opts.anstoss && !opts.knopfZeit) {
    if (await strecke.tierAntwort(conversation.id, latest.body ?? "")) {
      logTestLead(lead, "tierfrage beantwortet", { key: stand.tierFrageLetzte!.key });
      return;
    }
  }
  // Antwort auf die Angebotsfrage nach dem Geburtsdatum (Ole, 21.11.2026: „220.8.92“ wurde übernommen): die App prüft
  // das Datum selbst, fragt bei Tippfehler bzw. unlesbar genau einmal nach (termin-strecke.ts angebotDatumAntwort)
  if (
    upcoming &&
    stand?.angebotsfragenAt &&
    folgeVorher[0]?.feld === "geburt" &&
    latest?.direction === "inbound" &&
    latest.createdAt > stand.angebotsfragenAt &&
    !opts.anstoss &&
    !opts.knopfZeit &&
    !opts.hint
  ) {
    if (await strecke.angebotDatumAntwort(conversation.id, latest.body ?? "")) {
      logTestLead(lead, "geburtsdatum geprueft");
      return;
    }
  }
  // Schluss der Strecke (P2, Ole 17.11.2026): Antwort auf die Frage nach der Adresse (übernehmen, einladen, kurze
  // Antwort) bzw. „ja“ auf „Stimmt die Adresse?“ (ohne Assistent); sonst antwortet der Assistent
  const emailOffen = !!stand && strecke.emailFrageOffen(stand);
  const bestaetigenOffen = !!stand && strecke.adresseBestaetigenOffen(stand);
  const nachSchluss = !!stand && latest?.direction === "inbound" && !opts.anstoss && latest.createdAt > (stand.emailFrageLetzte ?? stand.abschlussAt ?? new Date(8.64e15));
  if (upcoming && (emailOffen || bestaetigenOffen) && nachSchluss) {
    const t = latest?.body ?? "";
    if (await strecke.emailAntwort(conversation.id, t)) {
      logTestLead(lead, "email am schluss erfasst");
      return;
    }
    if (bestaetigenOffen && /^\s*(ja|jap|jo|jep|yes|stimmt|passt|korrekt|richtig|genau)\b[^?]{0,30}$/i.test(t) && !/\b(nein|nicht|falsch|andere)\b/i.test(t)) {
      await strecke.emailBestaetigt(conversation.id);
      logTestLead(lead, "email bestaetigt");
      return;
    }
  }
  // Zusage-Frage unter der Buchungsbestätigung (Splittest termin_zusage, Fassung b): getipptes „ja“, „passt“, „sicher“
  // zählt wie „Ja, sicher“ (ohne Assistent); alles andere beantwortet der Assistent (nachBuchungRegel)
  const zusageWartet = !!stand && strecke.zusageOffen(stand);
  if (upcoming && zusageWartet && latest?.direction === "inbound" && latest.createdAt > stand!.zusageFrageAt! && !opts.anstoss && !opts.knopfZeit && !opts.hint && istZusageText(latest.body)) {
    if (await strecke.zusageAntwort(conversation.id, "ja")) {
      logTestLead(lead, "zusage getippt");
      return;
    }
  }
  // „Entscheidet noch jemand mit?“ (Ole, 21.11.2026): getipptes „ja“, „meine Frau“, „nein, allein“ zählt wie der Knopf
  // (ohne Assistent); eine Rückfrage beantwortet der Assistent, ohne Antwort geht es nach 1 Std. weiter
  const partnerWartet = !!stand && strecke.partnerFrageOffen(stand);
  if (upcoming && partnerWartet && latest?.direction === "inbound" && latest.createdAt > stand!.partnerFrageAt! && !opts.anstoss && !opts.knopfZeit && !opts.hint) {
    const art = partnerAusText(latest.body);
    if (art && (await strecke.partnerAntwort(conversation.id, art))) {
      logTestLead(lead, "partner beantwortet", { art });
      return;
    }
  }
  // „Lieber andere Zeit“ gewählt, Termin noch nicht verlegt: der Assistent bietet Zeiten an, der Komplettcheck wartet
  const zusageAndere = !!upcoming?.rescheduleRequestedAt && stand?.zusageAntwort?.art === "andere" && !stand.komplettFrageAt && !stand.tierFrageLetzte;
  // Lead hat nach der Policen-Bitte keine Policen (bzw. keine Versicherungen): Erinnerungen entfallen, weiter zum Schluss
  if (upcoming && stand?.policenBitteAt && !stand.policenKeine && latest?.direction === "inbound" && latest.createdAt > stand.policenBitteAt && !opts.anstoss && strecke.sagtKeinePolicen(latest.body ?? "")) {
    if (strecke.policenBitteOffen(stand)) {
      await strecke.policenBitteAntwort(conversation.id, "keine");
      logTestLead(lead, "policen keine");
      return;
    }
    await strecke.merke(conversation.id, strecke.STRECKE.policenAntwort, { appointmentId: upcoming.id, art: "keine" });
  }
  // Angebotsfragen erst nach dem Komplettcheck (Reihenfolge P2: Buchung, Komplettcheck, Angebot, Verträge, Abschluss)
  const angebotsphase = !!stand && strecke.komplettcheckErledigt(stand) && !partnerWartet;
  const nachBuchung = upcoming
    ? nachBuchungRegel({
        an: ansprache,
        person,
        fragen: angebotsphase ? folgeVorher.map((f) => ({ text: ansprache === "du" ? f.du : f.sie, feld: f.feld })) : [],
        emailOffen,
        adresseBestaetigenOffen: bestaetigenOffen,
        komplettcheckGestellt: !!stand?.komplettFrageAt,
        komplettcheckOffen: !!stand?.komplettFrageAt && !strecke.komplettcheckErledigt(stand),
        zusage: zusageWartet ? "offen" : zusageAndere ? "andere" : null,
        partnerOffen: partnerWartet,
        abschlussGesendet: !!stand?.abschlussAt || outbound.some((m) => KALENDER_FRAGE_RE.test(m.body ?? "") || EMAIL_BESTAETIGEN_RE.test(m.body ?? "")),
        zugesagt: !!stand?.emailOkLetzte,
      })
    : null;
  // Zuletzt vorgeschlagene Zeiten (termin_vorschlagen), solange noch kein Termin steht
  const vorschlagStarts = await (async () => {
    if (upcoming) return [];
    const v = await prisma.message.findFirst({ where: { conversationId: conversation.id, direction: "internal", kind: strecke.STRECKE.vorschlag }, orderBy: { createdAt: "desc" }, select: { body: true } });
    try {
      const raw = (JSON.parse(v?.body ?? "{}") as { starts?: unknown }).starts;
      return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && new Date(x).getTime() > Date.now()) : [];
    } catch {
      return [];
    }
  })();
  // Terminsuche über 7 Tage (Ole, 22.11.2026): getippte Nachricht des Leads ohne Termin und ohne Rückfrage
  const leadTippt = !upcoming && latest?.direction === "inbound" && !opts.anstoss && !opts.knopfZeit && !opts.partnerNachholen;
  // Wunsch mehr als 7 Tage in der Zukunft („in drei Wochen“, „im Dezember“): keine Zeiten in den nächsten Tagen, die App
  // legt unten eine Wiedervorlage an und bestätigt sie (ohne Assistent, ohne Zwischenfrage). Mit Frage: der Assistent
  // antwortet, get_available_slots mit ab legt die Wiedervorlage dann ebenso an.
  const fern = leadTippt && conversation.leadId && !(latest?.body ?? "").includes("?") ? fernerTerminwunsch(latest?.body, now) : null;
  // Auch die zweite Vorschlagsrunde abgelehnt (auch getippt: „passt nicht“, ohne neuen Wunsch): statt einer dritten
  // Runde mit Zeiten fragt die App nach dem Wunschtag und schickt den Buchungslink (wie nach dem 2. „Andere Zeit“,
  // lib/whatsapp/buchungslink.ts). Ohne Buchungsseite: der Assistent wie bisher.
  if (leadTippt && !fern && lehntZeitenAb(latest?.body)) {
    const { buchungslinkSenden } = await import("@/lib/whatsapp/knopf");
    if (await buchungslinkSenden(conversation.id)) {
      logTestLead(lead, "buchungslink nach zwei abgelehnten runden");
      return;
    }
  }
  // Genau eine Zwischenfrage vor dem Terminvorschlag (Ole, 17.11.2026, lib/whatsapp/zwischenfrage.ts): nach der Antwort
  // auf die Öffnungsfrage fragt die App selbst (mit Knöpfen); nach der Antwort darauf schickt sie den Terminvorschlag.
  // Terminwunsch, Rückfrage, Absage oder Freitext: der Assistent übernimmt ohne weitere Frage (zwischenHinweis).
  const zw =
    // Ein Knopf auf die feste erste Frage (v10/v11) bringt einen Hinweis mit; die Zwischenfrage kommt trotzdem
    !upcoming && !fern && !conversation.qualified && !opts.anstoss && !opts.knopfZeit && !opts.partnerNachholen && (!opts.hint || ERSTFRAGE_HINWEIS_RE.test(opts.hint)) && latest?.direction === "inbound"
      ? await (await import("@/lib/whatsapp/zwischenfrage-server"))
          .zwischenStand({ conversationId: conversation.id, source: lead?.source ?? null, formular: form.normal, angaben: conversation.qualificationData })
          .catch((e) => (console.error("[whatsapp bot] Zwischenfrage", e instanceof Error ? e.message : e), null))
      : null;
  if (zw?.art === "fragen") {
    const { zwischenAngabeSpeichern } = await import("@/lib/whatsapp/zwischenfrage-server");
    if (zw.antwort) await zwischenAngabeSpeichern(conversation.id, { [zw.antwort.feld]: zw.antwort.wert }, { tier: istTierLead(lead?.source) });
    await erstinfoNachholen();
    await sendWhatsAppMessage({
      customerId: conversation.customerId,
      to: conversation.contactPhone,
      body: [...prefix, zwischenfrageText(zw.def, ansprache, person)].join("\n\n"),
      sentBy: "bot",
      buttons: zwischenKnoepfe(zw.def).length ? zwischenKnoepfe(zw.def) : null,
    });
    logTestLead(lead, "zwischenfrage sent", { feld: zw.def.feld });
    await sendErstinfo({ conversationId: conversation.id, an: ansprache, advisorName: person.dat });
    if (conversation.leadId) await restartSilentSequence(conversation.leadId).catch((e) => console.error("[lead-sequences silent]", e));
    return;
  }
  // Freie Zahl unklar (Wohnfläche als Spanne bzw. unplausibel): genau einmal nachfragen, ohne Assistent
  if (zw?.art === "nachfragen") {
    const { zwischenAngabeSpeichern } = await import("@/lib/whatsapp/zwischenfrage-server");
    if (zw.wert) await zwischenAngabeSpeichern(conversation.id, { [zw.def.feld]: zw.wert }, { tier: istTierLead(lead?.source) });
    await sendWhatsAppMessage({ customerId: conversation.customerId, to: conversation.contactPhone, body: zwischenNachfrageText(zw.nachfrage, ansprache), sentBy: "bot" });
    logTestLead(lead, "zwischenfrage nachgefragt", { feld: zw.def.feld, art: zw.nachfrage });
    return;
  }
  // „Entscheidet noch jemand mit?“ VOR dem Terminvorschlag (Ole, 21.11.2026 spät: „als eigene Frage vor dem
  // Terminvorschlag, damit der Termin nicht verlegt werden muss“; Splittest partner_vor_termin Fassung a). Antwort per
  // Knopf bzw. eindeutig getippt („ja, meine Frau“, „nein, allein“): speichern, dann der Terminvorschlag der App (ohne
  // Assistent). Terminwunsch bzw. Rückfrage: nie blockieren, der Assistent bucht bzw. schlägt vor (PARTNER_VOR_HINWEIS),
  // eine ausdrückliche Angabe wird trotzdem festgehalten. Ohne Antwort: Terminvorschlag nach 30 Min. (partnerNachholen).
  // Absage ohne Wunschzeit auf den Terminvorschlag („passt nicht, komme ggf. auf Sie zu“): nicht aufgeben, sondern
  // Buchungslink und Wunschtag anbieten, einmal je Chat, ohne Assistent (Ole, 22.11.2026)
  if (!upcoming && vorschlagStarts.length && latest?.direction === "inbound" && !opts.anstoss && !opts.knopfZeit) {
    const { absageOhneWunsch } = await import("@/lib/whatsapp/buchungslink");
    if (absageOhneWunsch(latest.body)) {
      const { buchungslinkNachAbsage } = await import("@/lib/whatsapp/knopf");
      if (await buchungslinkNachAbsage(conversation.id)) {
        logTestLead(lead, "buchungslink nach absage");
        return;
      }
    }
  }
  const partnerVor = upcoming ? null : await strecke.partnerVorStand(conversation.id);
  let partnerJetzt: { art: "mit" | "allein" | "ohne_antwort" } | null = null;
  let partnerHinweis: string | null = null;
  if (partnerVor && strecke.partnerVorUnbeantwortet(partnerVor)) {
    if (opts.partnerNachholen) {
      if (strecke.partnerVorOffen(partnerVor)) partnerJetzt = { art: "ohne_antwort" };
    } else if (latest?.direction === "inbound" && latest.createdAt > partnerVor.frageAt! && !opts.anstoss && !opts.knopfZeit) {
      const art = partnerAusText(latest.body);
      const wunsch = nenntTerminwunsch(latest.body);
      if (art && !wunsch && strecke.partnerVorOffen(partnerVor)) partnerJetzt = { art };
      else {
        // Terminwunsch, Rückfrage bzw. Vorschlag schon draußen: festhalten, was eindeutig ist, sonst der Assistent
        if (art && (!wunsch || PARTNER_AUSDRUECKLICH_RE.test(latest.body ?? ""))) {
          await strecke.merke(conversation.id, strecke.STRECKE.partnerVorAntwort, { art });
          await strecke.entscheidungSpeichern(conversation.id, art, "partner_frage_vor");
        }
        if (strecke.partnerVorOffen(partnerVor)) partnerHinweis = PARTNER_VOR_HINWEIS;
      }
    }
  }
  if (opts.partnerNachholen && !partnerJetzt) return;
  if (partnerJetzt) {
    await strecke.merke(conversation.id, strecke.STRECKE.partnerVorAntwort, { art: partnerJetzt.art });
    if (partnerJetzt.art !== "ohne_antwort") await strecke.entscheidungSpeichern(conversation.id, partnerJetzt.art, "partner_frage_vor");
    logTestLead(lead, "partner vor termin", { art: partnerJetzt.art });
  }

  const system = buildSystemPrompt(agent, lead?.source ?? null, {
    person,
    vermittlerVoll: who.vermittler.name,
    formate,
    nachBuchung,
    vorschlag: vorschlagStarts.length ? { starts: vorschlagStarts } : null,
    advisorName,
    firmName: firm,
    anrede: who.kontakt,
    aiDisclosed,
    noticePrefixed: notice === "erst",
    healthWithheld: form.health.length > 0,
    ansprache,
    upcoming,
    formAnswers: form.normal,
    recallAt: conversation.leadId
      ? ((await prisma.leadSequence.findFirst({ where: { leadId: conversation.leadId, kind: { in: ["recall", "offer_bedenkzeit", "offer_selbst_bedenkzeit"] }, stoppedAt: null }, select: { nextAt: true } }))?.nextAt ?? null)
      : null,
    ersteFrage,
    hint: opts.hint ?? partnerHinweis ?? (zw ? zwischenHinweis(zw) : null),
    recentMails: await recentMailsFor(conversation).catch(() => []),
    qualified: conversation.qualified,
    summary: conversation.qualificationSummary,
    points: qualificationLines(conversation.qualificationData) || undefined,
    contact: {
      // Name aus dem Leadformular vor dem WhatsApp-Profilnamen
      name: lead?.name || conversation.contactName,
      phone: conversation.contactPhone,
      email: knownEmail,
    },
  });
  const messages = toApiMessages(history, { tier: istTierLead(lead?.source) });
  if (opts.anstoss) {
    // Anstoß der App als letzte „user“-Nachricht (an eine offene Nachricht des Leads angehängt)
    const last = messages[messages.length - 1];
    if (last?.role === "user" && typeof last.content === "string") last.content = `${last.content}\n\n${opts.anstoss}`;
    else messages.push({ role: "user", content: opts.anstoss });
  }
  if (messages.length === 0) return;

  // Kurze Zeitgrenze je Anfrage (Standard des SDK: 10 Min. mit Wiederholungen): ein hängender Aufruf soll den Zug nicht
  // minutenlang aufhalten (Fall Zosel, 29.11.2026); scheitert er, fängt der Nachholer (bot-stumm) ab.
  const client = new Anthropic({ timeout: 60_000, maxRetries: 2 });
  let finalText = "";
  // Gebucht in diesem Zug: die App schickt die Buchungsnachricht (und die erste Angebotsfrage) selbst
  const zug: {
    gebucht: { appointmentId: string; start: Date; mode: TerminModus; meetUrl: string | null; email: string | null; ort: string | null } | null;
    /** Terminvorschlag der App (termin_vorschlagen) */
    vorschlag: { starts: [string, string]; text: string } | null;
    /** Komplettcheck vom Assistenten erkannt (Werkzeug komplettcheck) */
    komplett: boolean | null;
    /** Adresse am Schluss bestätigt (termin_zugesagt) bzw. genannt (update_email): die App antwortet selbst */
    emailOk: boolean;
    email: string | null;
    /** Zusage auf die Zusage-Frage frei formuliert (termin_zugesagt bei offener Zusage-Frage, Splittest termin_zusage) */
    zusage: boolean;
    /** Statt des ersten Terminvorschlags: „Entscheidet noch jemand mit?“ (Splittest partner_vor_termin, Fassung a) */
    partnerVor: { text: string; bekannt: boolean } | null;
    /** Terminwunsch mehr als 7 Tage in der Zukunft: Wiedervorlage gelegt (Zeitpunkt), die App bestätigt (Ole, 22.11.2026) */
    recall: { am: Date } | null;
    /** Keine zwei freien Zeiten: Aufgabe für den Vermittler, der Lead hört „meldet sich persönlich“ (Ole, 22.11.2026) */
    kalenderVoll: { einleitung: string | null } | null;
    /** Termin in diesem Zug verschoben (der Assistent bestätigt die neue Zeit samt Link) */
    verschoben: boolean;
  } = { gebucht: null, vorschlag: null, komplett: null, emailOk: false, email: null, zusage: false, partnerVor: null, recall: null, kalenderVoll: null, verschoben: false };
  /** Wiedervorlage zum Wunschtag (scheduleBotRecall, Abfolge „recall“); false = nicht möglich (kein Lead, Assistent aus). */
  const legeWiedervorlage = async (tag: Date, anlass: string | null): Promise<boolean> => {
    if (!conversation.leadId) return false;
    const seq = await scheduleBotRecall(conversation.leadId, wiedervorlageAm(tag), anlass ? `Terminwunsch: ${anlass}` : "Terminwunsch später").catch((e) => {
      console.error("[whatsapp bot] Wiedervorlage", e);
      return null;
    });
    if (!seq?.nextAt) return false;
    await persistInternal(conversation.id, "followup_scheduled", { at: seq.nextAt.toISOString(), anlass: "terminwunsch_fern" });
    logTestLead(lead, "wiedervorlage terminwunsch", { at: seq.nextAt.toISOString() });
    zug.recall = { am: seq.nextAt };
    return true;
  };
  /** Geburtsdatum geprüft (geburt-chat.ts): wörtliche Rückfrage der App bzw. als offen notiert */
  let geburt: { frage: string | null; offen: boolean; buttons?: Knopf[] } | null = null;
  /** Termin buchen (Werkzeug book_appointment bzw. Zeit-Knopf); Rückgabe = Ergebnis für den Assistenten. */
  const buche = async (input: { modus?: unknown; start?: unknown; email?: unknown }): Promise<string> => {
    let content = "ok";
    // Terminart (Ole, 18.11.2026): Video immer; Telefon bzw. vor Ort nur, wenn der Vermittler es freigegeben hat
    const mode = erlaubterModus(input.modus, formate);
    if (!mode)
      return `Diese Terminart ist nicht freigegeben: NICHT buchen. Antworte dem Lead freundlich mit „${nurVideoSatz(ansprache)}“ und buche nach seiner Zustimmung per Video (modus video).`;
    const ort = mode === "onsite" ? await agenturOrt(conversation.customerId) : null;
    const start = typeof input.start === "string" ? input.start : "";
    const rawEmail =
      typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const email = EMAIL_RE.test(rawEmail)
      ? rawEmail
      : knownEmail; // bereits bekannt (z. B. aus Leadformular)
    if (email && email !== conversation.contactEmail) {
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { contactEmail: email },
      });
    }
    if (!start || Number.isNaN(new Date(start).getTime())) {
      content =
        "Ungültiger start-Wert. Hole zuerst get_available_slots und übergib einen gelieferten start-Wert.";
    } else {
      try {
        const product = lead?.source ?? null;
        // Aktuellen Stand frisch laden — record_qualification kann im
        // selben Turn gerade erst geschrieben haben.
        const fresh = await prisma.conversation.findUnique({
          where: { id: conversation.id },
          select: { qualificationSummary: true },
        });
        const name = lead?.name || conversation.contactName || conversation.contactPhone;
        const res = await bookAppointment({
          customerId: conversation.customerId,
          leadId: conversation.leadId,
          conversationId: conversation.id,
          start,
          bookedVia: "bot",
          mode,
          summary: eventSummary(mode, name, product),
          description: buildEventDescription({
            bookedVia: "bot",
            name,
            phone: conversation.contactPhone,
            email,
            product,
            mode,
            summary: fresh?.qualificationSummary ?? null,
            conversationId: conversation.id,
          }),
          attendeeEmail: email,
          leadName: lead?.name || conversation.contactName,
          leadPhone: conversation.contactPhone,
          ort,
          // Einladung an den Lead erst, wenn Adresse und Komplettcheck feststehen (lib/calendar/einladung.ts)
          notifyLead: false,
        });
        await prisma.appointment.update({ where: { id: res.appointmentId }, data: { einladungAusstehend: new Date() } });
        await persistInternal(conversation.id, "appointment_booked", {
          ...input,
          appointmentId: res.appointmentId,
          meetUrl: res.meetUrl,
        });
        logTestLead(lead, "booking via bot", { appointment: res.appointmentId, mode });
        zug.gebucht = { appointmentId: res.appointmentId, start: new Date(res.start), mode, meetUrl: res.meetUrl, email: email ?? null, ort };
        content =
          `Termin gebucht für ${formatSlotDE(res.start)}` +
          (mode === "video" && res.meetUrl
            ? `. Video-Link: ${res.meetUrl}`
            : "") +
          (email ? `. Die Einladung mit Kalendereintrag schickt die App später an ${email}` : "") +
          ". Bestätige dem Lead Datum/Uhrzeit" +
          (mode === "video" ? " und sende den Video-Link." : ".");
      } catch (err) {
        if (err instanceof SlotBusyError) {
          content =
            "Diese Zeit ist im Kalender bereits belegt: NICHT buchen. Entschuldige dich kurz (einleitung) und nutze termin_vorschlagen mit erneut=true.";
        } else if (err instanceof SchonGebuchtError) {
          content = `NICHT gebucht: Der Lead hat schon einen Termin am ${formatSlotDE(err.startsAt.toISOString())}. Bestätige diesen; nur auf ausdrücklichen Wunsch mit reschedule_appointment verschieben.`;
        } else {
          console.error("[whatsapp bot] Buchung", err);
          content =
            "Buchung fehlgeschlagen (Kalender evtl. nicht verbunden). Nutze propose_appointment als Fallback.";
        }
      }
    }
    return content;
  };

  /** Terminvorschlag der App: zwei freie Zeiten (gewählt oder die nächsten), Text mit Nutzen, Knöpfe. */
  const schlageVor = async (input: { starts?: unknown; erneut?: unknown; einleitung?: unknown; dank?: boolean }): Promise<string> => {
    const now = new Date();
    // Wunsch des Leads mehr als 7 Tage in der Zukunft (auch mit Rückfrage): keine Zeiten in den nächsten Tagen
    const wunschFern = leadTippt && !zug.recall ? fernerTerminwunsch(latest?.body, now) : null;
    if (wunschFern && (await legeWiedervorlage(wunschFern, latest?.body ?? null))) {
      return "Der Lead möchte erst später: Die App hat eine Wiedervorlage gelegt und bestätigt sie ihm selbst. Schreib nichts weiter.";
    }
    // Erster Terminvorschlag (Ole, 21.11.2026 spät): vorher „Entscheidet noch jemand mit?“, wenn nötig (nicht bei
    // Alleinstehenden bzw. bekannter Antwort), noch nie gefragt, kein Terminwunsch des Leads und keine vom Assistenten
    // gewählten Zeiten (Wunschzeit geht vor). Splittest partner_vor_termin: a = eigene Frage, b = Halbsatz im Vorschlag.
    const angabenJetzt = (await prisma.conversation.findUnique({ where: { id: conversation.id }, select: { qualificationData: true } }))?.qualificationData ?? conversation.qualificationData;
    let partnerSatz: string | null = null;
    const partnerTest =
      !upcoming &&
      input.erneut !== true &&
      !(Array.isArray(input.starts) && input.starts.length) &&
      !!partnerVor &&
      !partnerVor.frageAt &&
      partnerVor.vorschlaege === 0 &&
      !partnerJetzt &&
      !(latest?.direction === "inbound" && nenntTerminwunsch(latest.body)) &&
      partnerFrageNoetig(form.normal, angabenJetzt);
    if (partnerTest && !zug.partnerVor) {
      const bekannt = partnerBekannt(form.normal, angabenJetzt);
      // Ole, 22.11.2026: „die Frage nach Partner immer eigenständig vor der Buchung“, kein Splittest (Fassung b aus)
      const v: "a" | "b" = "a";
      if (v === "a") {
        zug.partnerVor = { text: partnerVorFrageText(ansprache, bekannt, typeof input.einleitung === "string" ? input.einleitung : null, lead?.source ?? null), bekannt };
        return "Die App fragt zuerst kurz, ob noch jemand mitentscheidet, und schickt die Zeiten nach der Antwort selbst. Schreib nichts weiter.";
      }
      partnerSatz = partnerSatzImVorschlag(ansprache, bekannt, lead?.source ?? null);
    }
    // Mitentscheider schon im Funnel genannt (Ole, 28.12.2026, Kindersparplan-Quiz): keine Frage, aber im ersten
    // Terminvorschlag „Wählen Sie gern eine Zeit, zu der Ihr Partner oder Ihre Partnerin auch dabei sein kann.“
    if (
      !partnerSatz &&
      !upcoming &&
      input.erneut !== true &&
      !!partnerVor &&
      !partnerVor.frageAt &&
      partnerVor.vorschlaege === 0 &&
      !partnerJetzt &&
      mitentscheiderAusFormular(form.normal) &&
      mitentscheiderAusFormular(form.normal) !== "allein"
    ) {
      const { mitentscheiderVorschlagHinweis } = await import("@/lib/whatsapp/mitentscheider-server");
      partnerSatz = await mitentscheiderVorschlagHinweis({ an: ansprache, formular: form.normal, angaben: angabenJetzt, leadId: lead?.id ?? null }).catch(() => null);
    }
    let starts: string[] = Array.isArray(input.starts) ? input.starts.filter((x): x is string => typeof x === "string" && new Date(x).getTime() > now.getTime() + 30 * 60 * 1000) : [];
    if (starts.length < 2) {
      try {
        const durationMin = await bookingDurationMin(conversation.customerId, conversation.leadId).catch(() => 30);
        const { pickTwoSlots } = await import("@/lib/whatsapp/termin-vorschlaege");
        // Vorlauf höchstens 3 Werktage (Ole, 17.11.2026), mehr nur auf Wunsch (get_available_slots mit Wunschzeit)
        const two = pickTwoSlots(await suggestSlots(conversation.customerId, durationMin, 40, "lead", 10, conversation.leadId), { now });
        starts = two ? [two[0].start, two[1].start] : [];
      } catch (err) {
        console.error("[whatsapp bot] Terminvorschlag", err);
        return "Kalender ist nicht verbunden. Nutze stattdessen propose_appointment, um die Wunschzeit festzuhalten.";
      }
    } else {
      // Vom Assistenten gewählt, aber am selben Tag nur kurz auseinander (z. B. 9 und 9:30 Uhr): zweite Zeit am selben
      // Tag mit Abstand wählen (Ole, 21.11.2026)
      const { zuNahBeieinander, pickTwoSlots } = await import("@/lib/whatsapp/termin-vorschlaege");
      if (zuNahBeieinander(starts[0], starts[1])) {
        try {
          const durationMin = await bookingDurationMin(conversation.customerId, conversation.leadId).catch(() => 30);
          const frei = await suggestSlots(conversation.customerId, durationMin, 40, "lead", 14, conversation.leadId, new Date(starts[0]));
          const two = pickTwoSlots([{ start: starts[0] }, ...frei.filter((x) => x.start !== starts[0])], { gleicherTag: true });
          if (two && !zuNahBeieinander(two[0].start, two[1].start)) starts = [two[0].start, two[1].start];
        } catch {
          /* bleibt bei der Wahl des Assistenten */
        }
      }
    }
    // Kalender voll (Ole, 22.11.2026): deterministisch statt freier Worte der KI; Aufgabe für den Vermittler unten
    if (starts.length < 2) {
      zug.kalenderVoll = { einleitung: typeof input.einleitung === "string" ? input.einleitung : null };
      return "Keine freien Zeiten. Die App gibt dem Vermittler eine Aufgabe und schreibt dem Lead selbst, dass er sich persönlich meldet. Schreib nichts weiter.";
    }
    const pair: [string, string] = [starts[0], starts[1]];
    // Splittest terminvorschlag_kostenlos (lib/experimente.ts): nur der erste Vorschlag (mit Nutzensatz) zählt
    const kostenlos =
      input.erneut === true ? false : (await import("@/lib/experimente").then((m) => m.variante("terminvorschlag_kostenlos", conversation.leadId ?? conversation.id)).catch(() => "a")) === "b";
    // Tierkranken: gewählter Umfang (OP, voll, offen); hat der Assistent die Antwort nicht festgehalten, aus dem Verlauf
    let tkvUmfang = istTierStrecke(lead?.source) ? tkvUmfangVon({ gespeichert: lead?.tkvUmfang, angaben: angabenJetzt }) : alsTkvUmfang(lead?.tkvUmfang);
    if (istTierStrecke(lead?.source) && !tkvUmfang) {
      tkvUmfang = tkvUmfangAusVerlauf(history);
      if (tkvUmfang) {
        const { zwischenAngabeSpeichern } = await import("@/lib/whatsapp/zwischenfrage-server");
        await zwischenAngabeSpeichern(conversation.id, { tarifwunsch: TKV_WUNSCH_TEXT[tkvUmfang] }, { tier: true });
        await tkvUmfangMerken(lead?.id, tkvUmfang);
      }
    }
    // Kindersparplan, Lead möchte lieber schriftlich (Ole, 30.12.2026, Fall Valtureon): erst darauf eingehen, Fragen im
    // Chat anbieten, dann der Termin (gespraech.ts kspSchriftlichText). Die einleitung des Assistenten zählt nur als
    // Antwort auf eine Frage des Leads.
    const schriftlich = input.erneut !== true && istKindersparplanProdukt(lead?.source) && latest?.direction === "inbound" && wuenschtSchriftlich(latest.body);
    const einleitungKi = typeof input.einleitung === "string" ? input.einleitung : null;
    const text = terminVorschlagText({
      schriftlich,
      an: ansprache,
      source: lead?.source ?? null,
      formular: form.normal,
      angaben: angabenJetzt,
      tkvUmfang,
      person,
      zeiten: [zeitKurz(new Date(pair[0]), now), zeitKurz(new Date(pair[1]), now)],
      einleitung: schriftlich && !(latest?.body ?? "").includes("?") ? null : einleitungKi,
      dank: input.dank,
      erneut: input.erneut === true,
      video: true,
      kostenlos,
      partnerSatz,
    });
    zug.vorschlag = { starts: pair, text };
    return "Der Terminvorschlag ist vorbereitet, die App schickt ihn mit Knöpfen. Schreib nichts weiter.";
  };

  // Antwort auf die Zwischenfrage per Knopf (bzw. eindeutig getippt): festhalten, qualifiziert, Terminvorschlag der App
  // (greift die Antwort auf: „was Haftpflicht und Hausrat für Sie kosten“), ohne Assistent. Ohne Kalender: Assistent.
  // „weiß nicht“ bzw. zweite unklare Zahl (ohneWert): ohne Wert weiter, der Vermittler fragt im Termin
  if (zw?.art === "antwort" && (zw.wert || zw.ohneWert)) {
    const { zwischenAngabeSpeichern } = await import("@/lib/whatsapp/zwischenfrage-server");
    await zwischenAngabeSpeichern(conversation.id, zw.wert ? { [zw.def.feld]: zw.wert } : {}, { qualifiziert: true, tier: istTierLead(lead?.source) });
    if (!upcoming) await schlageVor({});
    if (zug.vorschlag) logTestLead(lead, "zwischenfrage beantwortet, terminvorschlag");
  }
  // Antwort auf „Entscheidet noch jemand mit?“ (bzw. ohne Antwort nach 30 Min.): Terminvorschlag der App, ohne Assistent;
  // bei „gemeinsam“ mit „Prima, dann schlage ich Zeiten vor, die für Sie beide passen.“. Ohne Kalender: Assistent.
  if (partnerJetzt && !upcoming) {
    await schlageVor({ einleitung: partnerJetzt.art === "mit" ? partnerVorschlagEinleitung(ansprache) : null, dank: partnerJetzt.art !== "ohne_antwort" });
    if (opts.partnerNachholen && !zug.vorschlag) return;
  }
  // Die App schreibt selbst (Terminvorschlag nach einer festen Frage bzw. die Frage zum Mitentscheider): kein Assistent
  const appSchreibt = () => !!zug.partnerVor || !!zug.recall || !!zug.kalenderVoll || ((zw?.art === "antwort" || !!partnerJetzt) && !!zug.vorschlag);
  // Terminwunsch mehr als 7 Tage in der Zukunft (Ole, 22.11.2026): Wiedervorlage und Bestätigung der App, ohne Assistent
  if (fern && !zug.recall && !zug.vorschlag && !zug.partnerVor) await legeWiedervorlage(fern, latest?.body ?? null);

  // Zeit-Knopf (Payload slot:<ISO>, lib/whatsapp/knopf.ts): genau diese Zeit sofort buchen, ohne Assistent, auch ohne
  // bekannte E-Mail-Adresse (P2: erst reservieren, dann nach der Adresse fragen); ist sie belegt, bekommt der Assistent
  // den Hinweis (Entschuldigung und neuer Vorschlag)
  if (opts.knopfZeit && !upcoming && new Date(opts.knopfZeit).getTime() > Date.now() + 15 * 60 * 1000) {
    const r = await buche({ modus: "video", start: opts.knopfZeit });
    if (!zug.gebucht) {
      const note = `[Hinweis der App: ${r}]`;
      const last = messages[messages.length - 1];
      if (last?.role === "user" && typeof last.content === "string") last.content = `${last.content}\n\n${note}`;
      else messages.push({ role: "user", content: note });
    }
  }

  for (let i = 0; i < MAX_TOOL_ITERATIONS && !zug.gebucht && !appSchreibt(); i++) {
    const resp = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system,
      tools: TOOLS,
      messages,
    });

    const texts = resp.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text);
    const toolUses = resp.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );

    if (toolUses.length === 0) {
      finalText = texts.join("\n").trim();
      break;
    }

    // Assistant-Turn (inkl. Tool-Use) zurück in den Verlauf.
    messages.push({
      role: "assistant",
      content: resp.content as unknown as Anthropic.ContentBlockParam[],
    });

    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const tu of toolUses) {
      let content = "ok";
      if (tu.name === "record_qualification") {
        const input = tu.input as {
          zusammenfassung?: unknown;
          qualifiziert?: unknown;
          angaben?: unknown;
        };
        // Zahnzusatz: Knopfantworten nur als neutrales Produktinteresse speichern (Art. 9 DSGVO, erstanschreiben.ts)
        // Sicherheitsnetz: keine Gesundheitsangaben in Feldern, Zusammenfassung und Protokoll (lib/gesundheitsdaten.ts)
        const tier = istTierLead(lead?.source);
        const ohneGesundheit = angabenOhneGesundheit(istZahnLead(lead?.source) ? neutralZahnAngaben(input.angaben) : input.angaben, { tier });
        // Tierkranken: gewünschten Umfang (OP, voll, offen) einheitlich festhalten und am Lead speichern (lib/tkv-umfang.ts)
        // (auch im Privatschutz, wenn es um ein Tier geht)
        const tierWeg =
          istTierStrecke(lead?.source) ||
          (outreachProdukt(lead?.source)?.purpose === "outreach_privatschutz" &&
            /tierkranken|tier-?op|katze|kater|hund|pferd/i.test(JSON.stringify([ohneGesundheit, conversation.qualificationData, form.normal])));
        const tkv = tierWeg ? tkvAngabenNormal(ohneGesundheit) : null;
        const angaben = tkv ? tkv.angaben : ohneGesundheit;
        if (tkv?.umfang) await tkvUmfangMerken(lead?.id, tkv.umfang);
        if (typeof input.zusammenfassung === "string") input.zusammenfassung = ohneGesundheitsangaben(input.zusammenfassung, { tier });
        const prevData = (
          await prisma.conversation.findUnique({ where: { id: conversation.id }, select: { qualificationData: true } })
        )?.qualificationData;
        // Geburtsdatum prüfen (lib/whatsapp/geburt-chat.ts): unter 18, Zukunft oder über 100 nicht ungeprüft übernehmen
        const geburtWert = angaben && typeof angaben === "object" && !Array.isArray(angaben) ? (angaben as Record<string, unknown>).geburt : undefined;
        if (typeof geburtWert === "string" && geburtWert.trim()) {
          const schon = (
            await prisma.message.findMany({ where: { conversationId: conversation.id, direction: "internal", kind: GEBURT_MERKER }, select: { body: true } })
          ).flatMap((m) => {
            try {
              const x = JSON.parse(m.body ?? "{}") as GeburtMerker;
              return x && typeof x.art === "string" && typeof x.datum === "string" ? [x] : [];
            } catch {
              return [];
            }
          });
          const tierName = form.normal.find((x) => /tiername|name des tieres|name (der katze|des hundes|des pferdes)/i.test(x.label))?.value?.trim() || null;
          const g = geburtImChat({
            wert: geburtWert,
            tierLead: tier,
            tierBisher: typeof (angaben as Record<string, unknown>).tier === "string" ? ((angaben as Record<string, unknown>).tier as string) : (cleanQualificationData(prevData).tier ?? null),
            tierName: tierName && tierName.length <= 30 ? tierName : null,
            an: ansprache,
            person: person.nom,
            schon,
          });
          const ang = angaben as Record<string, unknown>;
          if (g.geburt === null) delete ang.geburt;
          else ang.geburt = g.geburt;
          if (g.tier) ang.tier = g.tier;
          if (g.merker) await persistInternal(conversation.id, GEBURT_MERKER, g.merker);
          if (g.hinweis) content = g.hinweis;
          if (g.frage || g.offen) geburt = { frage: g.frage ?? null, offen: !!g.offen, ...(g.buttons ? { buttons: g.buttons } : {}) };
        }
        await persistInternal(conversation.id, "qualification", { ...input, angaben }); // Audit-Log
        // Strukturierte Punkte zusätzlich zum Fließtext; neue Angaben ergänzen die bisherigen.
        // Mehrteilige Angaben (Kfz-Fahrer, Fahrzeugdaten, Gebäude): ein schon bekannter Teil geht nicht verloren (Fall Lohmann)
        const ganz = angaben && typeof angaben === "object" && !Array.isArray(angaben) ? teilangabenErhalten(cleanQualificationData(prevData), angaben as Record<string, unknown>) : angaben;
        const data = ganz !== undefined ? mergeQualificationData(prevData, ganz) : undefined;
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: {
            qualificationSummary:
              typeof input.zusammenfassung === "string"
                ? input.zusammenfassung
                : undefined,
            qualified: input.qualifiziert === true ? true : undefined,
            ...(data ? { qualificationData: data } : {}),
          },
        });
        logTestLead(lead, "qualification", {
          qualified: input.qualifiziert === true,
          fields: data && typeof data === "object" && !Array.isArray(data) ? Object.keys(data as Record<string, unknown>).length : 0,
        });
        // Kein Statuswechsel bei bloßer Qualifizierung: „In Beratung" zählt
        // als Termin. Erreicht ergibt sich im KPI aus der Chat-Antwort, der
        // Termin aus der Buchung (book_appointment → recordLeadProgress).
      } else if (tu.name === "get_available_slots") {
        try {
          const durationMin = await bookingDurationMin(conversation.customerId, conversation.leadId).catch(() => 30);
          // Wunschtag des Leads (Ole, 19.11.2026): kann er nur später, bekommt er den späteren Termin, statt wieder die nächsten Zeiten
          const ab = wunschTagAb((tu.input as { ab?: unknown }).ab);
          // Mehr als 7 Tage im Voraus (Ole, 22.11.2026): Wiedervorlage statt Zeiten, die App bestätigt dem Lead selbst
          const spaeter = !!ab && !upcoming && mehrAls7Tage(ab) && (await legeWiedervorlage(ab, latest?.direction === "inbound" ? (latest.body ?? null) : null));
          const slots: Slot[] = spaeter
            ? []
            : ab
              ? await suggestSlots(conversation.customerId, durationMin, 12, "lead", 14, conversation.leadId, ab)
              : await suggestSlots(conversation.customerId, durationMin, 12, "lead", 10, conversation.leadId);
          // Berater abwesend (Urlaub, Krank …): ab wann wieder Termine gehen – ohne Grund.
          const pausedUntil = spaeter ? null : await bookingPausedUntil(conversation.customerId, conversation.leadId).catch(() => null);
          const absenceNote = pausedUntil
            ? `\nHinweis: Termine sind erst ab ${fmtDayLong(pausedUntil)} möglich. Sag das dem Lead freundlich, wenn er früher möchte, ohne einen Grund zu nennen (keine Angaben zu Urlaub oder Krankheit).`
            : "";
          if (spaeter) {
            content = "Der Lead möchte erst später: Die App hat eine Wiedervorlage gelegt und bestätigt sie ihm selbst. Schreib nichts weiter.";
          } else if (slots.length === 0 && !upcoming && !pausedUntil) {
            // Kalender voll (Ole, 22.11.2026): Aufgabe für den Vermittler, der Lead hört „meldet sich persönlich“
            zug.kalenderVoll = { einleitung: null };
            content = "Keine freien Zeiten. Die App gibt dem Vermittler eine Aufgabe und schreibt dem Lead selbst, dass er sich persönlich meldet. Schreib nichts weiter.";
          } else if (slots.length === 0) {
            content =
              "Aktuell keine freien Slots in den nächsten Werktagen gefunden. Frage den Lead nach seiner Wunschzeit und nutze propose_appointment." + absenceNote;
          } else {
            content =
              "Freie Zeiten (für den Vorschlag termin_vorschlagen mit genau zwei start-Werten nutzen, an verschiedenen Tagen oder am selben Tag mindestens 3 Stunden auseinander; zum Buchen den exakten start-Wert an book_appointment übergeben):\n" +
              slots
                .map((s) => `- ${zeitKurz(new Date(s.start))} (start=${s.start})`)
                .join("\n") + absenceNote;
          }
        } catch (err) {
          console.error("[whatsapp bot] Slots", err);
          content =
            "Kalender ist für diesen Kunden nicht verbunden. Nutze stattdessen propose_appointment, um die Wunschzeit festzuhalten (ein Mensch trägt den Termin ein).";
        }
      } else if (tu.name === "book_appointment" && upcoming) {
        content =
          "NICHT gebucht: Der Lead hat bereits einen Termin (siehe System-Prompt). Bestätige diesen stattdessen.";
      } else if (tu.name === "book_appointment") {
        content = await buche(tu.input as { modus?: unknown; start?: unknown; email?: unknown });
      } else if (tu.name === "termin_vorschlagen" && upcoming && (tu.input as { verschieben?: unknown }).verschieben !== true) {
        // Doppelte Buchung verhindern (Ole, 21.11.2026): mit künftigem Termin keine neuen Vorschläge, außer zum Verschieben
        content = "NICHT gesendet: Der Lead hat bereits einen Termin (siehe System-Prompt). Bestätige diesen. Nur wenn er ausdrücklich verschieben möchte: termin_vorschlagen mit verschieben=true und danach reschedule_appointment.";
      } else if (tu.name === "termin_vorschlagen") {
        content = await schlageVor(tu.input as { starts?: unknown; erneut?: unknown; einleitung?: unknown });
      } else if (tu.name === "komplettcheck") {
        if (!upcoming) content = "Es gibt noch keinen Termin.";
        else if (stand && strecke.komplettcheckErledigt(stand)) {
          // Schon beantwortet (meist per Knopf): kein zweites Mal vermerken. Sonst endete der Zug ohne Antwort, weil
          // komplettcheckAntwort den doppelten Aufruf still schluckt (Live-Test 18.11.2026: Antwort aufs Geburtsdatum
          // blieb 7 Min. liegen, bis der Lead erneut schrieb).
          content = "Der Komplettcheck ist schon vermerkt. Ruf komplettcheck nicht noch einmal auf, sondern antworte auf die letzte Nachricht des Leads.";
        } else {
          zug.komplett = (tu.input as { ja?: unknown }).ja === true;
          content = "Vermerkt. Die App schickt die nächste Nachricht selbst. Schreib nichts weiter.";
        }
      } else if (tu.name === "termin_zugesagt") {
        // Zusage-Frage offen (Splittest termin_zusage, Fassung b): frei formulierte Zusage wie „Ja, sicher“
        if (zusageWartet && !bestaetigenOffen) zug.zusage = true;
        // Adresse am Schluss bestätigt: Einladung (einmal), Termin zugesagt, Antwort der App (termin-strecke.ts)
        else zug.emailOk = true;
        content = "Erledigt. Die App antwortet dem Lead selbst. Schreib nichts weiter.";
      } else if (tu.name === "update_email") {
        const neu = String((tu.input as { email?: unknown }).email ?? "").trim().toLowerCase();
        if (!EMAIL_RE.test(neu)) {
          content = "Ungültige E-Mail-Adresse. Frag kurz nach der richtigen.";
        } else {
          // Bisherige Adresse nicht verwerfen, sondern als weitere E-Mail behalten (Ole, 17.11.2026, lib/lead-emails.ts)
          if (upcoming) {
            zug.email = neu;
            content = "Erledigt. Die App antwortet dem Lead selbst. Schreib nichts weiter.";
          } else {
            await strecke.emailUebernehmen(conversation.id, neu);
            content = "Gespeichert. Sag dem Lead kurz, dass die Adresse übernommen ist.";
          }
        }
      } else if (tu.name === "cancel_appointment") {
        if (!upcoming) {
          content = "Es gibt keinen offenen Termin, der abgesagt werden könnte.";
        } else {
          try {
            // Nachfassen erst nach 2 Std.: der Assistent bietet gleich selbst einen neuen Termin an (lib/absage-nachfassen.ts)
            await cancelAppointment(upcoming.id, conversation.customerId, "lead", true, { nachfassenNachMin: ABSAGE_IM_CHAT_VERZOEGERUNG_MIN });
            await persistInternal(conversation.id, "appointment_cancelled", {
              via: "whatsapp",
              grund: (tu.input as { grund?: unknown }).grund ?? null,
            });
            content = `Termin am ${formatSlotDE(upcoming.startsAt.toISOString())} wurde abgesagt; alle Teilnehmer erhalten eine Absage. Bestätige das dem Lead kurz und freundlich und biete an, jederzeit einen neuen Termin zu finden.`;
          } catch (err) {
            console.error("[whatsapp bot] Absage", err);
            content = "Absage fehlgeschlagen. Sag dem Lead, dass sich das Team kurz meldet.";
          }
        }
      } else if (tu.name === "reschedule_appointment") {
        const input = tu.input as { start?: unknown; modus?: unknown };
        const start = typeof input.start === "string" ? input.start : "";
        if (!upcoming) {
          content = "Es gibt keinen offenen Termin. Nutze stattdessen book_appointment.";
        } else if (!start || Number.isNaN(new Date(start).getTime())) {
          content = "Ungültiger start-Wert. Hole zuerst get_available_slots.";
        } else {
          try {
            const res = await rescheduleAppointment({
              appointmentId: upcoming.id,
              customerId: conversation.customerId,
              start,
              mode: input.modus === "video" ? "video" : input.modus === "phone" ? "phone" : undefined,
              by: "lead",
            });
            await persistInternal(conversation.id, "appointment_rescheduled", {
              von: upcoming.startsAt.toISOString(),
              auf: res.start,
            });
            zug.verschoben = true;
            content =
              `Termin verschoben auf ${formatSlotDE(res.start)}` +
              (res.meetUrl ? `. Video-Link: ${res.meetUrl}` : "") +
              ". Eine neue Kalendereinladung ist unterwegs. Bestätige dem Lead die neue Zeit.";
          } catch (err) {
            if (err instanceof SlotBusyError) {
              content =
                "Diese Zeit ist inzwischen belegt: NICHT verschoben. Hole mit get_available_slots neue Zeiten.";
            } else {
              console.error("[whatsapp bot] Verschieben", err);
              content = "Verschieben fehlgeschlagen. Sag dem Lead, dass sich das Team kurz meldet.";
            }
          }
        }
      } else if (tu.name === "handover_to_advisor") {
        const grund =
          typeof (tu.input as { grund?: unknown }).grund === "string"
            ? ((tu.input as { grund: string }).grund)
            : "Lead möchte mit dir sprechen";
        await persistInternal(conversation.id, "handover", tu.input);
        await flagAttention(conversation.id, grund);
        content =
          "Übergabe erfolgt, der Berater ist benachrichtigt. Sag dem Lead kurz und freundlich, dass sich der Berater persönlich bei ihm meldet. Mach keine Zusagen zu Preisen oder Tarifen.";
      } else if (tu.name === "schon_abgeschlossen") {
        const aussage = typeof (tu.input as { aussage?: unknown }).aussage === "string" ? (tu.input as { aussage: string }).aussage : null;
        await persistInternal(conversation.id, "abschluss_gemeldet", tu.input);
        const r = conversation.leadId
          ? await (await import("@/lib/abschluss-server")).meldeAbschlussVomLead(conversation.leadId, { conversationId: conversation.id, aussage }).catch((e) => {
              console.error("[whatsapp bot] Abschluss gemeldet", e);
              return "kein_lead" as const;
            })
          : "kein_lead";
        if (r === "kein_lead") await flagAttention(conversation.id, `Meldet Abschluss${aussage ? `: „${aussage.slice(0, 80)}“` : ""}`);
        content = `${person.nom} ist informiert und meldet sich bei Bedarf. Bedanke dich kurz und herzlich für die Rückmeldung (ein bis zwei Sätze, keine Frage). Sag nicht, dass etwas eingetragen oder bestätigt ist, und mach keine Zusagen zu Police, Unterlagen oder Beiträgen.`;
      } else if (tu.name === "schedule_followup") {
        const input = tu.input as { zeitpunkt?: unknown; anlass?: unknown };
        const at = typeof input.zeitpunkt === "string" ? parseBerlinTime(input.zeitpunkt) : null;
        if (!conversation.leadId) {
          content = "Wiedervorlage nicht möglich (kein Lead verknüpft). Sag dem Lead, dass sich der Berater meldet, und nutze handover_to_advisor.";
        } else if (!at) {
          content = "Ungültiger Zeitpunkt. Gib ihn als ISO 8601 mit Zeitzone an, z. B. 2026-11-16T10:00:00+01:00.";
        } else {
          const seq = await scheduleBotRecall(conversation.leadId, at, typeof input.anlass === "string" ? input.anlass : null);
          await persistInternal(conversation.id, "followup_scheduled", { at: seq?.nextAt?.toISOString() ?? null, anlass: input.anlass ?? null });
          content = seq?.nextAt
            ? `Wiedervorlage gelegt: Du meldest dich ${formatSlotDE(seq.nextAt.toISOString())} Uhr. Bestätige dem Lead kurz und freundlich, wann du dich meldest. Stell jetzt keine weitere Frage.`
            : "Wiedervorlage nicht möglich. Sag dem Lead, dass sich der Berater meldet.";
        }
      } else if (tu.name === "propose_appointment") {
        await persistInternal(conversation.id, "appointment_proposal", tu.input);
        logTestLead(lead, "appointment wish recorded");
      }
      toolResults.push({
        type: "tool_result",
        tool_use_id: tu.id,
        content,
      });
    }
    messages.push({ role: "user", content: toolResults });
  }

  // Iterationslimit erreicht, aber noch keine Antwort (z. B. nach mehreren
  // Tool-Aufrufen): einmal ohne Tool-Nutzung nachfragen, damit der Lead
  // garantiert eine Antwort/Bestätigung bekommt.
  // Nur „Danke“, „ok“, 👍 (Fall Zosel, Ole 29.11.2026: danach kam die vorige Nachricht noch einmal): keine Frage und keine
  // Wiederholung; schreibt der Assistent nichts, bleibt es dabei (kein Rückfall-Aufruf, kein Sicherheitsnetz)
  const nurDank = latest?.direction === "inbound" && !opts.anstoss && istNurDank(latest.body);
  if (!finalText && !nurDank && !zug.gebucht && !zug.vorschlag && !zug.partnerVor && !zug.recall && !zug.kalenderVoll && zug.komplett === null && !zug.zusage) {
    const resp = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system,
      tools: TOOLS,
      tool_choice: { type: "none" },
      messages,
    });
    finalText = resp.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
  }

  if (nurDank && finalText.includes("?")) {
    await persistInternal(conversation.id, "dank_frage_entfernt", { original: finalText.slice(0, 300) });
    finalText = "";
  }

  // Geburtsdatum unbrauchbar: die App fragt wörtlich nach, statt den Assistenten frei formulieren zu lassen; als offen
  // notiert: keine erneute Frage nach dem Geburtsdatum (Ole, 19.11.2026)
  if (geburt?.frage) finalText = geburt.frage;
  else if (geburt?.offen && finalText) finalText = ohneGeburtsFrage(finalText, ansprache);
  // Angebotsfragen nach der Buchung: keine Dank-Floskel bei jeder Frage, keine erneute Terminbestätigung (Ole, 22.11.2026)
  if (upcoming && angebotsphase && finalText && !geburt?.frage) {
    const { angebotsfrageEntschlackt } = await import("@/lib/whatsapp/gespraech");
    finalText = angebotsfrageEntschlackt(finalText, outbound.at(-1)?.body ?? null);
  }

  // Komplettcheck vom Assistenten erkannt (Lead hat getippt statt geklickt): die App schickt Vertragsfrage bzw. Abschluss
  if (zug.komplett !== null) {
    await strecke.komplettcheckAntwort(conversation.id, zug.komplett);
    logTestLead(lead, "komplettcheck", { ja: zug.komplett });
    return;
  }
  // Zusage frei formuliert (vom Assistenten erkannt): die App antwortet wie nach „Ja, sicher“
  if (zug.zusage) {
    await strecke.zusageAntwort(conversation.id, "ja");
    logTestLead(lead, "zusage erkannt");
    return;
  }
  // Adresse genannt bzw. am Schluss bestätigt (vom Assistenten erkannt): die App antwortet und lädt ein
  if (zug.email && (await strecke.emailAntwort(conversation.id, zug.email))) {
    logTestLead(lead, "email genannt");
    return;
  }
  if (zug.emailOk) {
    if (!(await strecke.emailBestaetigt(conversation.id)) && upcoming) {
      await prisma.appointment.update({ where: { id: upcoming.id }, data: { confirmedAt: new Date() } });
      await sendWhatsAppMessage({ customerId: conversation.customerId, to: conversation.contactPhone, body: zusageDank(ansprache, person, upcoming.startsAt), sentBy: "bot" });
    }
    logTestLead(lead, "email bestaetigt");
    return;
  }

  // Video-Link nur mit Kontext (Fall Lohmann, Ole 27.11.2026: „Vielen Dank! Den Link finden Sie hier: …“ kam mitten in der
  // Vorbereitung statt der Bitte um die Unterlagen): Den Link schickt nur die App, mit Termin und Uhrzeit, und nur auf
  // ausdrückliche Frage; sonst steht er in der Buchungsnachricht und in den Erinnerungen (Vortag, 15 Min. vorher).
  let linkText: string | null = null;
  if (upcoming?.mode === "video" && upcoming.meetUrl && !zug.gebucht && !zug.verschoben) {
    const { fragtNachVideoLink, ohneTerminLink, videoLinkText } = await import("@/lib/whatsapp/gespraech");
    if (latest?.direction === "inbound" && !opts.anstoss && fragtNachVideoLink(latest.body)) linkText = videoLinkText(ansprache, person, upcoming.startsAt, upcoming.meetUrl);
    if (finalText && (linkText || finalText.includes(upcoming.meetUrl))) {
      const ohne = ohneTerminLink(finalText, upcoming.meetUrl);
      if (ohne !== finalText) await persistInternal(conversation.id, "link_entfernt", { original: finalText.slice(0, 300) });
      finalText = ohne;
    }
    if (linkText) finalText = [finalText, linkText].filter(Boolean).join("\n\n");
  }

  // Gebucht: kurze Buchungsnachricht (Termin fett, Link), danach als eigene Nachricht der Komplettcheck (Reihenfolge P2,
  // Ole 17.11.2026; die Adresse für die Einladung kommt erst am Schluss)
  let zweite: { text: string; buttons: Knopf[] | null; merker?: string; daten?: Record<string, unknown>; liste?: { knopf: string; zeilen: Knopf[] } | null } | null = null;
  let knoepfe: Knopf[] | null = null;
  /** Nachricht der Strecke statt eigener Worte des Assistenten (Merker nach dem Senden) */
  let schritt: import("@/lib/whatsapp/termin-strecke").Schritt | null = null;
  /** Zusage-Frage in der Buchungsnachricht (Splittest termin_zusage, Fassung b): Merker nach dem Senden */
  let zusageGefragt = false;
  const gebucht = zug.gebucht;
  if (gebucht) {
    const fresh = await prisma.conversation.findUnique({ where: { id: conversation.id }, select: { qualificationData: true } });
    const buchung = { an: ansprache, start: gebucht.start, mode: gebucht.mode, meetUrl: gebucht.meetUrl, person, ort: gebucht.ort };
    finalText = buchungsText(buchung);
    // Splittest termin_zusage (Ole, 20.11.2026, lib/experimente.ts): Zuteilung nur hier, Einheit Lead-ID. Fassung b: die
    // Bestätigung endet mit der Zusage-Frage und Knöpfen, Komplettcheck bzw. Tierfrage erst nach dem Tipp (bzw. nach
    // 1 Std. ohne Tipp, termin-strecke.ts runStreckeAbschliessen); Fassung a wie bisher.
    const zusageVariante = conversation.leadId ? await import("@/lib/experimente").then((m) => m.variante("termin_zusage", conversation.leadId)).catch(() => "a" as const) : "a";
    // Tierkranken: zuerst die Tierfragen (Gesundheit), sonst der Komplettcheck
    const sk = await strecke.streckenKontext(conversation.id).catch(() => null);
    if (zusageVariante === "b") {
      finalText = buchungsTextMitZusage(buchung);
      knoepfe = ZUSAGE_KNOEPFE;
      zusageGefragt = true;
    } else if (sk?.termin) zweite = await strecke.ersteNachBuchung(sk);
    else {
      const k = strecke.komplettcheckNachricht({ an: ansprache, person, familie: istFamilie(form.normal, fresh?.qualificationData), variante: await strecke.komplettcheckVariante(conversation.leadId ?? conversation.id), source: lead?.source ?? null });
      zweite = { text: k.text, buttons: k.buttons, merker: strecke.STRECKE.komplettFrage };
    }
  } else if (zug.partnerVor) {
    finalText = zug.partnerVor.text;
    knoepfe = PARTNER_KNOEPFE;
  } else if (zug.recall) {
    // Terminwunsch mehr als 7 Tage in der Zukunft (Ole, 22.11.2026): kurze Bestätigung der Wiedervorlage
    finalText = wiedervorlageText(ansprache, person, zug.recall.am);
    knoepfe = null;
  } else if (zug.kalenderVoll) {
    // Kalender voll (Ole, 22.11.2026): Aufgabe (Wiedervorlage heute) und Hinweis im Chat für den Vermittler, kein
    // Nachfassen mit Zeiten mehr; der Lead hört, dass der Vermittler sich persönlich meldet
    finalText = kalenderVollText(ansprache, person, zug.kalenderVoll.einleitung);
    knoepfe = null;
    if (conversation.leadId) {
      const { createCallTask, KALENDER_VOLL_AUFGABE, stopSequences } = await import("@/lib/lead-sequences");
      await stopSequences(conversation.leadId, "Kalender voll: Vermittler meldet sich persönlich").catch(() => 0);
      await createCallTask(conversation.leadId, KALENDER_VOLL_AUFGABE, new Date()).catch((e) => console.error("[whatsapp bot] Aufgabe Kalender voll", e));
    }
    await flagAttention(conversation.id, "Kalender voll: keine freien Zeiten für einen Terminvorschlag, bitte persönlich melden").catch((e) => console.error("[whatsapp bot] Hinweis Kalender voll", e));
    await persistInternal(conversation.id, "kalender_voll", { einleitung: !!zug.kalenderVoll.einleitung });
    // Assistent pausieren wie bei der Übergabe an den Menschen (Ole, 24.11.2026): Der Vermittler übernimmt die
    // Terminsuche. Sonst antwortet der Assistent auf jede weitere Höflichkeit („Danke“, „Dankeschön“) erneut mit
    // „… meldet sich persönlich …“ (Produktionsfehler 24.11.2026: Lead doppelt bedankt).
    await prisma.conversation.update({ where: { id: conversation.id }, data: { botActive: false } }).catch((e) => console.error("[whatsapp bot] Pause Kalender voll", e));
    logTestLead(lead, "kalender voll, aufgabe für den vermittler");
  } else if (zug.vorschlag) {
    finalText = zug.vorschlag.text;
    knoepfe = terminKnoepfe(zug.vorschlag.starts);
  } else if (upcoming && angebotsphase && folgeVorher.length && stand && !stand.abschlussAt && !stand.vertragsfrageAt && !stand.policenBitteAt) {
    // Letzte Angebotsfrage beantwortet: statt eigener Worte des Assistenten die nächste Nachricht der App (bei
    // Komplettcheck „Ja“ die Vertragsfrage, sonst die Policen-Bitte bzw. der Schluss). Auch ohne Text des Assistenten
    // (Produktionsfehler 22.11.2026: nach „Geleast“ blieb der Chat stumm, weil der Assistent nichts schrieb); fehlt eine
    // Angebotsfrage noch und der Assistent schweigt, stellt die App sie selbst.
    const k = await strecke.streckenKontext(conversation.id);
    const offen = k?.termin?.id === upcoming.id ? strecke.offeneAngebotsfragen(k) : null;
    if (k && offen && !offen.length) {
      schritt = await strecke.naechsterSchritt(k, { einleitung: "Danke!" });
      if (schritt) {
        // Frage nach dem Link (Fall Lohmann): mit Kontext vor dem nächsten Schritt, nicht stattdessen
        if (linkText) prefix.push(linkText);
        finalText = schritt.text;
        knoepfe = schritt.buttons;
      }
    } else if (offen?.length && !finalText.includes("?") && !nurDank) {
      // Angebotsfrage offen, der Assistent fragt nichts (schweigt bzw. schließt ab): die App stellt sie selbst, damit die
      // Strecke nicht stehen bleibt (Fall Lohmann, 27.11.2026)
      const frage = ansprache === "du" ? offen[0].du : offen[0].sie;
      finalText = [finalText, frage].filter(Boolean).join("\n\n");
      knoepfe = knoepfeFuerText(frage, offen);
    } else if (finalText) {
      knoepfe = knoepfeFuerText(finalText, folgeVorher);
    }
  } else {
    knoepfe = knoepfeFuerText(finalText, folgeVorher);
    const abschlussDa = !!stand?.abschlussAt || outbound.some((m) => KALENDER_FRAGE_RE.test(m.body ?? "") || EMAIL_BESTAETIGEN_RE.test(m.body ?? ""));
    if (upcoming && stand && !stand.komplettFrageAt && !abschlussDa && !knoepfe) {
      // Termin, Strecke noch nicht begonnen (z. B. über die Buchungsseite gebucht): danach der Komplettcheck bzw. bei
      // Tierkranken die (offene) Tierfrage
      const sk = await strecke.streckenKontext(conversation.id).catch(() => null);
      // Zusage-Frage offen bzw. „Lieber andere Zeit“ und noch nicht verlegt (Splittest termin_zusage): noch keine Frage
      // der Strecke (die kommt nach dem Tipp, nach dem Verlegen bzw. ohne Tipp nach 1 Std.)
      // Frage nach der Vorbereitung (Bestätigung ab v5, Ole 26.11.2026): erst nach „Ja, gern“; nach „Lieber im Termin“
      // bzw. „Rest im Termin“ keine Fragen der Strecke mehr
      const vb = await strecke.vorbereitungStand(conversation.id, upcoming.id);
      const vorbereitungWartet = (!!vb.frageAt || !!vb.nachfrageAt || !!vb.antwort) && vb.antwort?.art !== "ja";
      if (sk?.termin?.id === upcoming.id && (zusageWartet || zusageAndere || vorbereitungWartet)) zweite = null;
      else if (sk?.termin?.id === upcoming.id) zweite = await strecke.ersteNachBuchung(sk);
      else {
        const k = strecke.komplettcheckNachricht({ an: ansprache, person, familie: istFamilie(form.normal, conversation.qualificationData), variante: await strecke.komplettcheckVariante(conversation.leadId ?? conversation.id), source: lead?.source ?? null });
        zweite = { text: k.text, buttons: k.buttons, merker: strecke.STRECKE.komplettFrage };
      }
    } else if (upcoming && stand && strecke.policenBitteOffen(stand) && latest?.direction === "inbound" && latest.createdAt > stand.policenBitteAt! && !knoepfe) {
      // Lead hat auf die Policen-Bitte geschrieben (statt Knopf): nach der Antwort des Assistenten der Schluss
      const k = await strecke.streckenKontext(conversation.id);
      if (k?.termin?.id === upcoming.id) {
        await strecke.merke(conversation.id, strecke.STRECKE.policenAntwort, { appointmentId: upcoming.id, art: "text" });
        const s2 = await strecke.naechsterSchritt(k, { vertraegeUeberspringen: true, policenUeberspringen: true });
        if (s2) {
          zweite = { text: s2.text, buttons: s2.buttons };
          schritt = s2;
        }
      }
    }
  }
  // Rückfrage zum Geburtsdatum mit Vorschlag (Tippfehler): Knöpfe [Ja, genau] [Anderes Datum] bzw. beide Daten
  if (geburt?.buttons && finalText === geburt.frage) knoepfe = geburt.buttons;

  if (finalText) {
    // Harte Sperre: keine Versicherer, Tarife, Preise, Vergleiche oder Eignungsaussagen (lib/whatsapp/beratungs-sperre.ts)
    const hits = beratungsTreffer(finalText, [customer?.name, firm, advisorName]);
    if (hits.length) {
      await persistInternal(conversation.id, "advice_blocked", { original: finalText, treffer: hits });
      finalText = sichereAntwort(ansprache, person.nom, !!upcoming);
      knoepfe = null;
      if (!zweite) schritt = null;
      zug.vorschlag = null;
      zug.partnerVor = null;
    }
    // Nie als Mensch ausgeben (KI-VO Art. 50; Ole, 24.11.2026): Sicherheitsnetz hinter den Regeln im System-Prompt.
    // Behauptet eine Antwort, ein Mensch bzw. keine KI zu sein, geht stattdessen die ehrliche Antwort raus
    // (lib/whatsapp/ki-hinweis.ts gibtSichAlsMenschAus).
    if (gibtSichAlsMenschAus(finalText)) {
      await persistInternal(conversation.id, "ki_ehrlich", { original: finalText });
      finalText = ehrlicheAntwort(ansprache, names);
      knoepfe = null;
      if (!zweite) schritt = null;
      zug.vorschlag = null;
      zug.partnerVor = null;
    }
    // Vermittler-Nennung (Ole, 17.11.2026): gesiezt nie „Vorname Nachname“, sondern „Herr/Herrn Nachname“
    finalText = vermittlerNennungKorrigieren(finalText, { voll: who.vermittler.name || advisorName, person, an: ansprache });
    await erstinfoNachholen();
    // Policen erst nach der Buchung (Ole, 20.11.2026: „Das Bitten um die Police sollte eigentlich später kommen“): vor
    // dem Termin keine Einladung mehr; die Termin-Strecke bittet nach der Buchung genau einmal (P2), mit dem
    // Upload-Formular (POLICEN_FLOW) bzw. Bitte und Einwilligung. lib/policen/assistent.ts einladungJetzt bleibt für Tests.
    // Policen-Strecke v2 (POLICEN_FLOW): statt der Einleitung die Chat-Nachricht mit Formular (lib/policen/flow). Scheitert
    // das Senden (Produktionsfehler 19.11.2026), nie ohne Antwort: Fehler an Sentry, Flow für den Kunden gestört und
    // sofort die bisherige Bitte mit Einwilligung (bzw. der nächste Schritt) als normale Antwort unten.
    let flowSent: { messageId: string | null } | null = null;
    if (schritt?.flow) {
      const r = await import("@/lib/policen/flow/server")
        .then((m) => m.sendeFlowNachrichtSicher(conversation.id, "bitte", { vorweg: prefix.filter(Boolean).join("\n\n") || null }))
        .catch(() => ({ gesendet: null, fehler: true, vorwegGesendet: false }));
      if (r.gesendet) flowSent = r.gesendet;
      else {
        if ("vorwegGesendet" in r && r.vorwegGesendet) prefix.splice(0);
        const k = await strecke.streckenKontext(conversation.id).catch(() => null);
        const alt = k?.termin ? await strecke.rueckfallSchritt(k, schritt.text) : null;
        logTestLead(lead, "policen flow rückfall", { alt: !!alt });
        schritt = alt;
        if (alt) {
          finalText = alt.text;
          knoepfe = alt.buttons;
        } else knoepfe = null;
      }
    }
    // Abgelöst (der Nachholer hat für diese Nachricht übernommen, weil dieser Zug zu lange lief): nicht doppelt antworten
    if (!flowSent && ctl.eingangId && (await import("@/lib/whatsapp/bot-stumm").then((m) => m.zugAbgeloest(ctl.eingangId!, ctl.versuch)))) {
      logTestLead(lead, "zug abgeloest, keine antwort");
      return;
    }
    const sent = flowSent ?? (await sendWhatsAppMessage({
      customerId: conversation.customerId,
      to: conversation.contactPhone,
      body: [...prefix, finalText].join("\n\n"),
      sentBy: "bot",
      buttons: knoepfe,
    }));
    logTestLead(lead, "bot reply sent", { waMessageId: sent.messageId ?? "none", blocked: hits.length > 0, buttons: knoepfe?.length ?? 0 });
    // Merker: Zusage-Frage gestellt (nur wenn die Knöpfe mitgingen, nicht nach der Beratungssperre)
    if (zusageGefragt && gebucht && knoepfe === ZUSAGE_KNOEPFE) await persistInternal(conversation.id, strecke.STRECKE.zusageFrage, { appointmentId: gebucht.appointmentId });
    // Merker: Terminvorschlag (Zeiten fürs Nachfassen und für „die erste passt“), Komplettcheck gefragt
    if (zug.vorschlag) await persistInternal(conversation.id, strecke.STRECKE.vorschlag, { starts: zug.vorschlag.starts });
    // Merker: Frage „Entscheidet noch jemand mit?“ vor dem Terminvorschlag (Antwort, Nachholen nach 30 Min.)
    if (zug.partnerVor && knoepfe === PARTNER_KNOEPFE) await persistInternal(conversation.id, strecke.STRECKE.partnerVorFrage, { bekannt: zug.partnerVor.bekannt });
    if (schritt && upcoming) await strecke.merkeSchritt(conversation.id, upcoming.id, schritt);
    // Policen-Bitte: die Einwilligung als eigene Nachricht direkt danach (lib/policen/bitte.ts, Rechtsprüfung A1)
    if (schritt?.folge && !zweite) await strecke.sendeFolge({ customerId: conversation.customerId, phone: conversation.contactPhone }, schritt.folge);
    // Nach der Buchung als eigene Nachricht: Komplettcheck (nie in der Buchungsnachricht) bzw. der Schluss
    if (zweite) {
      await sendWhatsAppMessage({ customerId: conversation.customerId, to: conversation.contactPhone, body: zweite.text, sentBy: "bot", buttons: zweite.buttons, liste: zweite.liste ?? null });
      if (zweite.merker) {
        const appt = await prisma.appointment.findFirst({ where: { conversationId: conversation.id, status: "booked", startsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" }, select: { id: true } });
        if (appt) await persistInternal(conversation.id, zweite.merker, { appointmentId: appt.id, ...(zweite.daten ?? {}) });
      }
      logTestLead(lead, "strecke sent", { merker: zweite.merker ?? null });
    }
    // Erstinformation als PDF (§ 16 VersVermV), einmal je Unterhaltung, sobald das Fenster offen ist; Rückfall Link
    // (lib/whatsapp/erstinfo-pdf.ts)
    await sendErstinfo({ conversationId: conversation.id, an: ansprache, advisorName: person.dat });
    // Antwortet der Lead nicht mehr: nach wenigen Stunden nachfassen (lib/lead-sequences.ts, „Chat ruht“; nach einem
    // Terminvorschlag mit denselben Zeit-Knöpfen). Nicht nach Wiedervorlage bzw. Kalender voll (Ole, 22.11.2026)
    if (conversation.leadId && !zug.recall && !zug.kalenderVoll) await restartSilentSequence(conversation.leadId).catch((e) => console.error("[lead-sequences silent]", e));
  }
}
