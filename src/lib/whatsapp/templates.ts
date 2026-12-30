// System-Nachrichten (Erstanschreiben, Buchungsbestätigung, Erinnerung).
// WhatsApp erlaubt Freitext nur im 24h-Service-Fenster (nach der letzten
// Nachricht des Kontakts). Außerhalb muss eine von Meta freigegebene Vorlage
// verwendet werden. sendWhatsAppNotice wählt automatisch:
//   Fenster offen → Freitext (Inhalt wie die Vorlage bzw. schon die vorgemerkte nächste Fassung, NAECHSTE_FASSUNG;
//                   keine Vorlagenkosten), mit Knöpfen als interaktive Nachricht
//   Fenster zu    → freigegebene Vorlage des Kunden für diesen Zweck
//
// Anrede-Zeile (Ole, 14.11.2026; Regel in lib/ansprache.ts → anredeZeile):
//   Du-Fassung        „Hallo {{1}}, …“             {{1}} = Vorname
//   Sie-Fassung       „Guten Tag {{1}}, …“         {{1}} = „Frau Schneider“ bzw. „Julia Schneider“
//   Sie ohne Namen    „Guten Tag, …“               (kein Namensplatzhalter; die übrigen rücken auf)
// Meta erlaubt keine leeren Parameter und keinen Platzhalter ganz am Anfang oder Ende. Ohne
// Nachnamen gibt es daher keine „Guten Tag {{1}}“-Nachricht mit leerem Wert, sondern die eigene
// Fassung ohne Namen. Weitere Parameter je Zweck (nach dem Namen): siehe REST_PARAMS.
//
// Verkaufsstärker (Ole, 15.11.2026, v4): eine Nachricht, ein Ziel, kurz. Wo eine Antwort erwartet wird, gibt es
// Schnellantwort-Knöpfe (TEMPLATE_BUTTONS; Antworten verarbeitet lib/whatsapp/knopf.ts). Das Erstanschreiben
// stellt je Produkt direkt die erste, leichte Frage und trägt die Erstinformation als PDF im Kopf (TEMPLATE_HEADER).
// Bis zu zwei Fassungen je Vorlage (TEMPLATE_BODY_B) für A/B-Tests (lib/whatsapp/ab-test.ts).
//
// Erstanschreiben v5 (Ole, 16.11.2026, conversion-optimiert, lib/whatsapp/erstanschreiben.ts): eine Begrüßung
// „Hallo {{1}},“ (Sie: {{1}} = „Herr Müller“, Du: Vorname; ohne Nachnamen „Hallo,“), Dank mit Produkt, ein Satz mit
// „digitaler KI-Assistent von [Kurzname]“ und Nutzen, die erste Frage als letzte Zeile (ab v7 nicht fett). Kein „Mensch“-Angebot,
// kein „berate nicht zu Tarifen“ (regelt der Assistent im Gespräch). PDF der Erstinformation weiter im Kopf.

import { decryptSecret } from "@/lib/encryption";
import { prisma } from "@/lib/prisma";
import { anredeName, anredeZeile, asAnsprache, kontaktParts, type Ansprache, type AnredeKontakt, type Salutation } from "@/lib/ansprache";
import { vermittlerName, type VermittlerName } from "@/lib/vermittler-nennung";
import { sendButtons, sendTemplate, sendText } from "@/lib/whatsapp/dialog360";
import { WhatsAppNoConsentError, WhatsAppOptOutError, WhatsAppUnavailableError } from "@/lib/whatsapp/stopp";
import { ERSTINFO_KOPF, hasKiHinweis, KI_FUSSZEILE, KI_KENNZEICHEN, mitKiZeile } from "@/lib/whatsapp/ki-hinweis";
import { ERSTANSCHREIBEN_V10, erstanschreibenV10, erstanschreibenV11, istKfzZweck, ERSTINFO_FOOTER_V10, ERSTINFO_FOOTER_V12, ERSTINFO_FOOTER_V9 } from "@/lib/whatsapp/erstanschreiben";

export type NoticePurpose =
  | "outreach"
  | "outreach_tkv"
  | "outreach_zahn"
  | "outreach_pkv"
  | "outreach_privatschutz"
  | "outreach_hausrat"
  // Kfz je Anlass (Ole, 21.11.2026, erstanschreiben.ts KFZ_ZWECKE)
  | "outreach_kfz"
  | "outreach_kfz_wechsel"
  | "outreach_kfz_neu"
  // Kindersparplan (Ole, 28.12.2026, erstanschreiben.ts istKindersparplanProdukt)
  | "outreach_kindersparplan"
  | "booking_confirmation"
  // Nachfassen nach etwa 3 Stunden, wenn der Lead auf die Frage in der Bestätigung (ab v5) nicht geantwortet hat (Ole, 26.11.2026)
  | "booking_prep_nudge"
  | "reminder"
  | "reminder_soon"
  | "reminder_start"
  | "appt_waiting"
  | "appt_halbzeit"
  | "reschedule"
  | "followup"
  | "followup_nudge"
  | "followup_offer"
  | "followup_offer_selbst"
  | "offer_send"
  | "offer_bedenkzeit"
  | "followup_noshow"
  // Nachfassen nach Absage durch den Lead (Ole, 23.11.2026: „Ja einreichen“, lib/absage-nachfassen.ts)
  | "followup_absage"
  | "followup_last"
  | "glueckwunsch"
  | "campaign_cross_sell"
  | "campaign_review"
  | "campaign_birthday"
  | "campaign_renewal"
  | "review_request"
  | "referral_request"
  | "referral_thanks"
  | "referral_update"
  // Maklervollmacht per WhatsApp (nur Makler, lib/maklervollmacht/whatsapp.ts)
  | "maklervollmacht"
  | "maklervollmacht_erinnerung"
  // Telefontermin nicht erreicht (Ole, 19.12.2026, lib/termin-strecke-texte.ts): „… hat Sie gerade angerufen“
  | "termin_nicht_erreicht"
  // Erinnerungen mit Angebot und persönliche Nachricht am Termintag (Ole, 20.12.2026, lib/termin-zusage.ts)
  | "reminder_angebot"
  | "reminder_soon_angebot"
  | "termin_morgen";

export const PURPOSE_LABELS: Record<NoticePurpose, string> = {
  outreach: "Erstanschreiben (ohne Produkt)",
  outreach_tkv: "Erstanschreiben Tierkrankenversicherung",
  outreach_zahn: "Erstanschreiben Zahnzusatz",
  outreach_pkv: "Erstanschreiben private Krankenversicherung",
  outreach_privatschutz: "Erstanschreiben Privatschutz",
  outreach_hausrat: "Erstanschreiben Hausrat (nur Hausrat angefragt)",
  outreach_kfz: "Erstanschreiben Kfz (Anlass offen)",
  outreach_kfz_wechsel: "Erstanschreiben Kfz (Wechsel, jetziges Auto)",
  outreach_kfz_neu: "Erstanschreiben Kfz (neues Auto)",
  outreach_kindersparplan: "Erstanschreiben Kindersparplan",
  booking_confirmation: "Buchungsbestätigung",
  booking_prep_nudge: "Terminvorbereitung: Nachfrage nach etwa 3 Stunden",
  reminder: "Termin-Erinnerung",
  reminder_soon: "Termin gleich: passt alles?",
  reminder_start: "Termin in 15 Minuten: Link zum Videoraum",
  appt_waiting: "Vermittler wartet im Videoraum",
  appt_halbzeit: "Halbzeit-Erinnerung (langer Vorlauf)",
  reschedule: "Termin verschoben",
  followup: "Nachfassen mit zwei Terminvorschlägen",
  followup_nudge: "Nachfassen: kurze Nachfrage (Chat ruht)",
  followup_offer: "Nachfassen nach Angebot",
  followup_offer_selbst: "Nachfassen nach Angebot (vom Vermittler selbst gesendet)",
  offer_send: "Angebot senden (nach dem Termin)",
  offer_bedenkzeit: "Nachfassen nach der Bedenkzeit zum Angebot",
  followup_noshow: "Nachfassen nach verpasstem Termin",
  followup_absage: "Nachfassen nach Absage",
  followup_last: "Nachfassen: letzte Nachricht (Abfolge)",
  glueckwunsch: "Glückwunsch zum Abschluss",
  campaign_cross_sell: "Bestandskunden: Lücke schließen",
  campaign_review: "Bestandskunden: Jahresgespräch",
  campaign_birthday: "Bestandskunden: Geburtstag",
  campaign_renewal: "Bestandskunden: Ablauf/Wechsel",
  review_request: "Empfehlungen: Nachfrage + Google-Bewertung",
  referral_request: "Empfehlungen: Bitte um Empfehlung",
  referral_thanks: "Empfehlungen: Dank an den Empfehlenden",
  referral_update: "Empfehlungen: Rückmeldung an den Empfehlenden",
  maklervollmacht: "Maklervollmacht: Link zum Unterschreiben (nur Makler)",
  maklervollmacht_erinnerung: "Maklervollmacht: Erinnerung nach 2 Tagen (nur Makler)",
  termin_nicht_erreicht: "Telefontermin: gerade nicht erreicht",
  reminder_angebot: "Termin-Erinnerung mit Angebot (Angaben vollständig)",
  reminder_soon_angebot: "Kurz vor dem Termin mit Angebot (Angaben vollständig)",
  termin_morgen: "Persönliche Nachricht am Termintag morgens",
};

/** Erstanschreiben je Produkt (lib/whatsapp/erstanschreiben.ts wählt anhand des Leadformulars). */
export const OUTREACH_PURPOSES = [
  "outreach",
  "outreach_tkv",
  "outreach_zahn",
  "outreach_pkv",
  "outreach_privatschutz",
  "outreach_hausrat",
  "outreach_kfz",
  "outreach_kfz_wechsel",
  "outreach_kfz_neu",
  "outreach_kindersparplan",
] as const satisfies readonly NoticePurpose[];
export const isOutreachPurpose = (p: string): boolean => (OUTREACH_PURPOSES as readonly string[]).includes(p);

/**
 * Höchste Textversion je Zweck fürs Erstanschreiben (rankOutreach, rein): ohne feste Frage (v10Moeglich) höchstens v9;
 * mit fester Frage nie die allgemeine Telefonatsfrage für einen Produkt-Lead (Rückfall „outreach“ höchstens v9). Kfz
 * (Ole, 21.11.2026): bis zur Freigabe der Kfz-Vorlage bei Meta das bisherige allgemeine Erstanschreiben (v12, Telefonat).
 */
export function outreachMaxVersion(purpose: NoticePurpose, v10: boolean): Partial<Record<NoticePurpose, number>> {
  if (!v10) return Object.fromEntries(OUTREACH_PURPOSES.map((x) => [x, 9]));
  // Kindersparplan (Ole, 28.12.2026): bis zur Freigabe bei Meta das bisherige allgemeine Erstanschreiben (Telefonat, v12),
  // wie bisher für diese Leads; v9 der allgemeinen Fassung ist bei neueren Kunden oft gar nicht mehr freigegeben
  return purpose === "outreach" || istKfzZweck(purpose) || purpose === "outreach_kindersparplan" ? {} : { outreach: 9 };
}

/**
 * Version der automatisch eingereichten Texte. v2 (14.11.2026): Anrede „Guten Tag Frau Schneider“
 * bei Sie, eigene Fassung ohne Namen, Firma/Berater getrennt. v3 (15.11.2026, KI-Verordnung und
 * Erstinformation): Erstanschreiben mit vollständigem KI-Hinweis und Link zur Erstinformation.
 * v4 (15.11.2026, verkaufsstärker): erste Frage je Produkt mit Knöpfen, Erstinformation als PDF im Kopf,
 * Knöpfe überall, wo eine Antwort erwartet wird, Terminvorschläge im Nachfassen. Freigegebene ältere
 * Vorlagen bleiben im Einsatz, bis die neue Fassung freigegeben ist (rankTemplates, legacyParams).
 * Erstanschreiben v5 (16.11.2026): PURPOSE_VERSION, neu aufgebaut nach lib/whatsapp/erstanschreiben.ts.
 */
export const TEMPLATE_VERSION = "v4";

/**
 * Feste Textversion je Zweck, wenn sich dieser Text mit der allgemeinen Version NICHT geändert hat (dann wird er
 * nicht neu eingereicht). Es gilt dieser Wert statt TEMPLATE_VERSION.
 *   review_request v3 (15.11.2026): neutrale Bitte um eine ehrliche Bewertung mit Abmeldeknopf.
 *   referral_thanks, referral_update v3: unverändert seit v3.
 */
export const PURPOSE_VERSION: Partial<Record<NoticePurpose, string>> = {
  // Berater als Meta-Platzhalter (Ole, 08.12.2026, BERATER_PLATZHALTER_AB): review_request v4, referral_thanks und
  // referral_update v4 (Gruß „Herzliche Grüße, [Berater]“ am Ende geht nicht als Platzhalter: „hier ist …“ vorn)
  review_request: "v4",
  referral_thanks: "v4",
  referral_update: "v4",
  referral_request: "v5",
  // Kampagnen v5: Berater als Platzhalter; „Lücke schließen“ zugleich mit der vorgemerkten Fassung (Rechtsvorprüfung
  // 16.11.2026, § 5 UWG: „Beim Thema … gibt es oft Lücken“ statt „Viele meiner Kunden haben …“)
  campaign_cross_sell: "v5",
  campaign_review: "v5",
  campaign_birthday: "v5",
  campaign_renewal: "v5",
  // Erstanschreiben v8 (Ole, 17.11.2026, freigegeben zum Einreichen: kurz, Thema fest je Produkt, Frage fett, Fußzeile
  // ERSTINFO_FOOTER_V8): wird eingereicht, nur mit PDF-Kopf; bis zur Freigabe bei Meta sendet die App die neueste
  // freigegebene mit PDF-Kopf (v7 bzw. v6, rankOutreach) mit deren Platzhaltern (PLATZHALTER_AB)
  // Erstanschreiben v9 (Ole, 18.11.2026): kurz, ohne Vermittler und ohne „Hier schreibt der digitale Assistent“,
  // Tierkrankenversicherung mit dem Tiernamen, KI-Hinweis in der Fußzeile (ERSTINFO_FOOTER_V9); bis zur Freigabe bei
  // Meta sendet die App v8 mit deren Platzhaltern (PLATZHALTER_AB, outreach.ts paramsFor)
  // Erstanschreiben v10 (Ole, 19.11.2026, sofort Standard): feste Frage je Zweck mit Antwortknöpfen, Fußzeile nur
  // „KI-Assistent“ (ERSTINFO_FOOTER_V10), dazu Fassung b („v11“, TEMPLATE_BODY_B) im A/B-Test. Wird je Kunde eingereicht;
  // bis zur Freigabe bei Meta sendet die App v9 (bzw. älter) mit deren Platzhaltern (PLATZHALTER_AB, outreach.ts
  // paramsFor), ebenso für Leads, deren Formular die feste Frage schon beantwortet (erstanschreiben.ts v10Moeglich)
  // v12 (Ole, 19.11.2026): Text wie v10, Fußzeile „Digitaler KI-Assistent“ (ERSTINFO_FOOTER_V12); neue Nummer, weil Meta
  // eingereichte Fußzeilen nicht ändern lässt. Bis zur Freigabe sendet die App v10 bzw. v9 (rankOutreach).
  outreach: "v12",
  outreach_tkv: "v12",
  outreach_zahn: "v12",
  outreach_pkv: "v12",
  // v13 (Ole, 21.11.2026): „zu Haftpflicht und Hausrat“ statt „zum Privatschutz“ (erstanschreiben.ts); bis zur Freigabe
  // bei Meta sendet die App die zuletzt freigegebene Fassung (rankOutreach)
  // v14 (Ole, 24.11.2026): {{2}} = gewählte Sparten statt fest „Haftpflicht und Hausrat" (Produktionsfehler)
  outreach_privatschutz: "v14",
  // Reine Hausrat-Leads (Ole, 18.11.2026, zur Einreichung freigegeben): „zu Ihrer Hausratversicherung“ statt „zum
  // Privatschutz“; bis zur Freigabe bei Meta die allgemeine bzw. die Privatschutz-Fassung (outreach.ts fallbackPurposes)
  outreach_hausrat: "v12",
  // Kfz (Ole, 21.11.2026: Einstiegsfrage je Anlass, erstanschreiben.ts): neu, Fußzeile wie v12; bis zur Freigabe bei Meta
  // geht das bisherige allgemeine Erstanschreiben raus (outreach.ts fallbackPurposes, Telefonatsfrage)
  // v13 (21.11.2026): Fassung b nennt die Kfz-Versicherung; bis zur Freigabe sendet die App v12 (rankOutreach)
  outreach_kfz: "v13",
  outreach_kfz_wechsel: "v12",
  outreach_kfz_neu: "v12",
  // Kindersparplan (Ole, 28.12.2026): neu, Fußzeile wie v12, nur {{1}} Anrede; bis zur Freigabe bei Meta geht
  // das allgemeine Erstanschreiben raus (outreach.ts fallbackPurposes, outreachMaxVersion)
  // v13 (Ole, 30.12.2026: „es muss ein Termin mit den Leuten ausgemacht werden“): Texte a und b gleich, nur noch die Knöpfe
  // [Heute] [Morgen] ohne „Lieber schriftlich“ (erstanschreiben.ts). Wird automatisch eingereicht (syncTemplates); bis zur
  // Freigabe bei Meta sendet die App die freigegebene v12 mit deren drei Knöpfen (rankOutreach; Knopfzahl laut
  // MessageTemplate.buttons, ohne Payloads). Klicks auf „Lieber schriftlich“ aus der v12 erkennt erstfrageKnopfWert weiter.
  outreach_kindersparplan: "v13",
  // Show-up-Paket (Ole, freigegeben 17.11.2026, docs/vorlagen-showup.md): Vortag und 1 Stunde mit neuen Platzhaltern
  // (bis zur Freigabe bei Meta die bisherige v4, PLATZHALTER_AB), 15 Minuten und „wartet im Videoraum“ neu
  // Bestätigung v5 (Ole, 26.11.2026, Kundenfall Schwarzkopf): Vermittler als Person („bei Herrn Schwarzkopf“ statt
  // „bei Anid Schwarzkopf“) und am Ende die Frage nach der Vorbereitung mit [Ja, gern] [Lieber im Termin], damit sich das
  // 24-h-Fenster öffnet. Platzhalter gleich; bis zur Freigabe bei Meta sendet die App die freigegebene v4 (rankTemplates).
  // v6/v2 (Ole, 26.11.2026): Nutzen der Fragen klar machen („kann … Ihr Angebot schon vorbereiten und Sie bekommen es
  // schneller“). Bis zur Freigabe die zuletzt freigegebene Fassung (v5 bzw. v4).
  // v7/v3 (Ole, 08.12.2026): Berater als Meta-Platzhalter (BERATER_PLATZHALTER_AB), Text gleich
  // v8/v4 (Ole, 19.12.2026, Terminstrecke, freigegeben): „[BeraterNom] hält sich Montag, 21.12., 10 Uhr, 30 Minuten nur für
  // Sie frei. Können Sie den Termin sicher wahrnehmen?“ [Ja, ich bin da] [Lieber anderer Termin] bzw. „damit [BeraterNom]
  // im Termin schon konkrete Zahlen für Sie hat: Haben Sie eine Minute für 3 kurze Fragen?“ [Ja, los] [Lieber im Termin].
  // Andere Platzhalter (PLATZHALTER_AB, FRUEHERER_TEXT); bis zur Freigabe bei Meta sendet die App v7 bzw. v3 wie bisher.
  booking_confirmation: "v8",
  booking_prep_nudge: "v4",
  // Verschoben v5 (26.11.2026): „Ihr Termin bei Herrn Schwarzkopf“ statt „bei [Firma]“; Platzhalter gleich
  // v6 (Ole, 08.12.2026): Berater als Meta-Platzhalter
  reschedule: "v6",
  // v6 (Ole, 19.12.2026, Terminstrecke): Vortag „morgen um 10 Uhr schaut Herr Schmidt mit Ihnen, wo Sie … sparen können“
  // und kurz vorher „in einer Stunde“ bzw. bei kurzem Vorlauf „in 30 Minuten“ mit Zugang (Anrufnummer bei Telefonterminen).
  // Bis zur Freigabe bei Meta die bisherige v5 mit deren Platzhaltern (reminders.ts).
  reminder: "v6",
  reminder_soon: "v6",
  reminder_start: "v5",
  appt_waiting: "v5",
  // Halbzeit-Erinnerung (Ole, 20.11.2026: nur einreichen, Test termin_halbzeit folgt)
  appt_halbzeit: "v5",
  // P4 (Ole, 17.11.2026, Ergänzung D): Glückwunsch zum Abschluss (glueckwunsch, Einreichung siehe template-plan.ts)
  glueckwunsch: "v5",
  // Angebot nach dem Termin (Paket P3, Ole 17.11.2026): zur Einreichung freigegeben (CORE_PURPOSES, ANGEBOT_PURPOSES)
  // v6 (Ole, 23.11.2026): „Angebot zum Thema {{2}}“ statt „für {{2}}“ (fehlender Artikel, „für Kfz-Versicherung“).
  // Platzhalter gleich; bis zur Freigabe bei Meta sendet die App die freigegebene v5.
  offer_send: "v6",
  followup_offer_selbst: "v6", // v6 (08.12.2026): Berater als Meta-Platzhalter
  // v5 (Ole, 23.11.2026): „das Angebot zum Thema {{2}}“ statt „zu {{2}}“; bis zur Freigabe bleibt v4 im Einsatz
  followup_offer: "v5",
  // Bedenkzeit zum Angebot (Paket P5, Ole 17.11.2026): zur Einreichung freigegeben (CORE_PURPOSES, BEDENKZEIT_PURPOSES)
  // v6 (23.11.2026): „zu Ihrem Angebot zum Thema {{2}}“ statt „für {{2}}“; v7 (08.12.2026): Berater als Meta-Platzhalter
  offer_bedenkzeit: "v7",
  // Nachfassen v5 (Ole, 18.11.2026, zur Einreichung freigegeben): Vermittler als Person („mit Herrn Kannapinn“), vorher
  // in NAECHSTE_FASSUNG vorgemerkt. Platzhalter unverändert, bis zur Freigabe bei Meta bleibt v4 im Einsatz.
  // v6 (Ole, 08.12.2026): Berater als Meta-Platzhalter, Text gleich
  followup: "v6",
  // Erinnerung v5 (Ole, 24.11.2026, direkt beauftragt): „hier ist noch einmal [Firma]. Sollen wir mit Ihrer Anfrage zur
  // Kfz-Versicherung weitermachen?“ Ohne „digitaler KI-Assistent“ (die Kennzeichnung steht nur in der ersten Nachricht,
  // KI_ERST), mit der Sparte als Platzhalter (lib/whatsapp/anfrage-sparte.ts). Bis zur Freigabe bei Meta bleibt die
  // freigegebene v4 im Einsatz (rankTemplates, PLATZHALTER_AB), im offenen Fenster geht schon der neue Text.
  followup_nudge: "v5",
  // Berater als Meta-Platzhalter (Ole, 08.12.2026): noshow v6, absage v2, letzte Nachricht v6 (Fassung a ohne Person,
  // gleicher Text; Fassung b „Soll [BeraterNom] sich …“ mit Platzhalter; A/B-Zählung läuft über die Versionen weiter)
  followup_noshow: "v6",
  followup_absage: "v2",
  followup_last: "v6",
  // Maklervollmacht v5 (Ole, 03.12.2026): „damit wir …“ statt [BeraterNom] (fester Inhabername in der Vorlage, obwohl eine
  // Mitarbeiterin den Kontakt bearbeitet). Platzhalter gleich; bis zur Freigabe bei Meta sendet die App die freigegebene v4,
  // im offenen Fenster geht der Freitext mit dem Bearbeiter.
  // v6 (Ole, 04.12.2026: „dort muss aber immer der Name des Bearbeiters stehen“): der zuständige Berater als Platzhalter
  // {{2}} (je Nachricht befüllt, lib/maklervollmacht/whatsapp.ts), Link {{3}}. Bis zur Freigabe bei Meta sendet die App die
  // freigegebene v5 bzw. v4 mit deren Belegung (nur der Link, PLATZHALTER_AB).
  maklervollmacht: "v6",
  maklervollmacht_erinnerung: "v6",
  // Neu (Ole, 19.12.2026): Telefontermin nicht erreicht, Berater als Platzhalter
  termin_nicht_erreicht: "v1",
  // Neu (Ole, 20.12.2026, lib/termin-zusage.ts): Vortag und 1 Stunde vorher mit Angebot, wenn die Angaben vollständig sind
  // (bis zur Freigabe bei Meta die bisherigen reminder bzw. reminder_soon, reminders.ts), Nachricht am Termintag morgens
  // (bis zur Freigabe nur im offenen Fenster, kein Ersatz)
  reminder_angebot: "v1",
  reminder_soon_angebot: "v1",
  termin_morgen: "v1",
};

/**
 * Zwecke, für die nur die aktuelle Fassung gesendet wird (ältere automatisch eingereichte Fassungen nicht mehr),
 * weil der alte Text nicht mehr verwendet werden darf. Bis zur Freigabe wartet der Versand.
 */
export const CURRENT_VERSION_ONLY: readonly NoticePurpose[] = ["review_request"];

/**
 * Für CURRENT_VERSION_ONLY: ältere automatisch eingereichte Fassungen ab dieser Textversion dürfen bis zur Freigabe der
 * aktuellen weiter raus (ihr Text ist noch zulässig). review_request: v3 (Anwalts-Memo 15.11.2026, neutrale Bitte); v4
 * (Ole, 08.12.2026) setzt nur den Berater als Platzhalter ein. Ohne Eintrag: nur die aktuelle Fassung.
 */
export const MINDEST_VERSION: Partial<Record<NoticePurpose, number>> = { review_request: 3 };

const versionNo = (v: string) => Number(/^v(\d+)$/.exec(v)?.[1] ?? 0);

/** Textversion eines Zwecks (z. B. „v4“). */
export function templateVersionFor(purpose: NoticePurpose): string {
  return PURPOSE_VERSION[purpose] ?? TEMPLATE_VERSION;
}

/** Fassung einer Vorlage. Kampagnen und Empfehlungen gibt es nur gesiezt. */
export type TemplateForm = "du" | "sie" | "sie_ohne_name";

/** A/B-Fassung (b nur für Zwecke mit TEMPLATE_BODY_B). */
export type TemplateVariant = "a" | "b";

/** Platzhalter der Erinnerung (followup_nudge ab v5): „Ihrer Anfrage zur Kfz-Versicherung“ bzw. ohne Sparte „Ihrer Anfrage“. */
export const ANFRAGE_PARAM = "Anfrage mit Sparte (z. B. Ihrer Anfrage zur Kfz-Versicherung)";

/** Weitere Parameter je Zweck (nach dem Namen; Reihenfolge wie im Text). */
export const REST_PARAMS: Record<NoticePurpose, string[]> = {
  // Erstanschreiben ab v10 (Ole, 19.11.2026): feste Frage im Text, nur die Tierkrankenversicherung hat noch einen
  // Platzhalter (Tier: Name bzw. „Ihre Katze“). Ältere freigegebene Fassungen: v9 erste Frage ohne „?“, TKV mit Tier
  // davor (PLATZHALTER_AB), v8 Vermittler, Frage, v6/v7 Thema, Vermittler, Frage, v5 Produkt (TKV mit Tier), v4 Produkt,
  // v3 Link (outreach.ts paramsFor)
  outreach: [],
  outreach_tkv: ["Tier"],
  outreach_zahn: [],
  outreach_pkv: [],
  // v14 (Ole, 24.11.2026): {{2}} Thema = die gewählten Sparten bzw. neutral (erstanschreiben.ts privatschutzThema).
  // Fassung a und b haben beide {{2}} (gleiche Platzhalter-Zahl, Beispielwert aus V6_BEISPIEL.thema).
  outreach_privatschutz: ["Thema"],
  outreach_hausrat: [],
  outreach_kfz: [],
  outreach_kfz_wechsel: [],
  outreach_kfz_neu: [],
  outreach_kindersparplan: [],
  // Ab v8 (Ole, 19.12.2026): Termin und Dauer; v4 bis v7 Datum/Uhrzeit, Art, Link (PLATZHALTER_AB)
  booking_confirmation: ["Termin (Wochentag, Datum, Uhrzeit)", "Dauer in Minuten"],
  // Ab v4 (Ole, 19.12.2026): nur der Berater; v3 mit dem Termin (PLATZHALTER_AB)
  booking_prep_nudge: [],
  // Ab v6 (Ole, 19.12.2026); v5 Wann, Nutzen, Zugang; ältere: PLATZHALTER_AB bzw. reminders.ts
  reminder: ["Uhrzeit", "Vermittler (Nominativ)", "Nutzen als Nebensatz"],
  reminder_soon: ["Bis zum Termin (einer Stunde bzw. 30 Minuten)", "Termin mit Vermittler", "Zugang (Videolink, Anruf bzw. Adresse)"],
  reminder_start: ["Vermittler (Nominativ)", "Uhrzeit", "Videolink"],
  appt_waiting: ["Vermittler (Nominativ)", "Videolink"],
  appt_halbzeit: ["Vermittler (Nominativ)", "Termin (Wochentag, Datum, Uhrzeit)"],
  reschedule: ["Datum/Uhrzeit", "Art", "Link/Hinweis"],
  followup: ["Terminvorschlag 1", "Terminvorschlag 2"],
  // Ab v5 (Ole, 24.11.2026): die ganze Wendung mit der Sparte, nie leer (anfrage-sparte.ts anfrageMitSparte); v4 ohne (PLATZHALTER_AB)
  followup_nudge: [ANFRAGE_PARAM],
  followup_offer: ["Thema (z. B. Hausrat, Haftpflicht)"],
  followup_offer_selbst: ["Vermittler (Nominativ)"],
  offer_send: ["Thema (z. B. Haftpflicht und Hausrat)", "Angebotslink"],
  offer_bedenkzeit: ["Thema (z. B. Hausrat, Haftpflicht)"],
  followup_noshow: [],
  followup_absage: [],
  followup_last: [],
  glueckwunsch: ["Vermittler (Akkusativ)"],
  campaign_cross_sell: ["Thema (z. B. Hausrat)"],
  campaign_review: [],
  campaign_birthday: [],
  campaign_renewal: ["Vertrag (z. B. KFZ)"],
  review_request: ["Google-Link"],
  referral_request: ["Thema der Empfehlung", "Empfehlungslink"],
  referral_thanks: [],
  referral_update: ["Stand der Empfehlung"],
  // Ab v6 (Ole, 04.12.2026): zuständiger Berater (Sie „Frau Leinweber“, Du der Vorname), dann der Link; v4/v5 nur der Link (PLATZHALTER_AB)
  maklervollmacht: ["Vermittler (Nominativ)", "Vollmacht-Link"],
  maklervollmacht_erinnerung: ["Vermittler (Nominativ)", "Vollmacht-Link"],
  termin_nicht_erreicht: [],
  // Ole, 20.12.2026 (lib/termin-zusage.ts vortagAngebotParams, kurzVorherAngebotZugang, morgenText)
  reminder_angebot: ["Uhrzeit", "Vorbereitung (ein Satz)"],
  reminder_soon_angebot: ["Bis zum Termin (einer Stunde bzw. 30 Minuten)", "Zugang (Videolink, Anruf bzw. Adresse)"],
  termin_morgen: ["Uhrzeit"],
};

/** Bezeichnung des Namensplatzhalters je Fassung. */
export const NAME_PARAM: Record<"du" | "sie", string> = { du: "Vorname", sie: "Anrede und Nachname" };

/**
 * Berater als Meta-Platzhalter (Ole, 08.12.2026, freigegeben „ja bau das“; Vorbild Maklervollmacht v6): Bis zu diesen
 * Textversionen wurde die Person ([BeraterNom], [BeraterDat], [Berater]) beim Einreichen je Kunde FEST in den
 * Vorlagentext geschrieben, also immer der Inhaber (z. B. „Herr Grzella“), auch wenn eine Beraterin den Lead bearbeitet.
 * Ab dieser Version wird jede Person-Marke beim Einreichen zu einem eigenen Platzhalter {{n}} (templateTextFor,
 * mitBeraterPlatzhaltern), Text sonst gleich. Beim Senden setzt sendWhatsAppNotice die Person je Nachricht ein: der
 * zuständige Berater des Leads, sonst der Inhaber laut Anbieterangaben (lib/lead-anrede.ts ansprechpartner, wie im
 * Freitext); Sie „Herr Schmidt“ bzw. „Herrn Schmidt“ (ohne Anrede Vor- und Nachname), Du der Vorname, [Berater] der
 * volle Name. Nur wenn die gewählte freigegebene Vorlage diese Version (oder neuer) hat; bis zur Freigabe bei Meta geht
 * die bisherige mit ihrer alten Belegung (PLATZHALTER_AB). Die Absender liefern weiter nur REST_PARAMS (ohne Person).
 * Im Freitext (offenes 24-h-Fenster) bleibt alles, wie es war: fillNames setzt die Person aus den Namen ein.
 */
export const BERATER_PLATZHALTER_AB: Partial<Record<NoticePurpose, number>> = {
  booking_confirmation: 7,
  booking_prep_nudge: 3,
  reschedule: 6,
  followup: 6,
  followup_offer_selbst: 6,
  offer_bedenkzeit: 7,
  followup_noshow: 6,
  followup_absage: 2,
  followup_last: 6,
  campaign_cross_sell: 5,
  campaign_review: 5,
  campaign_birthday: 5,
  campaign_renewal: 5,
  review_request: 4,
  referral_request: 5,
  referral_thanks: 4,
  referral_update: 4,
  termin_nicht_erreicht: 1,
  reminder_angebot: 1,
  reminder_soon_angebot: 1,
  termin_morgen: 1,
};

/** Person-Marke → Bezeichnung des Platzhalters (Beispielwerte: template-plan.ts EXAMPLES). */
export const BERATER_PARAM = {
  BeraterNom: "Vermittler (Nominativ)",
  BeraterDat: "Vermittler (Dativ)",
  Berater: "Vermittler (voller Name)",
} as const;
type BeraterMarke = keyof typeof BERATER_PARAM;
/** Person je Nachricht: nom „Herr Schmidt“, dat „Herrn Schmidt“ (Du: Vorname), voll „Thomas Schmidt“. */
export type BeraterWerte = { nom: string; dat: string; voll: string };
const BERATER_WERT: Record<BeraterMarke, keyof BeraterWerte> = { BeraterNom: "nom", BeraterDat: "dat", Berater: "voll" };

/**
 * Passen die Werte des Absenders (params, Knopf-Payloads) zu dieser freigegebenen Vorlage? Die aktuelle Fassung, bei
 * Berater-Zwecken auch die Fassung direkt davor (BERATER_PLATZHALTER_AB − 1: gleicher Text und gleiche Knöpfe, die Person
 * nur fest eingesetzt). Sonst bekäme z. B. die freigegebene followup v5, solange v6 bei Meta in Prüfung ist, die
 * legacyParams einer viel älteren Fassung (nur der Name) und Meta lehnte den Versand ab.
 */
export function absenderBelegung(purpose: NoticePurpose, tplName: string, current: boolean): boolean {
  if (current) return true;
  const ab = BERATER_PLATZHALTER_AB[purpose];
  return ab !== undefined && templateVersionOfName(tplName) >= ab - 1;
}

/** Platzhalter {{n}} und Person-Marken in Textreihenfolge. */
const TOKEN_RE = /\{\{(\d+)\}\}|\[(BeraterNom|BeraterDat|Berater)\]/g;
function tokensOf(text: string): ({ n: number } | { marke: BeraterMarke })[] {
  return [...text.matchAll(TOKEN_RE)].map((m) => (m[1] ? { n: Number(m[1]) } : { marke: m[2] as BeraterMarke }));
}

/** Wird die Person in diesem Zweck (ab dessen Textversion BERATER_PLATZHALTER_AB) als Platzhalter eingereicht? */
export function beraterPlatzhalter(purpose: NoticePurpose, version: number): boolean {
  const ab = BERATER_PLATZHALTER_AB[purpose];
  return ab !== undefined && version > 0 && version >= ab;
}

/**
 * Person-Marken als fortlaufende Meta-Platzhalter (rein): „Guten Tag {{1}}, Ihr Termin bei [BeraterDat] ist bestätigt:
 * {{2}} ({{3}}) …“ → „… bei {{2}} ist bestätigt: {{3}} ({{4}}) …“. [Firma] und [Rolle] bleiben (fest je Kunde).
 */
export function mitBeraterPlatzhaltern(text: string): string {
  let next = 0;
  const neu = new Map<string, number>();
  return text.replace(TOKEN_RE, (_, n: string | undefined) => {
    if (!n) return `{{${++next}}}`;
    if (!neu.has(n)) neu.set(n, ++next);
    return `{{${neu.get(n)}}}`;
  });
}

/**
 * Text NACH der Anrede-Zeile. {{2}}, {{3}} … = REST_PARAMS. [Firma] = Kundenname („Buchung bei …“),
 * [Berater] = Person („hier ist …“, „Herzliche Grüße, …“), [Rolle] = Status laut Erstinformation
 * (z. B. „ von der Allianz“ oder „, Ihr Versicherungsmakler“, rolleText). Ohne „du“: nur gesiezt.
 */
export const TEMPLATE_BODY: Record<NoticePurpose, { du?: string; sie: string }> = {
  // Erste Nachricht an neue Leads (v10, Ole 19.11.2026; Freitext: erstanschreiben.ts erstanschreibenText): eine Zeile,
  // Dank mit festem Thema je Produkt (Tierkrankenversicherung: „schön, dass Sie {{2}} gut absichern möchten 🐾“) und
  // eine feste Frage fett, beantwortbar per Knopf (TEMPLATE_BUTTONS). Die Erstinformation (§ 15/16 VersVermV) steht
  // immer als PDF im Kopf (TEMPLATE_HEADER), die KI-Kennzeichnung in der Fußzeile (ERSTINFO_FOOTER_V10).
  outreach: erstanschreibenV10("outreach"),
  outreach_tkv: erstanschreibenV10("outreach_tkv"),
  outreach_zahn: erstanschreibenV10("outreach_zahn"),
  outreach_pkv: erstanschreibenV10("outreach_pkv"),
  outreach_privatschutz: erstanschreibenV10("outreach_privatschutz"),
  outreach_hausrat: erstanschreibenV10("outreach_hausrat"),
  outreach_kfz: erstanschreibenV10("outreach_kfz"),
  outreach_kfz_wechsel: erstanschreibenV10("outreach_kfz_wechsel"),
  outreach_kfz_neu: erstanschreibenV10("outreach_kfz_neu"),
  outreach_kindersparplan: erstanschreibenV10("outreach_kindersparplan"),
  // Service (UTILITY), v5 (Ole, 26.11.2026): Bestätigung mit dem Vermittler als Person und der Frage nach der Vorbereitung
  // (Knöpfe [Ja, gern] [Lieber im Termin], knopf.ts vorbereitung:ja|termin). Die freigegebene v4 hatte „bei [Firma]“, den
  // Satz zum Bereitlegen der Unterlagen und den Knopf „Termin verschieben“.
  // v8 (Ole, 19.12.2026, Terminstrecke): Zusage statt Vorbereitungsfrage, Knöpfe [Ja, ich bin da] [Lieber anderer Termin]
  // (knopf.ts dabei:ja|anders). „Ja, ich bin da“ stellt danach die Frage nach den Angaben vorab (termin-strecke.ts dabeiAntwort).
  booking_confirmation: {
    du: "[BeraterNom] hält sich {{2}}, {{3}} Minuten nur für dich frei. Kannst du den Termin sicher wahrnehmen?",
    sie: "[BeraterNom] hält sich {{2}}, {{3}} Minuten nur für Sie frei. Können Sie den Termin sicher wahrnehmen?",
  },
  // Einmal etwa 3 Std. später (Mo bis Sa 8 bis 20 Uhr), wenn keine Antwort kam und noch Angaben fehlen (UTILITY), v4 (Ole,
  // 19.12.2026): [Ja, los] [Lieber im Termin] (Payloads wie bisher vorbereitung:ja|termin)
  booking_prep_nudge: {
    du: "damit [BeraterNom] im Termin schon konkrete Zahlen für dich hat: Hast du eine Minute für 3 kurze Fragen?",
    sie: "damit [BeraterNom] im Termin schon konkrete Zahlen für Sie hat: Haben Sie eine Minute für 3 kurze Fragen?",
  },
  // Show-up-Paket v5 (Ole, freigegeben 17.11.2026; Freitext: lib/showup.ts). Vortag (ca. 24 h vorher): Wann, Nutzensatz
  // aus den Angaben (bei Komplettcheck mit dem Satz zu den Verträgen), Zugang, Frage
  // v6 (Ole, 19.12.2026, Terminstrecke): {{4}} = Sparsatz beim Komplettcheck, sonst der bisherige Nutzensatz als Nebensatz,
  // bei Telefonterminen mit Anrufnummer, ggf. mit der Policen-Erinnerung (lib/termin-strecke-texte.ts vortagV6Params)
  reminder: {
    du: "morgen um {{2}} schaut {{3}} mit dir, {{4}} Leg dir gern deine Unterlagen bereit. Passt es weiterhin?",
    sie: "morgen um {{2}} schaut {{3}} mit Ihnen, {{4}} Legen Sie sich gern Ihre Unterlagen bereit. Passt es weiterhin?",
  },
  // v6 (Ole, 19.12.2026): 1 Stunde vorher bzw. bei weniger als 2 Std. Vorlauf 30 Minuten vorher, mit Zugang (Link, Anruf mit
  // Anrufnummer bzw. Adresse); passt alles? Lieber verschieben als nicht erscheinen
  reminder_soon: {
    du: "in {{2}} ist dein {{3}}. {{4}} Passt bei dir alles? Falls etwas dazwischengekommen ist, finden wir gern eine neue Zeit.",
    sie: "in {{2}} ist Ihr {{3}}. {{4}} Passt bei Ihnen alles? Falls etwas dazwischengekommen ist, finden wir gern eine neue Zeit.",
  },
  // 15 Minuten vorher mit Link (nur Videotermine) und „wartet schon im Videoraum“ nach „Fehlt noch“
  reminder_start: {
    du: "gleich geht es los: {{2}} ist um {{3}} für dich im Videoraum. Der Link funktioniert direkt im Handy-Browser, ohne App: {{4}} Bis gleich!",
    sie: "gleich geht es los: {{2}} ist um {{3}} für Sie im Videoraum. Der Link funktioniert direkt im Handy-Browser, ohne App: {{4}} Bis gleich!",
  },
  appt_waiting: {
    du: "{{2}} wartet schon im Videoraum auf dich. Hier ist der Link: {{3}} Bis gleich!",
    sie: "{{2}} wartet schon im Videoraum auf Sie. Hier ist der Link: {{3}} Bis gleich!",
  },
  // Halbzeit-Erinnerung (Ole, 20.11.2026, UTILITY): bei langem Vorlauf etwa zur Hälfte der Zeit bis zum Termin, Knöpfe
  // [Ja, passt] [Bitte verschieben] (knopf.ts: bestätigt bzw. verschieben). Nur eingereicht (CORE_PURPOSES), noch kein
  // Versand-Code und keine Zuteilung: Test termin_halbzeit folgt.
  appt_halbzeit: {
    du: "kurzer Gruß von {{2}}: Dein Termin am {{3}} steht. Passt es weiterhin?",
    sie: "kurzer Gruß von {{2}}: Ihr Termin am {{3}} steht. Passt es weiterhin?",
  },
  reschedule: {
    du: "dein Termin bei [BeraterDat] musste leider verschoben werden. Die neue Zeit ist {{2}} ({{3}}). {{4}} Passt dir die neue Zeit?",
    sie: "Ihr Termin bei [BeraterDat] musste leider verschoben werden. Die neue Zeit ist {{2}} ({{3}}). {{4}} Passt Ihnen die neue Zeit?",
  },
  // Zwei konkrete freie Zeiten aus dem Kalender (lib/whatsapp/termin-vorschlaege.ts); ohne Kalender followup_nudge
  // Nachfass-Vorlagen v5 (Ole, freigegeben zur Einreichung 18.11.2026): Vermittler als Person nach der Nennungsregel
  // (lib/vermittler-nennung.ts, gesiezt „mit Herrn Kannapinn“, Du Vorname) statt des vollen Namens. Bis Meta freigibt,
  // sendet die App als Vorlage die freigegebene v4 (rankTemplates), im offenen Fenster schon diesen Text.
  followup: {
    du: "hier ist nochmal der digitale KI-Assistent von [Firma]. Für ein kurzes Gespräch mit [BeraterDat] hätte ich zwei Zeiten frei: {{2}} oder {{3}}. Passt eine davon?",
    sie: "hier ist nochmal der digitale KI-Assistent von [Firma]. Für ein kurzes Gespräch mit [BeraterDat] hätte ich zwei Zeiten frei: {{2}} oder {{3}}. Passt eine davon?",
  },
  // Erinnerung an Leads, die nach der Erstnachricht nicht antworten (v5, Ole 24.11.2026, Wortlaut vorgegeben): „Guten Tag
  // Herr Kranert, hier ist noch einmal Versicherungsagentur Henrik Lohmann. Sollen wir mit Ihrer Anfrage zur
  // Kfz-Versicherung weitermachen? Es dauert nur ein paar Minuten.“ {{2}} = „Ihrer Anfrage zur Kfz-Versicherung“ bzw. „deiner
  // Anfrage …“, ohne Sparte „Ihrer Anfrage“ (anfrage-sparte.ts; eine Meta-Variable darf nicht leer sein, darum trägt sie die
  // ganze Wendung und Du- und Sie-Text sind gleich). Kein KI-Hinweis im Text: Er steht nur in der ersten Nachricht; ist
  // die Erinnerung selbst die erste (z. B. „Nicht erreicht“ ohne Erstanschreiben), geht die Fassung mit Fußzeile (KI_ERST).
  followup_nudge: {
    du: "hier ist noch einmal [Firma]. Sollen wir mit {{2}} weitermachen? Es dauert nur ein paar Minuten.",
    sie: "hier ist noch einmal [Firma]. Sollen wir mit {{2}} weitermachen? Es dauert nur ein paar Minuten.",
  },
  followup_offer: {
    du: "hier ist der digitale KI-Assistent von [Firma]. Konntest du dir das Angebot zum Thema {{2}} schon anschauen? Ist für dich eher der Beitrag oder die Leistung entscheidend?",
    sie: "hier ist der digitale KI-Assistent von [Firma]. Konnten Sie sich das Angebot zum Thema {{2}} schon anschauen? Ist für Sie eher der Beitrag oder die Leistung entscheidend?",
  },
  // Angebot nach dem Termin (Paket P3, Ole 17.11.2026), zur Einreichung freigegeben (CORE_PURPOSES, ANGEBOT_PURPOSES,
  // docs/vorlagen-angebot.md). Freitext im offenen Fenster: lib/angebot-senden.ts bzw. lib/lead-sequences.ts.
  // Der Link steht nicht am Ende (Meta-Regel).
  offer_send: {
    du: "vielen Dank für das Gespräch! Wie besprochen hier dein Angebot zum Thema {{2}}: {{3}} Bei Fragen schreib mir einfach hier.",
    sie: "vielen Dank für das Gespräch! Wie besprochen hier Ihr Angebot zum Thema {{2}}: {{3}} Bei Fragen schreiben Sie mir einfach hier.",
  },
  followup_offer_selbst: {
    du: "hier ist der digitale KI-Assistent von [BeraterDat]. Konntest du dir das Angebot, das {{2}} dir geschickt hat, schon anschauen? Ist für dich eher der Beitrag oder die Leistung entscheidend?",
    sie: "hier ist der digitale KI-Assistent von [BeraterDat]. Konnten Sie sich das Angebot, das {{2}} Ihnen geschickt hat, schon anschauen? Ist für Sie eher der Beitrag oder die Leistung entscheidend?",
  },
  // Nach der Bedenkzeit zum Angebot (Paket P5, Ole 17.11.2026), zur Einreichung freigegeben (BEDENKZEIT_PURPOSES,
  // docs/vorlagen-angebot.md). Bewusst ohne Terminvorschläge; Freitext: lib/bedenkzeit.ts bedenkzeitNeustartText.
  offer_bedenkzeit: {
    du: "hier ist der digitale KI-Assistent von [BeraterDat]. Wie besprochen melde ich mich wieder zu deinem Angebot zum Thema {{2}}. Hast du noch Fragen? Ist für dich eher der Beitrag oder die Leistung entscheidend?",
    sie: "hier ist der digitale KI-Assistent von [BeraterDat]. Wie besprochen melde ich mich wieder zu Ihrem Angebot zum Thema {{2}}. Haben Sie noch Fragen? Ist für Sie eher der Beitrag oder die Leistung entscheidend?",
  },
  followup_noshow: {
    du: "kein Problem, so etwas passiert. Hier ist der digitale KI-Assistent von [Firma]. Sollen wir einen neuen Termin mit [BeraterDat] finden?",
    sie: "kein Problem, so etwas passiert. Hier ist der digitale KI-Assistent von [Firma]. Sollen wir einen neuen Termin mit [BeraterDat] finden?",
  },
  // Nach einer Absage durch den Lead (Ole, 23.11.2026 freigegeben). Bis zur Freigabe bei Meta: followup_noshow (lead-sequences.ts)
  followup_absage: {
    du: "schade, dass es mit dem Termin nicht geklappt hat. Hier ist der digitale KI-Assistent von [Firma]. Sollen wir einen neuen Termin mit [BeraterDat] finden?",
    sie: "schade, dass es mit dem Termin nicht geklappt hat. Hier ist der digitale KI-Assistent von [Firma]. Sollen wir einen neuen Termin mit [BeraterDat] finden?",
  },
  followup_last: {
    du: "hier ist nochmal der digitale KI-Assistent von [Firma]. Ich melde mich ein letztes Mal: Ist das Thema für dich noch aktuell? Wenn nicht, ist das völlig in Ordnung, dann melden wir uns nicht weiter.",
    sie: "hier ist nochmal der digitale KI-Assistent von [Firma]. Ich melde mich ein letztes Mal: Ist das Thema für Sie noch aktuell? Wenn nicht, ist das völlig in Ordnung, dann melden wir uns nicht weiter.",
  },
  // Glückwunsch zum Abschluss (P4, Ole 17.11.2026, Ergänzung D), zur Einreichung freigegeben (CORE_PURPOSES).
  // Freitext im offenen Fenster: lib/abschluss.ts glueckwunschText („Schön, dass Sie sich …, Frau Becker! …“).
  glueckwunsch: {
    du: "schön, dass du dich für deinen neuen Schutz entschieden hast! Bei Fragen erreichst du {{2}} jederzeit hier.",
    sie: "schön, dass Sie sich für Ihren neuen Schutz entschieden haben! Bei Fragen erreichen Sie {{2}} jederzeit hier.",
  },
  // Cross-Selling mit Grund und konkretem, kleinem nächsten Schritt (Ole, 15.11.2026). v5 (08.12.2026) mit der vorgemerkten
  // Fassung der Rechtsvorprüfung 16.11.2026 (§ 5 UWG: allgemeine Aussage statt „Viele meiner Kunden haben … eine Lücke“).
  // Kampagnen, Empfehlungen und Bewertungen ab v5 bzw. v4: [Berater] ist ein Meta-Platzhalter (BERATER_PLATZHALTER_AB).
  campaign_cross_sell: {
    sie: "hier ist [Berater] von [Firma]. Beim Thema {{2}} gibt es oft Lücken, die erst im Schadenfall auffallen. Soll ich in 10 Minuten kurz prüfen, ob das bei Ihnen auch so ist?",
  },
  campaign_review: {
    sie: "hier ist [Berater] von [Firma]. Es ist Zeit für Ihren kurzen Jahres-Check: Passt Ihr Schutz noch zu Ihrer aktuellen Situation? Soll ich mir das in 10 Minuten mit Ihnen anschauen?",
  },
  // v5 (08.12.2026): Person vorn, weil Meta keinen Platzhalter am Textende annimmt (vorher „… wünscht Ihnen [Berater].“)
  campaign_birthday: {
    sie: "herzlichen Glückwunsch zum Geburtstag! [Berater] wünscht Ihnen alles Gute für das neue Lebensjahr.",
  },
  campaign_renewal: {
    sie: "hier ist [Berater] von [Firma]. Bei Ihrem Vertrag ({{2}}) steht bald ein guter Zeitpunkt an, um Beitrag und Leistung zu prüfen. Soll ich mir das kurz für Sie anschauen?",
  },
  // Alle bekommen dieselbe Nachricht: erst der direkte Draht, dann die neutrale Bitte um eine ehrliche Bewertung
  // (kein Gating, nie „5 Sterne“). Abmelden über den Knopf „Keine Nachrichten mehr“. Version: PURPOSE_VERSION.
  // v4 (08.12.2026): Person als Platzhalter vorn („hier ist …“) statt im Gruß am Ende (Meta: kein Platzhalter am Ende).
  review_request: {
    sie: "hier ist [Berater]. Ich hoffe, Sie sind mit Ihrem neuen Vertrag gut versorgt. Wenn etwas nicht passt, antworten Sie mir einfach direkt hier, ich kümmere mich persönlich darum. Außerdem freue ich mich über Ihre ehrliche Bewertung bei Google: {{2}} Vielen Dank!",
  },
  // Konkret mit Thema (Ole, 15.11.2026); geht direkt nach einem guten Moment raus (Lob, Gespräch, Abschluss)
  referral_request: {
    sie: "hier ist [Berater]. Kennen Sie jemanden, für den das Thema {{2}} gerade auch wichtig ist? Über Ihren persönlichen Link kann die Person ganz einfach selbst Kontakt mit mir aufnehmen: {{3}} Vielen Dank für Ihr Vertrauen!",
  },
  // v4 (08.12.2026): „hier ist …“ vorn statt „Herzliche Grüße, [Berater]“ am Ende (Person als Platzhalter)
  referral_thanks: {
    sie: "hier ist [Berater]. Ich wollte mich noch einmal herzlich für Ihre Empfehlung bedanken. Ich konnte weiterhelfen. Das ist das schönste Lob für meine Arbeit!",
  },
  // Nur mit Einwilligung der empfohlenen Person (Empfehlungsseite). {{2}} = ein Satz zum Stand. v4 wie referral_thanks.
  referral_update: {
    sie: "hier ist [Berater] mit einer kurzen Rückmeldung zu Ihrer Empfehlung: {{2}} Vielen Dank, dass Sie an mich gedacht haben!",
  },
  // Maklervollmacht per WhatsApp (Ole, 18.11.2026; nur Makler, Einreichung: template-plan.ts MAKLER_PURPOSES, UTILITY).
  // Freitext im offenen Fenster: lib/maklervollmacht/texte.ts vollmachtWhatsAppText (mit dem Bearbeiter als Person).
  // „Vielen Dank!“ am Ende, weil Meta keinen Platzhalter am Textende annimmt.
  // v5 (Ole, 03.12.2026, Kundenfall CL Capital Living): ohne [BeraterNom]. Der Name wird beim Einreichen je Kunde fest
  // eingesetzt (Inhaber), die Leads bearbeitet aber oft jemand anderes; daher „damit wir“. Version: PURPOSE_VERSION.
  // v6 (Ole, 04.12.2026): wieder mit Person, jetzt als Platzhalter {{2}} = zuständiger Berater je Nachricht (wie im
  // Freitext). Sachlich gehalten (Meta: UTILITY), kein Platzhalter am Ende, keine zwei Platzhalter nebeneinander.
  maklervollmacht: {
    du: "damit {{2}} deine bestehenden Verträge übernehmen und für dich betreuen kann, unterschreibe hier bitte kurz digital die Maklervollmacht. Das dauert etwa 2 Minuten: {{3}} Vielen Dank!",
    sie: "damit {{2}} Ihre bestehenden Verträge übernehmen und für Sie betreuen kann, unterschreiben Sie hier bitte kurz digital die Maklervollmacht. Das dauert etwa 2 Minuten: {{3}} Vielen Dank!",
  },
  maklervollmacht_erinnerung: {
    du: "kurze Erinnerung: Damit {{2}} deine bestehenden Verträge übernehmen und für dich betreuen kann, unterschreibe hier bitte kurz digital die Maklervollmacht. Das dauert etwa 2 Minuten: {{3}} Vielen Dank!",
    sie: "kurze Erinnerung: Damit {{2}} Ihre bestehenden Verträge übernehmen und für Sie betreuen kann, unterschreiben Sie hier bitte kurz digital die Maklervollmacht. Das dauert etwa 2 Minuten: {{3}} Vielen Dank!",
  },
  // Telefontermin nicht erreicht (Ole, 19.12.2026, UTILITY): sofort nach „Nicht erreicht“ beim laufenden Telefontermin,
  // Knöpfe [Jetzt zurückrufen] [In 15 Min.] [Neuer Termin] (knopf.ts rueckruf:jetzt|15|neu)
  termin_nicht_erreicht: {
    du: "[BeraterNom] hat dich gerade angerufen. Passt es gerade nicht?",
    sie: "[BeraterNom] hat Sie gerade angerufen. Passt es gerade nicht?",
  },
  // Erinnerungen mit Angebot (Ole, 20.12.2026, UTILITY, lib/termin-zusage.ts): nur wenn die Angaben vollständig sind; {{3}}
  // ist ein Satz zur Vorbereitung („Es ist mit Ihren Angaben schon vorbereitet.“, mit Zusage „Sie haben zugesagt, …“),
  // ggf. mit der Anrufnummer. Knöpfe wie die bisherigen Erinnerungen. Splittest erinnerung_angebot (b = bisherige Texte).
  reminder_angebot: {
    du: "morgen um {{2}} bekommst du dein Angebot von [BeraterDat]. {{3}} Passt der Termin weiterhin?",
    sie: "morgen um {{2}} bekommen Sie Ihr Angebot von [BeraterDat]. {{3}} Passt der Termin weiterhin?",
  },
  reminder_soon_angebot: {
    du: "in {{2}} zeigt dir [BeraterNom] dein Angebot. {{3}} Passt bei dir alles? Falls etwas dazwischengekommen ist, finden wir gern eine neue Zeit.",
    sie: "in {{2}} zeigt Ihnen [BeraterNom] Ihr Angebot. {{3}} Passt bei Ihnen alles? Falls etwas dazwischengekommen ist, finden wir gern eine neue Zeit.",
  },
  // Persönliche Nachricht am Termintag morgens (Ole, 20.12.2026, UTILITY, ohne Knöpfe): im Namen des Beraters (voller
  // Name), Freitext mit „Guten Morgen“ (lib/termin-zusage.ts morgenText). Splittest termin_morgen (b = keine Nachricht).
  termin_morgen: {
    du: "guten Morgen! Hier ist [Berater]. Bis später um {{2}}, ich freu mich auf unser Gespräch.",
    sie: "hier ist [Berater]. Bis später um {{2}}, ich freue mich auf unser Gespräch.",
  },
};

/**
 * Frühere Texte von Zwecken mit dem Berater als Platzhalter, deren Text sich danach geändert hat: Reihenfolge der Werte
 * einer noch freigegebenen älteren Vorlage (restFolge). booking_confirmation v7 und booking_prep_nudge v3 (bis zur
 * Freigabe der v8 bzw. v4 bei Meta im Einsatz, Ole 19.12.2026).
 */
export const FRUEHERER_TEXT: Partial<Record<NoticePurpose, Record<number, { du?: string; sie: string }>>> = {
  booking_confirmation: {
    7: {
      du: "dein Termin bei [BeraterDat] ist bestätigt: {{2}} ({{3}}). {{4}} Wenn du mir vorab ein paar kurze Fragen beantwortest, kann [BeraterNom] dein Angebot schon vorbereiten und du bekommst es schneller. Dauert etwa eine Minute. Wollen wir kurz starten?",
      sie: "Ihr Termin bei [BeraterDat] ist bestätigt: {{2}} ({{3}}). {{4}} Wenn Sie mir vorab ein paar kurze Fragen beantworten, kann [BeraterNom] Ihr Angebot schon vorbereiten und Sie bekommen es schneller. Dauert etwa eine Minute. Wollen wir kurz starten?",
    },
  },
  booking_prep_nudge: {
    3: {
      du: "kurze Frage zu deinem Termin am {{2}}: Wenn du mir vorab ein paar kurze Fragen beantwortest, kann [BeraterNom] dein Angebot schon vorbereiten und du bekommst es schneller. Dauert etwa eine Minute. Wollen wir kurz starten?",
      sie: "kurze Frage zu Ihrem Termin am {{2}}: Wenn Sie mir vorab ein paar kurze Fragen beantworten, kann [BeraterNom] Ihr Angebot schon vorbereiten und Sie bekommen es schneller. Dauert etwa eine Minute. Wollen wir kurz starten?",
    },
  },
};

/**
 * Zweite Fassung für A/B-Tests (gleiche Platzhalter und Knöpfe wie Fassung a). Je Lead fest zugeteilt; nach genug
 * Volumen wird die bessere Standard (lib/whatsapp/ab-test.ts).
 */
export const TEMPLATE_BODY_B: Partial<Record<NoticePurpose, { du?: string; sie: string }>> = {
  // Erstanschreiben v11 (Ole, 19.11.2026) = Fassung b gegen v10, Hypothese „Frage zuerst“: die Frage direkt hinter der
  // Anrede (sichtbar in Benachrichtigung und Chatliste), Dank danach bzw. weg. Gleiche Platzhalter und Knöpfe wie v10,
  // Name pg_<zweck>_v10_b_…; entschieden wird erst ab MIN_JE_FASSUNG_ERSTANSCHREIBEN Sendungen je Fassung (ab-test.ts)
  outreach: erstanschreibenV11("outreach"),
  outreach_tkv: erstanschreibenV11("outreach_tkv"),
  outreach_zahn: erstanschreibenV11("outreach_zahn"),
  outreach_pkv: erstanschreibenV11("outreach_pkv"),
  outreach_privatschutz: erstanschreibenV11("outreach_privatschutz"),
  outreach_hausrat: erstanschreibenV11("outreach_hausrat"),
  // Kfz (A/B-Test-Labor 21.11.2026): Fassung b „Frage zuerst“ wie v11, eigener Test je Anlass (docs/firma/ab-tests.md)
  outreach_kfz: erstanschreibenV11("outreach_kfz"),
  outreach_kfz_wechsel: erstanschreibenV11("outreach_kfz_wechsel"),
  outreach_kfz_neu: erstanschreibenV11("outreach_kfz_neu"),
  // Kindersparplan (A/B-Test-Labor 28.12.2026): b fragt, wann wir „Ihren Sparplan“ kurz durchgehen, statt nach einem Gespräch
  outreach_kindersparplan: erstanschreibenV11("outreach_kindersparplan"),
  followup_last: {
    du: "hier ist nochmal der digitale KI-Assistent von [Firma]. Ich möchte dich nicht weiter stören: Soll [BeraterNom] sich noch um deine Anfrage kümmern?",
    sie: "hier ist nochmal der digitale KI-Assistent von [Firma]. Ich möchte Sie nicht weiter stören: Soll [BeraterNom] sich noch um Ihre Anfrage kümmern?",
  },
  campaign_cross_sell: {
    sie: "hier ist [Berater] von [Firma]. Beim Thema {{2}} sehe ich oft Lücken, die erst im Schadenfall auffallen. Darf ich in 10 Minuten kurz mit Ihnen prüfen, ob bei Ihnen alles passt?",
  },
};

/**
 * Vorgemerkte nächste Fassung für die nächste Einreichung bei Meta. Wird NICHT gesendet und NICHT
 * eingereicht, solange sie hier steht: Gesendet wird immer die freigegebene Vorlage aus TEMPLATE_BODY.
 * Aktivieren (bei der nächsten Einreichung): Text nach TEMPLATE_BODY übernehmen, PURPOSE_VERSION des Zwecks auf
 * `version` setzen und den Eintrag hier löschen. Dann reicht template-submit die neuen Namen
 * (pg_<zweck>_<version>_sie, …_sie_ohne_name, bei A/B auch _b_…) automatisch ein; bis zur Freigabe bleibt die
 * bisherige Fassung im Einsatz (rankTemplates).
 *   campaign_cross_sell v5 (Rechtsvorprüfung 16.11.2026, § 5 UWG): statt der nicht belegten Aussage „Viele meiner
 *   Kunden haben … eine Lücke“ eine allgemeine Aussage über das Thema.
 */
export type NaechsteFassung = {
  version: string;
  du?: string;
  sie: string;
  /** A/B-Fassung b, falls vorhanden */
  b?: { du?: string; sie: string };
  /** Neue Schnellantwort-Knöpfe (im Freitext sofort, in der Vorlage ab dieser Version). */
  knoepfe?: string[];
};

/**
 * Vorbereitete neue Fassung mit ANDEREN Platzhaltern: wird NICHT eingereicht und als Vorlage nicht gesendet, bis Ole die
 * Texte freigibt. Im offenen 24-h-Fenster kann der Absender schon den neuen Text als Freitext senden. Aktivieren: Text
 * nach TEMPLATE_BODY, REST_PARAMS des Zwecks auf `params`, PURPOSE_VERSION auf `version`, Eintrag hier löschen und die
 * bisherige Belegung in PLATZHALTER_AB eintragen.
 */
export type VorbereiteteFassung = { version: string; du: string; sie: string; params: string[]; beispiele: { du: string[]; sie: string[] } };

/**
 * Zurzeit leer: Die in P2 vorbereitete längere v8 des Erstanschreibens („zu Haftpflicht und Hausrat 🏠 … und kläre kurz
 * ein paar Angaben“) ist durch Oles kurze v8 aus dem Testchat (17.11.2026, erstanschreibenV8, eingereicht) ersetzt.
 */
export const VORBEREITETE_FASSUNG: Partial<Record<NoticePurpose, VorbereiteteFassung>> = {};

/**
 * Zwecke, deren Platzhalter sich mit einer Textversion geändert haben: ab `version` gilt REST_PARAMS, ältere
 * freigegebene Fassungen (bis zur Freigabe der neuen bei Meta weiter im Einsatz, rankTemplates) haben die Belegung
 * `frueher`. Die Absender belegen die Platzhalter je Version der gewählten Vorlage (paramsFor, lib/whatsapp/reminders.ts).
 *   reminder, reminder_soon v5 (Show-up-Paket, Ole 17.11.2026)
 *   Erstanschreiben v9 (Ole, 18.11.2026): ohne Vermittler (v8: Vermittler, Erste Frage). Die v6/v7 (Thema, Vermittler,
 *   Erste Frage) belegt outreach.ts paramsFor weiter je Version; für die Vorschau siehe ERSTANSCHREIBEN_V6_PARAMS.
 */
export const ERSTANSCHREIBEN_V6_PARAMS = ["Thema", "Vermittler", "Erste Frage"];
export const ERSTANSCHREIBEN_V8_PARAMS = ["Vermittler", "Erste Frage"];
/** Platzhalter der v9 je Zweck (Ole, 18.11.2026): erste Frage, Tierkrankenversicherung mit Tier davor. */
export const ERSTANSCHREIBEN_V9_PARAMS = (purpose: NoticePurpose): string[] => (purpose === "outreach_tkv" ? ["Tier", "Erste Frage"] : ["Erste Frage"]);
//   Erstanschreiben v10 (Ole, 19.11.2026): feste Frage, nur noch das Tier (TKV) als Platzhalter; v9 hatte die erste
//   Frage als Platzhalter (ERSTANSCHREIBEN_V9_PARAMS), v8 Vermittler und Frage (ERSTANSCHREIBEN_V8_PARAMS).
export const PLATZHALTER_AB: Partial<Record<NoticePurpose, { version: number; frueher: string[] }>> = {
  // Berater als Platzhalter (Ole, 08.12.2026): ältere freigegebene Fassungen haben nur die Werte des Absenders (REST_PARAMS)
  ...(Object.fromEntries(Object.entries(BERATER_PLATZHALTER_AB).map(([p, version]) => [p, { version, frueher: [...REST_PARAMS[p as NoticePurpose]] }])) as Partial<
    Record<NoticePurpose, { version: number; frueher: string[] }>
  >),
  // Terminstrecke (Ole, 19.12.2026): ab v8 bzw. v4 bzw. v6 andere Belegung; hier die der davor freigegebenen Fassung
  booking_confirmation: { version: 8, frueher: ["Datum/Uhrzeit", "Art", "Link/Hinweis"] },
  booking_prep_nudge: { version: 4, frueher: ["Termin (Wochentag, Datum, Uhrzeit)"] },
  // v5 (Show-up-Paket): Wann, Nutzen, Zugang bzw. Terminart, Vermittler; v4: reminders.ts
  reminder: { version: 6, frueher: ["Wann (z. B. morgen um 10 Uhr)", "Nutzen (ein Satz, ggf. mit Verträgen)", "Zugang (Videolink bzw. Anruf)"] },
  reminder_soon: { version: 6, frueher: ["Terminart (Videotermin bzw. Telefontermin)", "Vermittler (Dativ)"] },
  // Erinnerung v5 (Ole, 24.11.2026): mit der Anfrage samt Sparte; die freigegebene v4 hat nur den Namen
  followup_nudge: { version: 5, frueher: [] },
  outreach: { version: 10, frueher: ERSTANSCHREIBEN_V9_PARAMS("outreach") },
  outreach_tkv: { version: 10, frueher: ERSTANSCHREIBEN_V9_PARAMS("outreach_tkv") },
  outreach_zahn: { version: 10, frueher: ERSTANSCHREIBEN_V9_PARAMS("outreach_zahn") },
  outreach_pkv: { version: 10, frueher: ERSTANSCHREIBEN_V9_PARAMS("outreach_pkv") },
  outreach_privatschutz: { version: 10, frueher: ERSTANSCHREIBEN_V9_PARAMS("outreach_privatschutz") },
  outreach_hausrat: { version: 10, frueher: ERSTANSCHREIBEN_V9_PARAMS("outreach_hausrat") },
  // Kfz gibt es erst ab v12; Einträge nur der Einheitlichkeit halber (ältere Fassungen sind die allgemeinen)
  outreach_kfz: { version: 10, frueher: ERSTANSCHREIBEN_V9_PARAMS("outreach_kfz") },
  outreach_kfz_wechsel: { version: 10, frueher: ERSTANSCHREIBEN_V9_PARAMS("outreach_kfz_wechsel") },
  outreach_kfz_neu: { version: 10, frueher: ERSTANSCHREIBEN_V9_PARAMS("outreach_kfz_neu") },
  outreach_kindersparplan: { version: 10, frueher: ERSTANSCHREIBEN_V9_PARAMS("outreach_kindersparplan") },
  // Maklervollmacht v6 (Ole, 04.12.2026): Berater als Platzhalter; v4 (Name fest eingesetzt) und v5 („damit wir“) nur der Link
  maklervollmacht: { version: 6, frueher: ["Vollmacht-Link"] },
  maklervollmacht_erinnerung: { version: 6, frueher: ["Vollmacht-Link"] },
};

/** Hat die Vorlage dieser Textversion schon die aktuelle Platzhalter-Belegung (REST_PARAMS)? Von Hand angelegte (0): nein. */
export function neuePlatzhalter(purpose: NoticePurpose, version: number): boolean {
  const ab = PLATZHALTER_AB[purpose];
  return !ab || (version > 0 && version >= ab.version);
}

export const NAECHSTE_FASSUNG: Partial<Record<NoticePurpose, NaechsteFassung>> = {
  // followup, followup_noshow, followup_last v5 (Vermittler-Nennung) sind seit 18.11.2026 aktiv (TEMPLATE_BODY, PURPOSE_VERSION)
  // campaign_cross_sell v5 (Rechtsvorprüfung 16.11.2026) ist seit 08.12.2026 aktiv (mit dem Berater als Platzhalter)
};

const ALL_PURPOSES = Object.keys(TEMPLATE_BODY) as NoticePurpose[];

/** Fassungen a/b eines Zwecks (b nur mit TEMPLATE_BODY_B). */
export function variantsFor(purpose: NoticePurpose): TemplateVariant[] {
  return TEMPLATE_BODY_B[purpose] ? ["a", "b"] : ["a"];
}

/** A/B-Fassung am Vorlagennamen: pg_outreach_tkv_v4_b_sie → „b“. */
export function variantOfName(name: string): TemplateVariant {
  return /_v\d+_b(?:_|$)/.test(name) ? "b" : "a";
}

/** Gibt es eine Du-Fassung? (Assistent, Termine, Nachfassen; Kampagnen und Empfehlungen siezen immer) */
export function hasDuVariant(purpose: NoticePurpose): boolean {
  return !!TEMPLATE_BODY[purpose].du;
}

/** Gibt es für diesen Zweck getrennte Du- und Sie-Fassungen? */
export function hasSieVariant(purpose: NoticePurpose): boolean {
  return hasDuVariant(purpose);
}

/** Ansprache, die für diesen Zweck tatsächlich gilt (Kampagnen/Empfehlungen: immer Sie). */
export function effectiveAnsprache(purpose: NoticePurpose, an: Ansprache): Ansprache {
  return an === "du" && hasDuVariant(purpose) ? "du" : "sie";
}

/** Alle Fassungen, die je Zweck bei Meta eingereicht werden. */
export function formsFor(purpose: NoticePurpose): TemplateForm[] {
  return hasDuVariant(purpose) ? ["du", "sie", "sie_ohne_name"] : ["sie", "sie_ohne_name"];
}

/** {{n}} → {{n+by}} */
function shiftVars(text: string, by: number): string {
  return text.replace(/\{\{(\d+)\}\}/g, (_, n: string) => `{{${Number(n) + by}}}`);
}

function bodyOf(purpose: NoticePurpose, variant: TemplateVariant): { du?: string; sie: string } {
  return (variant === "b" && TEMPLATE_BODY_B[purpose]) || TEMPLATE_BODY[purpose];
}

/** Hat die aktuelle Textversion dieses Zwecks den Berater als Platzhalter? */
function beraterAktuell(purpose: NoticePurpose): boolean {
  return beraterPlatzhalter(purpose, versionNo(templateVersionFor(purpose)));
}

/**
 * Reihenfolge der Werte nach dem Namen in der Vorlage einer Fassung: REST_PARAMS-Index bzw. Person-Marke. version: Text
 * einer älteren freigegebenen Fassung (FRUEHERER_TEXT), sonst der aktuelle.
 */
function restFolge(purpose: NoticePurpose, variant: TemplateVariant, version?: number): ({ n: number } | { marke: BeraterMarke })[] {
  const seen = new Set<number>();
  const body = (version !== undefined && FRUEHERER_TEXT[purpose]?.[version]) || bodyOf(purpose, variant);
  return tokensOf(body.sie).filter((t) => !("n" in t) || (!seen.has(t.n) && !!seen.add(t.n)));
}

/** Platzhalter nach dem Namen (Bezeichnungen) der aktuellen Textversion einer Fassung, mit Berater-Platzhaltern. */
export function restLabelsFor(purpose: NoticePurpose, variant: TemplateVariant = "a"): string[] {
  if (!beraterAktuell(purpose)) return [...REST_PARAMS[purpose]];
  return restFolge(purpose, variant).map((t) => ("n" in t ? REST_PARAMS[purpose][t.n - 2] : BERATER_PARAM[t.marke]));
}

/** Person für eine Ansprache aus den Namen (wie fillNames): nom/dat nach der Nennungsregel, voll = [Berater]. */
export function beraterWerte(names: TemplateNames | string, an: Ansprache): BeraterWerte {
  const n = typeof names === "string" ? { firm: names, advisor: names } : names;
  return { ...personAus(n, an), voll: n.advisor };
}

/**
 * Werte nach dem Namen für eine freigegebene Vorlage (rein): rest = Werte des Absenders (REST_PARAMS, ohne Person). Hat
 * die Vorlage den Berater als Platzhalter (Name ab BERATER_PLATZHALTER_AB), wird die Person an ihren Stellen eingesetzt,
 * sonst bleibt rest unverändert (ältere freigegebene Fassung bzw. von Hand angelegte Vorlage).
 */
export function vorlagenRest(purpose: NoticePurpose, tplName: string, rest: string[], werte: BeraterWerte | (() => BeraterWerte)): string[] {
  if (!beraterPlatzhalter(purpose, templateVersionOfName(tplName))) return rest;
  const w = typeof werte === "function" ? werte() : werte;
  return restFolge(purpose, variantOfName(tplName), templateVersionOfName(tplName)).map((t) => ("n" in t ? (rest[t.n - 2] ?? "") : w[BERATER_WERT[t.marke]]));
}

/**
 * Text für Freitext im offenen 24-h-Fenster (keine Meta-Vorlage, daher sofort die vorgemerkte nächste Fassung, z. B.
 * der KI-Hinweis nach Memo). Ohne vorgemerkte Fassung: derselbe Text wie die Vorlage.
 */
export function freitextBodyOf(purpose: NoticePurpose, variant: TemplateVariant = "a"): { du?: string; sie: string } {
  const n = NAECHSTE_FASSUNG[purpose];
  if (n) {
    if (variant === "b" && TEMPLATE_BODY_B[purpose]) return n.b ?? bodyOf(purpose, variant);
    return { du: n.du, sie: n.sie };
  }
  return bodyOf(purpose, variant);
}

/** Knöpfe im offenen Fenster: die der vorgemerkten nächsten Fassung, sonst die der freigegebenen Vorlage. */
export function freitextButtonsOf(purpose: NoticePurpose): string[] | undefined {
  return NAECHSTE_FASSUNG[purpose]?.knoepfe ?? TEMPLATE_BUTTONS[purpose];
}

/**
 * Vorlagentext einer Fassung (mit [Firma]/[Rolle], bis BERATER_PLATZHALTER_AB auch [Berater]/[BeraterNom]/[BeraterDat],
 * danach ist die Person ein Platzhalter). Statt einer Fassung geht auch die Ansprache:
 * „du“ → Du-Fassung (bzw. Sie, wenn es keine gibt), „sie“ → Sie-Fassung mit Namen.
 */
export function templateTextFor(purpose: NoticePurpose, form: TemplateForm | Ansprache = "du", variant: TemplateVariant = "a"): string {
  const b = bodyOf(purpose, variant);
  // Erstanschreiben ab v5: „Hallo“ auch gesiezt („Hallo Herr Müller,“), genau eine Begrüßung
  const gruss = isOutreachPurpose(purpose) ? "Hallo" : "Guten Tag";
  const text = form === "du" && b.du ? `Hallo {{1}}, ${b.du}` : form === "sie_ohne_name" ? `${gruss}, ${shiftVars(b.sie, -1)}` : `${gruss} {{1}}, ${b.sie}`;
  // Ab BERATER_PLATZHALTER_AB: die Person als Meta-Platzhalter statt fest eingesetzt (Ole, 08.12.2026)
  return beraterAktuell(purpose) ? mitBeraterPlatzhaltern(text) : text;
}

/** Platzhalter-Bezeichnungen einer Fassung (Reihenfolge {{1}}, {{2}} …). */
export function paramLabelsFor(purpose: NoticePurpose, form: TemplateForm | Ansprache = "du", variant: TemplateVariant = "a"): string[] {
  const rest = restLabelsFor(purpose, variant);
  if (form === "sie_ohne_name") return [...rest];
  return [NAME_PARAM[form === "du" && hasDuVariant(purpose) ? "du" : "sie"], ...rest];
}

/** Standardtexte (Du-Fassung, sonst Sie-Fassung) – z. B. als Vorschlag beim Anlegen von Hand. */
export const SUGGESTED_TEMPLATE_TEXT = Object.fromEntries(ALL_PURPOSES.map((p) => [p, templateTextFor(p, "du")])) as Record<NoticePurpose, string>;

/** Platzhalter der Standardtexte. */
export const PURPOSE_PARAMS = Object.fromEntries(ALL_PURPOSES.map((p) => [p, paramLabelsFor(p, "du")])) as Record<NoticePurpose, string[]>;

/** Sie-Fassungen (mit Namen) der Zwecke, die auch eine Du-Fassung haben. */
export const SIE_TEMPLATE_TEXT: Partial<Record<NoticePurpose, string>> = Object.fromEntries(
  ALL_PURPOSES.filter(hasDuVariant).map((p) => [p, templateTextFor(p, "sie")]),
);

/** Ist dieser (automatisch eingereichte) Vorlagenname eine Sie-Fassung? pg_outreach_v1_sie, …_sie_ohne_name_r2 */
export function isSieTemplateName(name: string): boolean {
  return /_sie(_ohne_name)?(_r\d+)?$/.test(name);
}

/**
 * [Firma], [Berater], [Rolle] und [Kurzname] einsetzen. Ein einzelner Name gilt für alle.
 * kurz = Vorname des Vermittlers laut Profil, sonst Agentur (Erstanschreiben v5, advisor-name.ts kurzNameFuerLeads).
 * [BeraterNom]/[BeraterDat] = Vermittler als Person nach der Nennungsregel (Ole, 17.11.2026, lib/vermittler-nennung.ts):
 * Sie „Herr Kannapinn“/„Herrn Kannapinn“, Du der Vorname. Aus `person` bzw. `vermittler` (lead-anrede.ts), sonst advisor.
 * [Berater] allein bleibt der volle Name (Selbstvorstellung „hier ist …“, Grußformel).
 */
export type TemplateNames = {
  firm: string;
  advisor: string;
  role?: string;
  kurz?: string;
  person?: { sie: VermittlerName; du: VermittlerName };
  vermittler?: { name: string | null; anrede: Salutation | null };
};

/** Vermittler als Person für Ansprache an (aus person bzw. vermittler, sonst der Beratername). */
export function personAus(names: TemplateNames, an: Ansprache): VermittlerName {
  if (names.person) return names.person[an];
  if (names.vermittler) return vermittlerName(an, { name: names.vermittler.name, anrede: names.vermittler.anrede, fallback: an === "du" ? names.kurz || names.advisor : names.advisor });
  return { nom: names.advisor, dat: names.advisor };
}
/** Ohne bekannten Status: neutral und immer zutreffend. */
export const ROLLE_STANDARD = ", Ihr Versicherungsvermittler";
export function fillNames(text: string, names: TemplateNames | string, an: Ansprache = "sie"): string {
  const n = typeof names === "string" ? { firm: names, advisor: names } : names;
  const person = text.includes("[BeraterNom]") || text.includes("[BeraterDat]") ? personAus(n, an) : null;
  return text
    .split("[BeraterNom]")
    .join(person?.nom ?? "")
    .split("[BeraterDat]")
    .join(person?.dat ?? "")
    .split("[Firma]")
    .join(n.firm)
    .split("[Berater]")
    .join(n.advisor)
    .split("[Rolle]")
    .join((n as TemplateNames).role ?? ROLLE_STANDARD)
    .split("[Kurzname]")
    .join((n as TemplateNames).kurz || n.firm);
}

/**
 * Selbstbezeichnung nach Status laut Erstinformation (Ole, 15.11.2026). „Versicherungsberater“ ist ein eigener,
 * geschützter Beruf (§ 34d Abs. 2 GewO) und passt auf keinen unserer Status. Ausschließlichkeitsvertreter: Name und
 * Gesellschaft („Anid Brand von der Allianz“), Mehrfachvertreter „Ihr Versicherungsvertreter“, Makler
 * „Ihr Versicherungsmakler“. Ergebnis wird direkt hinter den Namen gesetzt.
 */
export function rolleText(status: string | null | undefined, versicherer: readonly string[] = []): string {
  if (status === "makler") return ", Ihr Versicherungsmakler";
  if (status === "mehrfachvertreter") return ", Ihr Versicherungsvertreter";
  if (status === "vertreter") {
    const v = (versicherer[0] ?? "").trim();
    if (!v) return ", Ihr Versicherungsvertreter";
    if (/^(der|die|das|den|dem)\s/i.test(v)) return ` von ${v.replace(/^die\s/i, "der ")}`;
    return /verein\b/i.test(v) ? ` vom ${v}` : ` von der ${v}`;
  }
  return ROLLE_STANDARD;
}

/**
 * Welcher Wert gehört in {{1}}? Erkannt am Text, damit es auch für ältere und von Hand angelegte
 * Vorlagen stimmt: „Guten Tag {{1}}“ → Anrede und Nachname, „Guten Tag,“ ohne {{1}} am Anfang →
 * kein Namensplatzhalter, sonst (z. B. „Hallo {{1}}“) → Vorname.
 */
export type NameSlot = "vorname" | "anrede" | "ohne";
export function nameSlotOf(body: string, name?: string | null): NameSlot {
  const t = body.trim();
  if (/^Guten Tag \{\{1\}\}/.test(t)) return "anrede";
  if (/^(Guten Tag|Hallo)\s*[,!.]/.test(t)) return "ohne";
  // Erstanschreiben ab v5: Sie-Fassung „Hallo {{1}},“ mit „Herr Müller“ (nur automatisch eingereichte ab v5)
  if (/^Hallo \{\{1\}\}/.test(t) && name && isSieTemplateName(name) && templateVersionOfName(name) >= 5) return "anrede";
  return "vorname";
}

/** Textversion aus dem Vorlagennamen (pg_outreach_tkv_v5_sie → 5); 0 = von Hand angelegt bzw. unbekannt. */
export function templateVersionOfName(name: string): number {
  return Number(/^pg_[a-z_]+?_v(\d+)(?:_|$)/.exec(name)?.[1] ?? 0);
}

/** Ansprache, in der eine Vorlage geschrieben ist (du = Vorname-Fassung ohne „_sie“). */
export function templateAnspracheOf(t: { name: string; body: string }): Ansprache {
  return nameSlotOf(t.body, t.name) === "vorname" && !isSieTemplateName(t.name) ? "du" : "sie";
}

/**
 * Parameter für eine Vorlage: rest = Werte nach dem Namen (REST_PARAMS). null, wenn die Vorlage
 * einen Nachnamen braucht, der fehlt.
 */
export function templateParams(body: string, an: Ansprache, kontakt: AnredeKontakt | null | undefined, rest: string[], name?: string | null): string[] | null {
  const slot = nameSlotOf(body, name);
  if (slot === "ohne") return [...rest];
  if (slot === "anrede") {
    const name = anredeName("sie", kontakt);
    return name ? [name, ...rest] : null;
  }
  const first = kontaktParts(kontakt).first;
  return [first || (an === "du" ? "du" : "zusammen"), ...rest];
}

type Candidate = { name: string; body: string; auto?: boolean | null; headerFormat?: string | null };

/**
 * KI-Kennzeichnung nur in der ERSTEN Nachricht an einen Kontakt (Ole, 24.11.2026; KI-VO Art. 50 Abs. 1 und 5), nicht in
 * jeder Erinnerung. Das Erstanschreiben trägt sie in der Fußzeile, alle übrigen Nachfass-Vorlagen im Text. Diese Zwecke
 * können ebenfalls die erste Nachricht sein, ihr Text trägt sie aber nicht:
 *   booking_confirmation  Lead bucht online, bevor das Erstanschreiben rausgeht (Dankeseite des Formulars), bzw. der
 *                         Vermittler bucht für ihn: erste Nachricht ist die Terminbestätigung
 *   followup_nudge        Erinnerung ab v5 ohne „digitaler KI-Assistent“; erste Nachricht z. B. nach „Nicht erreicht“,
 *                         wenn kein Erstanschreiben rausging und kein Kalender verbunden ist
 * Für sie wird je Fassung zusätzlich eine Vorlage mit der Fußzeile „Digitaler KI-Assistent“ eingereicht (Name
 * …_ki, …_ki_sie, …_ki_sie_ohne_name; template-plan.ts). Sie geht nur raus, wenn im Chat noch keine Kennzeichnung steht
 * (kiKennzeichnungOffen), sonst die normale Fassung. Bis Meta sie freigegeben hat:
 *   "bevorzugt"  die normale Fassung (eine Terminbestätigung muss ankommen)
 *   "pflicht"    nur eine Fassung mit Kennzeichnung (ältere mit „KI-Assistent“ im Text), sonst keine Vorlage
 *                (NoTemplateError: der Aufrufer legt eine Anruf-Aufgabe an bzw. nimmt die nächste Vorlage)
 * Im offenen 24-h-Fenster (Freitext) bekommt die erste Nachricht jedes Zwecks die kursive Zeile darunter (mitKiZeile).
 */
export const KI_ERST: Partial<Record<NoticePurpose, "pflicht" | "bevorzugt">> = {
  booking_confirmation: "bevorzugt",
  followup_nudge: "pflicht",
};

/** Gibt es für diesen Zweck zusätzlich die Fassung mit KI-Fußzeile? */
export function hatKiFassung(purpose: NoticePurpose): boolean {
  return !!KI_ERST[purpose];
}

/** Fassung mit KI-Fußzeile am Vorlagennamen: pg_booking_confirmation_v4_ki_sie, …_ki, …_ki_sie_ohne_name_r2. */
export function istKiFassung(name: string): boolean {
  return /^pg_[a-z0-9_]+_ki(?:_sie(?:_ohne_name)?)?(?:_r\d+)?$/.test(name);
}

/** Trägt eine Vorlage die KI-Kennzeichnung? Fassung mit Fußzeile oder „KI-Assistent“ im Text (hasKiHinweis). */
export function traegtKiHinweis(t: { name: string; body: string }): boolean {
  return istKiFassung(t.name) || hasKiHinweis(t.body);
}

/** Zwecke im Namen des Vermittlers persönlich (Bestandskampagnen, Empfehlungen, Bewertungen): ohne KI-Kennzeichnung. */
const OHNE_KI_ZWECKE: readonly NoticePurpose[] = [
  "campaign_cross_sell",
  "campaign_review",
  "campaign_birthday",
  "campaign_renewal",
  "review_request",
  "referral_request",
  "referral_thanks",
  "referral_update",
];

/**
 * Wäre eine Systemnachricht dieses Zwecks jetzt die erste mit KI-Kennzeichnung in diesem Chat? Dann muss sie sie tragen.
 * Nur, wo im Chat eine KI antwortet: Assistent beim Kunden an und in diesem Chat nicht pausiert (hat der Vermittler
 * übernommen, schreibt dort ein Mensch; schaltet er den Assistenten wieder ein, stellt dieser den Hinweis seiner nächsten
 * Antwort voran, bot.ts). Nicht zugestellte Nachrichten (Status „failed“) zählen nicht: Der Kontakt hat sie nie gesehen.
 * Hat der Assistent im Chat schon selbst geantwortet, ist die Nachricht nicht mehr die erste: Seine erste Antwort trägt
 * den Hinweis immer bzw. holt ihn nach (bot.ts kiHinweisNoetig, z. B. in Chats von vor dem 15.11.2026).
 */
export async function kiKennzeichnungOffen(o: {
  customerId: string;
  conversationId: string | null | undefined;
  purpose: NoticePurpose;
  /** Conversation.botActive, falls schon geladen (sonst wird es nachgeschlagen) */
  botActive?: boolean | null;
}): Promise<boolean> {
  if (OHNE_KI_ZWECKE.includes(o.purpose)) return false;
  const agent = await prisma.agentConfig.findUnique({ where: { customerId: o.customerId }, select: { active: true } });
  if (!agent?.active) return false;
  if (!o.conversationId) return true;
  const botActive = o.botActive ?? (await prisma.conversation.findUnique({ where: { id: o.conversationId }, select: { botActive: true } }))?.botActive;
  if (botActive === false) return false;
  const hit = await prisma.message.findFirst({
    where: {
      conversationId: o.conversationId,
      direction: "outbound",
      AND: [{ OR: [{ status: null }, { status: { not: "failed" } }] }, { OR: [{ body: { contains: KI_KENNZEICHEN, mode: "insensitive" } }, { sentBy: "bot" }] }],
    },
    select: { id: true },
  });
  return !hit;
}

/** Ist der Vorlagenname die aktuelle automatisch eingereichte Fassung dieses Zwecks? */
export function isCurrentTemplateName(name: string, purpose: NoticePurpose): boolean {
  return new RegExp(`^pg_${purpose}_${templateVersionFor(purpose)}(?:_|$)`).test(name);
}

/**
 * Beste freigegebene Vorlage für Ansprache und Kontakt (rein, testbar). Liste: neueste zuerst.
 * Reihenfolge Sie: aktuelle Sie-Fassung mit Namen (nur mit Nachnamen) → Sie ohne Namen → ältere
 * Sie-Fassung → irgendeine. Du: aktuelle Du-Fassung → ältere Du-Fassung → irgendeine.
 * So bleibt bis zur Freigabe der neuen Fassung die bisherige freigegebene im Einsatz.
 * opts.variant: bevorzugte A/B-Fassung (die andere aktuelle Fassung kommt danach, vor älteren).
 * opts.documentHeader: false = Vorlagen mit PDF im Kopf ausschließen (kein PDF verfügbar).
 * opts.kiErst: Die Nachricht ist die erste mit KI-Kennzeichnung im Chat (KI_ERST): zuerst unter den Vorlagen wählen, die
 * sie tragen (Fassung mit Fußzeile bzw. „KI-Assistent“ im Text); gibt es keine, bei „pflicht“ keine Vorlage, sonst die
 * normale. Ohne kiErst nie die Fassung mit Fußzeile, außer es ist sonst keine freigegeben.
 */
export function rankTemplates<T extends Candidate>(
  list: T[],
  purpose: NoticePurpose,
  ansprache: Ansprache,
  kontakt: AnredeKontakt | null | undefined,
  opts: { variant?: TemplateVariant; documentHeader?: boolean; kiErst?: boolean } = {},
): { tpl: T; current: boolean; variant: TemplateVariant; params: (rest: string[]) => string[] } | null {
  // Erstanschreiben: jede sendbare Fassung trägt die Kennzeichnung (Text bis v7, Fußzeile ab v8), keine Gruppen
  const gruppen: T[][] = isOutreachPurpose(purpose)
    ? [list]
    : opts.kiErst
      ? [list.filter((t) => traegtKiHinweis(t)), ...(KI_ERST[purpose] === "pflicht" ? [] : [list.filter((t) => !traegtKiHinweis(t))])]
      : [list.filter((t) => !istKiFassung(t.name)), list.filter((t) => istKiFassung(t.name))];
  for (const gruppe of gruppen) {
    const r = rankGruppe(gruppe, purpose, ansprache, kontakt, opts);
    if (r) return r;
  }
  return null;
}

/** Beste Vorlage innerhalb einer Gruppe (siehe rankTemplates). */
function rankGruppe<T extends Candidate>(
  list: T[],
  purpose: NoticePurpose,
  ansprache: Ansprache,
  kontakt: AnredeKontakt | null | undefined,
  opts: { variant?: TemplateVariant; documentHeader?: boolean },
): { tpl: T; current: boolean; variant: TemplateVariant; params: (rest: string[]) => string[] } | null {
  const an = effectiveAnsprache(purpose, ansprache);
  const hasName = !!anredeName("sie", kontakt);
  // Unter älteren Fassungen die neueste bevorzugen (v2 vor v1)
  const older = (n: string) => 0.5 - Math.min(Number(/^pg_[a-z_]+?_v(\d+)(?:_|$)/.exec(n)?.[1] ?? 0), 99) / 1000;
  const strict = CURRENT_VERSION_ONLY.includes(purpose);
  const olderAuto = (n: string) =>
    new RegExp(`^pg_${purpose}_v\\d+`).test(n) && !isCurrentTemplateName(n, purpose) && templateVersionOfName(n) < (MINDEST_VERSION[purpose] ?? Infinity);
  const wanted = opts.variant ?? "a";
  const score = (t: T): number | null => {
    if (strict && olderAuto(t.name)) return null; // alter Text darf nicht mehr raus
    if (opts.documentHeader === false && t.headerFormat === "DOCUMENT") return null;
    const slot = nameSlotOf(t.body, t.name);
    if (slot === "anrede" && !hasName) return null; // bräuchte einen Nachnamen
    const sieWording = slot !== "vorname" || isSieTemplateName(t.name) || !hasDuVariant(purpose);
    const cur = isCurrentTemplateName(t.name, purpose) ? (variantOfName(t.name) === wanted ? 0 : 0.25) : older(t.name);
    if (an === "du") {
      if (slot === "vorname" && !sieWording) return 0 + cur;
      if (slot !== "vorname") return 2 + cur;
      return 3 + cur;
    }
    if (slot === "anrede") return 0 + cur;
    if (slot === "ohne") return 1 + cur;
    if (sieWording) return 2 + cur;
    return 3 + cur;
  };
  let best: { tpl: T; s: number } | null = null;
  for (const t of list) {
    const s = score(t);
    if (s !== null && (!best || s < best.s)) best = { tpl: t, s };
  }
  if (!best) return null;
  const tpl = best.tpl;
  const current = isCurrentTemplateName(tpl.name, purpose);
  return { tpl, current, variant: current ? variantOfName(tpl.name) : "a", params: (rest) => templateParams(tpl.body, an, kontakt, rest, tpl.name) ?? [...rest] };
}

/** PDF der Erstinformation fürs Erstanschreiben: vollständig, nur als Entwurf (Angaben unvollständig) oder gar nicht. */
export type OutreachPdf = "vollstaendig" | "entwurf" | "keins";

export type OutreachPick<T> = NonNullable<ReturnType<typeof rankTemplates<T & Candidate>>> & {
  purpose: NoticePurpose;
  /** Textversion der gewählten Vorlage (0 = von Hand angelegt) */
  version: number;
  /** Welches PDF in den Kopf gehört (immer eines: das Erstanschreiben geht nie ohne Erstinformation raus) */
  dokument: "vollstaendig" | "entwurf";
};

/**
 * Erstanschreiben als Vorlage über Produkt und allgemeine Fassung hinweg (Ole, 17.11.2026, rein, testbar).
 * Regel (Live-Test 17.11.2026): Das Erstanschreiben geht NIE ohne Erstinformation raus. Als Vorlage (Fenster zu) kommen
 * deshalb nur Vorlagen mit PDF-Kopf in Frage; die „_ohnepdf“-Fassungen nie (im offenen Fenster geht Freitext mit dem PDF
 * als Nachricht 2, outreach.ts). Das PDF: vollständig, sonst im aktuellen Stand („entwurf“); gibt es gar keins →
 * { wartenAufPdf } (nicht senden, Vermittler und Admin bekommen einen Hinweis).
 * Ansprache: Sie-Kunden bekommen nie eine Du-Fassung (Live-Test 17.11.2026: Du-Text an einen Sie-Kunden, weil nur die
 * Du-Fassung lokal freigegeben war). Die neueste freigegebene Textversion gewinnt, bei gleicher Version die des Produkts
 * (purposes[0]) vor der allgemeinen; innerhalb davon wie rankTemplates (Anrede-Fassung).
 * null = keine passende freigegebene Vorlage (Erstanschreiben wartet, NoTemplateError).
 */
export function rankOutreach<T extends Candidate & { purpose: string }>(
  list: T[],
  purposes: NoticePurpose[],
  ansprache: Ansprache,
  kontakt: AnredeKontakt | null | undefined,
  opts: {
    variant?: TemplateVariant;
    pdf: OutreachPdf;
    /**
     * Höchste Textversion je Zweck (Ole, 19.11.2026): v10 hat eine feste Frage; beantwortet das Formular sie schon bzw.
     * passt sie nicht zum Lead (allgemeine Telefonatsfrage für einen Produkt-Lead), höchstens v9. Von Hand angelegte
     * Vorlagen (Version 0) bleiben erlaubt.
     */
    maxVersion?: Partial<Record<string, number>>;
  },
): OutreachPick<T> | { wartenAufPdf: true } | null {
  const ver = (t: T) => templateVersionOfName(t.name);
  const passt = (t: T) =>
    (purposes as string[]).includes(t.purpose) &&
    !(ver(t) > (opts.maxVersion?.[t.purpose] ?? Infinity)) &&
    t.headerFormat === "DOCUMENT" &&
    !(ansprache === "sie" && hasDuVariant(t.purpose as NoticePurpose) && templateAnspracheOf(t) === "du");
  const mine = list.filter(passt);
  // Neueste zuerst, von Hand angelegte (Version 0) zuletzt
  const versions = [...new Set(mine.map(ver))].sort((x, y) => (x === 0 ? 1 : y === 0 ? -1 : y - x));
  let pick: (NonNullable<ReturnType<typeof rankTemplates<T>>> & { purpose: NoticePurpose; version: number }) | null = null;
  outer: for (const v of versions) {
    for (const p of purposes) {
      const r = rankTemplates(
        mine.filter((t) => t.purpose === p && ver(t) === v),
        p,
        ansprache,
        kontakt,
        { variant: p === purposes[0] ? opts.variant : "a" },
      );
      if (r) {
        pick = { ...r, purpose: p, version: v };
        break outer;
      }
    }
  }
  if (!pick) return null;
  if (opts.pdf === "keins") return { wartenAufPdf: true };
  return { ...pick, dokument: opts.pdf };
}

/** Die Erstinformation fehlt ganz (PDF nicht erzeugbar): Erstanschreiben wartet und wird erneut versucht. */
export class ErstinfoPdfFehltError extends Error {
  constructor() {
    super("Erstinformation als PDF nicht verfügbar: Erstanschreiben wartet.");
  }
}

/**
 * Schnellantwort-Knopf für Direktwerbung (Kampagnen an Bestandskunden): Hinweis auf das
 * Widerspruchsrecht (Art. 21 Abs. 4 DSGVO). Ein Klick kommt als Antwort mit diesem Text
 * zurück und wird wie „STOPP“ behandelt (lib/bestand/campaigns.ts → handleCampaignReply).
 */
export const OPT_OUT_BUTTON = "Keine Nachrichten mehr";

/** Knopftexte (Antworten verarbeitet lib/whatsapp/knopf.ts). Meta: höchstens 25 Zeichen, interaktiv 20. */
export const KNOPF = {
  passt: "Ja, passt",
  verschieben: "Bitte verschieben",
  terminVerschieben: "Termin verschieben",
  neuerTermin: "Ja, neuer Termin",
  keinBedarfMehr: "Kein Bedarf mehr",
  nochAktuell: "Ja, noch aktuell",
  neinDanke: "Nein, danke",
  ersteZeit: "Erste Zeit passt",
  zweiteZeit: "Zweite Zeit passt",
  andereZeit: "Andere Zeit",
  weiter: "Ja, weitermachen",
  beitrag: "Eher der Beitrag",
  leistung: "Eher die Leistung",
  gernPruefen: "Ja, gern prüfen",
  keinBedarf: "Kein Bedarf",
  gern: "Ja, gern",
  /** Bestätigung ab v5 und Nachfrage nach etwa 3 Stunden: Vorbereitung lieber im Termin (Ole, 26.11.2026) */
  imTermin: "Lieber im Termin",
  /** Bestätigung ab v8 (Ole, 19.12.2026): Zusage bzw. anderer Termin (im offenen Fenster kurz, höchstens 20 Zeichen) */
  dabei: "Ja, ich bin da",
  andererTermin: "Lieber anderer Termin",
  andererTerminKurz: "Anderer Termin",
  /** Nachfrage ab v4 (Ole, 19.12.2026) */
  los: "Ja, los",
  /** Telefontermin nicht erreicht (Ole, 19.12.2026) */
  zurueckrufen: "Jetzt zurückrufen",
  in15: "In 15 Min.",
  neuerTerminKurz: "Neuer Termin",
} as const;

/** Payloads unter der Bestätigung ab v8 (knopf.ts). */
export const DABEI_PAYLOADS = ["dabei:ja", "dabei:anders"] as const;
/** Payloads unter „Telefontermin nicht erreicht“ (knopf.ts). */
export const RUECKRUF_PAYLOADS = ["rueckruf:jetzt", "rueckruf:15", "rueckruf:neu"] as const;

/** Payloads der Knöpfe unter der Bestätigung ab v5 bzw. der Nachfrage nach etwa 3 Stunden (knopf.ts). */
export const VORBEREITUNG_PAYLOADS = ["vorbereitung:ja", "vorbereitung:termin"] as const;

/**
 * Schnellantwort-Knöpfe je Zweck (statisch in der Vorlage; beim Senden optional mit eigenem Payload, z. B. der
 * Startzeit eines Terminvorschlags). Werbung trägt immer den Abmeldeknopf.
 */
export const TEMPLATE_BUTTONS: Partial<Record<NoticePurpose, string[]>> = {
  // Erstanschreiben v6 bis v9 ohne Knöpfe in der Vorlage (die erste Frage war ein Platzhalter). Ab v10 (Ole, 19.11.2026)
  // die Antwortknöpfe der festen Frage (auch in Fassung b). Freigegebene ältere Fassungen tragen ihre Knöpfe weiter
  // (MessageTemplate.buttons); im Freitext passen sie zur gestellten Frage (erstanschreiben.ts ersteFrageKnoepfe).
  outreach: [...ERSTANSCHREIBEN_V10.outreach.knoepfe],
  outreach_tkv: [...ERSTANSCHREIBEN_V10.outreach_tkv.knoepfe],
  outreach_zahn: [...ERSTANSCHREIBEN_V10.outreach_zahn.knoepfe],
  outreach_pkv: [...ERSTANSCHREIBEN_V10.outreach_pkv.knoepfe],
  outreach_privatschutz: [...ERSTANSCHREIBEN_V10.outreach_privatschutz.knoepfe],
  outreach_hausrat: [...ERSTANSCHREIBEN_V10.outreach_hausrat.knoepfe],
  outreach_kfz: [...ERSTANSCHREIBEN_V10.outreach_kfz.knoepfe],
  outreach_kfz_wechsel: [...ERSTANSCHREIBEN_V10.outreach_kfz_wechsel.knoepfe],
  outreach_kfz_neu: [...ERSTANSCHREIBEN_V10.outreach_kfz_neu.knoepfe],
  outreach_kindersparplan: [...ERSTANSCHREIBEN_V10.outreach_kindersparplan.knoepfe],
  // ab v5 (Ole, 26.11.2026): Frage nach der Vorbereitung; v4 trug „Termin verschieben“ (bleibt an der freigegebenen v4)
  // ab v8 (Ole, 19.12.2026): Zusage; v5 bis v7 trugen [Ja, gern] [Lieber im Termin] (bleibt an der freigegebenen Vorlage)
  booking_confirmation: [KNOPF.dabei, KNOPF.andererTermin],
  booking_prep_nudge: [KNOPF.los, KNOPF.imTermin],
  termin_nicht_erreicht: [KNOPF.zurueckrufen, KNOPF.in15, KNOPF.neuerTerminKurz],
  reminder: [KNOPF.passt, KNOPF.verschieben],
  reminder_soon: [KNOPF.passt, KNOPF.verschieben],
  reminder_angebot: [KNOPF.passt, KNOPF.verschieben],
  reminder_soon_angebot: [KNOPF.passt, KNOPF.verschieben],
  reminder_start: [KNOPF.verschieben],
  appt_halbzeit: [KNOPF.passt, KNOPF.verschieben],
  reschedule: [KNOPF.passt, KNOPF.verschieben],
  followup: [KNOPF.ersteZeit, KNOPF.zweiteZeit, KNOPF.andereZeit],
  followup_nudge: [KNOPF.weiter, KNOPF.keinBedarfMehr],
  followup_offer: [KNOPF.beitrag, KNOPF.leistung, KNOPF.keinBedarfMehr],
  followup_offer_selbst: [KNOPF.beitrag, KNOPF.leistung, KNOPF.keinBedarfMehr],
  offer_bedenkzeit: [KNOPF.beitrag, KNOPF.leistung, KNOPF.keinBedarfMehr],
  followup_noshow: [KNOPF.neuerTermin, KNOPF.keinBedarfMehr],
  followup_absage: [KNOPF.neuerTermin, KNOPF.keinBedarfMehr],
  followup_last: [KNOPF.nochAktuell, KNOPF.neinDanke],
  campaign_cross_sell: [KNOPF.gernPruefen, KNOPF.keinBedarf, OPT_OUT_BUTTON],
  campaign_review: [KNOPF.gern, KNOPF.keinBedarf, OPT_OUT_BUTTON],
  campaign_birthday: [OPT_OUT_BUTTON],
  campaign_renewal: [KNOPF.gernPruefen, KNOPF.keinBedarf, OPT_OUT_BUTTON],
  referral_request: [OPT_OUT_BUTTON],
  review_request: [OPT_OUT_BUTTON],
};

/**
 * Kopf der Vorlage: Erstinformation als PDF (§ 16 VersVermV, dauerhafter Datenträger) im Erstanschreiben.
 * Beim Einreichen mit Beispiel-PDF, beim Senden mit dem PDF-Link des Kunden (lib/whatsapp/template-plan.ts).
 */
export const TEMPLATE_HEADER: Partial<Record<NoticePurpose, "DOCUMENT">> = Object.fromEntries(OUTREACH_PURPOSES.map((p) => [p, "DOCUMENT"]));

/** Fußzeile unter Vorlagen mit PDF im Kopf (Meta: höchstens 60 Zeichen, ohne Platzhalter), bis v7. */
export const ERSTINFO_FOOTER = "Oben: unsere Erstinformation, wie gesetzlich vorgesehen";

/** Fußzeile ab Erstanschreiben v8 (Ole, 17.11.2026): KI-Kennzeichnung und Hinweis auf das PDF, höchstens 60 Zeichen. */
export const ERSTINFO_FOOTER_V8 = "KI-Assistent · Oben: Erstinformation (gesetzlich)";

/** Fußzeile ab Erstanschreiben v9 (Ole, 18.11.2026): KI-Kennzeichnung und Hinweis auf das PDF, höchstens 60 Zeichen. */
export { ERSTINFO_FOOTER_V9 } from "@/lib/whatsapp/erstanschreiben";

/** Fußzeile ab Erstanschreiben v10 (Ole, 19.11.2026): nur „KI-Assistent“ (Recht: Hinweis auf die Erstinformation entfällt). */
export { ERSTINFO_FOOTER_V10, ERSTINFO_FOOTER_V12 } from "@/lib/whatsapp/erstanschreiben";

/** Fußzeile einer Vorlage mit PDF-Kopf je Textversion („v8“ bzw. 8). */
export function erstinfoFooterFor(version: string | number): string {
  const v = typeof version === "number" ? version : Number(/^v(\d+)$/.exec(version)?.[1] ?? 0);
  return v >= 12 ? ERSTINFO_FOOTER_V12 : v >= 10 ? ERSTINFO_FOOTER_V10 : v >= 9 ? ERSTINFO_FOOTER_V9 : v >= 8 ? ERSTINFO_FOOTER_V8 : ERSTINFO_FOOTER;
}

/** Markierung im gespeicherten Text, wenn das PDF der Erstinformation im Kopf der Vorlage mitging (ki-hinweis.ts). */
export const ERSTINFO_HEADER_MARK = ERSTINFO_KOPF;

export class NoTemplateError extends Error {
  constructor(purpose: string) {
    super(`Keine freigegebene WhatsApp-Vorlage für „${purpose}".`);
    this.name = "NoTemplateError";
  }
}

/** Freigegebene Vorlage für Kunde, Zweck und Kontakt samt Parametern (siehe rankTemplates). */
export async function pickTemplate(
  customerId: string,
  purpose: NoticePurpose,
  kontakt?: AnredeKontakt | null,
  opts: { variant?: TemplateVariant; documentHeader?: boolean; kiErst?: boolean } = {},
) {
  const [customer, approved] = await Promise.all([
    prisma.customer.findUnique({ where: { id: customerId }, select: { leadAddress: true } }),
    prisma.messageTemplate.findMany({ where: { customerId, purpose, status: "approved" }, orderBy: { updatedAt: "desc" } }),
  ]);
  return rankTemplates(approved, purpose, asAnsprache(customer?.leadAddress), kontakt ?? null, opts);
}

/**
 * Freigegebene Vorlage für den Versand: passend zur Ansprache des Kunden und zum Kontakt (mit
 * Nachnamen „Guten Tag Frau Schneider“, sonst „Guten Tag“). Der Erstkontakt wird nie blockiert,
 * solange irgendeine freigegeben ist.
 */
export async function pickApprovedTemplate(customerId: string, purpose: NoticePurpose, kontakt?: AnredeKontakt | null) {
  return (await pickTemplate(customerId, purpose, kontakt))?.tpl ?? null;
}

/** Anzahl verschiedener Platzhalter {{n}} in einem Vorlagentext. */
export function placeholderCount(body: string): number {
  return new Set([...body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1])).size;
}

/** {{1}}, {{2}} … durch Parameter ersetzen. */
export function renderTemplate(body: string, params: string[]): string {
  return body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => params[Number(n) - 1] ?? "");
}

/**
 * Freitext für das offene 24-h-Fenster: Anrede-Zeile nach Regel plus Text der aktuellen bzw. vorgemerkten Fassung.
 * rest = Werte nach dem Namen (REST_PARAMS).
 */
export function noticeText(
  purpose: NoticePurpose,
  an: Ansprache,
  names: TemplateNames | string,
  kontakt: AnredeKontakt | null | undefined,
  rest: string[],
  variant: TemplateVariant = "a",
): string {
  const eff = effectiveAnsprache(purpose, an);
  // Erstanschreiben: „Hallo Herr Müller,“ bzw. „Hallo,“ (wie die Vorlage ab v5)
  const name = isOutreachPurpose(purpose) ? anredeName(eff, kontakt) : null;
  const zeile = isOutreachPurpose(purpose) ? (name ? `Hallo ${name},` : "Hallo,") : anredeZeile(eff, kontakt);
  return `${zeile} ${noticeBody(purpose, an, names, rest, variant)}`;
}

/**
 * Text eines Zwecks NACH der Anrede-Zeile, Namen und Platzhalter eingesetzt (rest = Werte nach dem Namen, REST_PARAMS).
 * Für Absender mit eigener Anrede-Zeile (z. B. die Nachfass-Abfolgen, lib/lead-sequences.ts).
 */
export function noticeBody(purpose: NoticePurpose, an: Ansprache, names: TemplateNames | string, rest: string[], variant: TemplateVariant = "a"): string {
  const eff = effectiveAnsprache(purpose, an);
  const b = freitextBodyOf(purpose, variant);
  return renderTemplate(fillNames(eff === "du" && b.du ? b.du : b.sie, names, eff), ["", ...rest]);
}

/** Vorname aus „Vorname Nachname" (Fallback neutral). */
export function firstNameOf(name: string | null | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first || "du";
}

/** Knöpfe, die als interaktive Nachricht im offenen Fenster gehen (WhatsApp: höchstens 3, je 20 Zeichen). */
export function interactiveButtons(buttons: readonly string[] | undefined): string[] | null {
  const list = buttons ?? [];
  if (!list.length || list.length > 3 || list.some((b) => b.length > 20)) return null;
  return [...list];
}

/** Komponenten für den Versand einer Vorlage: Kopf (PDF), Text-Parameter, Knopf-Payloads (rein, testbar). */
export function templateComponents(opts: {
  params: string[];
  document?: { link: string; filename: string } | null;
  buttonPayloads?: string[] | null;
  buttonCount?: number;
}): unknown[] | undefined {
  const components: unknown[] = [];
  if (opts.document) components.push({ type: "header", parameters: [{ type: "document", document: { link: opts.document.link, filename: opts.document.filename } }] });
  // Meta lehnt leere Parameter ab
  if (opts.params.length) components.push({ type: "body", parameters: opts.params.map((p) => ({ type: "text", text: p.trim() || "-" })) });
  const payloads = opts.buttonPayloads ?? [];
  if (payloads.length && payloads.length <= (opts.buttonCount ?? 0)) {
    payloads.forEach((payload, i) => components.push({ type: "button", sub_type: "quick_reply", index: String(i), parameters: [{ type: "payload", payload }] }));
  }
  return components.length ? components : undefined;
}

/**
 * System-Nachricht senden und als Outbound-Message persistieren (damit Inbox
 * und Bot-Verlauf sie sehen). Verknüpft die Konversation optional mit dem Lead.
 */
export async function sendWhatsAppNotice(opts: {
  customerId: string;
  to: string;
  purpose: NoticePurpose;
  /**
   * Parameter wie in PURPOSE_PARAMS: [Vorname, …weitere]. Der Namensplatzhalter wird je nach
   * gewählter Vorlage ersetzt (Vorname, „Frau Schneider“ oder entfällt), siehe rankTemplates.
   */
  params: string[];
  /** Parameter für ältere freigegebene Fassungen, deren Platzhalter anders belegt sind (z. B. v3 mit Link). */
  legacyParams?: string[];
  /**
   * Parameter je nach gewählter Vorlage (Version, Ansprache der Fassung, aktuell oder älter); hat Vorrang vor
   * params/legacyParams. Erstanschreiben: v5 mit „Ihre Katze“ bzw. „deine Katze“, v4 mit Produkt, v3 mit Link.
   */
  paramsFor?: (t: { version: number; ansprache: Ansprache; current: boolean; purpose: NoticePurpose }) => string[];
  /** Freitext für das offene 24h-Fenster (und Fallback-Inhalt der Inbox). */
  text: string;
  /**
   * Namen für den Berater-Platzhalter (BERATER_PLATZHALTER_AB), falls schon geladen (z. B. ansprechpartner des Leads).
   * Ohne: wird bei Bedarf wie im Freitext bestimmt (lib/lead-anrede.ts ansprechpartner: zuständiger Berater, sonst Inhaber).
   */
  berater?: TemplateNames | null;
  leadId?: string | null;
  contactName?: string | null;
  /** Name und Anrede des Kontakts (sonst nur contactName, Anrede unbekannt). */
  anrede?: AnredeKontakt | null;
  /** PDF für Vorlagen mit Dokument im Kopf (Erstinformation). Ohne: solche Vorlagen werden übersprungen. */
  document?: { link: string; filename: string } | null;
  /**
   * Erstanschreiben (rankOutreach): weitere Zwecke, die mit dem Zweck zusammen nach Version gewählt werden (allgemeine
   * Fassung „outreach“ nach dem Produkt), und das PDF der Erstinformation im aktuellen Stand, falls sie unvollständig ist.
   */
  outreach?: { fallbackPurposes: NoticePurpose[]; documentEntwurf?: { link: string; filename: string } | null; maxVersion?: Partial<Record<string, number>> };
  /** Payloads der Schnellantwort-Knöpfe (z. B. „slot:2026-11-17T09:00:00.000Z“), nur für die aktuelle Fassung. */
  buttonPayloads?: string[];
  /** Payloads je Textversion der gewählten Vorlage (hat Vorrang vor buttonPayloads; null = ohne Payload, Knopftext gilt). */
  buttonPayloadsFor?: (version: number) => string[] | null;
  /** Knöpfe im offenen Fenster (Standard: TEMPLATE_BUTTONS des Zwecks, wenn sie interaktiv passen); [] = keine. */
  textButtons?: string[];
  /** Payloads der Knöpfe im offenen Fenster, falls sie von buttonPayloads (Vorlage) abweichen (z. B. Bestätigung ab v5). */
  textPayloads?: string[];
  /** A/B-Fassung (Standard: fest je Lead bzw. Nummer zugeteilt, siehe lib/whatsapp/ab-test.ts). */
  variant?: TemplateVariant;
  /**
   * Der Vermittler bzw. Admin sendet selbst per Klick (Nachfassen im Chat, Test an mich). Ohne: automatische
   * Nachricht, nur an Kontakte aus der Pipeline (lib/whatsapp/nur-leads.ts, sonst WhatsAppKeinLeadError).
   */
  manuell?: boolean;
}): Promise<{
  mode: "text" | "template";
  conversationId: string;
  messageId?: string | null;
  variant: TemplateVariant | null;
  documentHeader: boolean;
  /** Zweck der gesendeten Vorlage (beim Erstanschreiben ggf. die allgemeine Fassung) */
  purpose: NoticePurpose;
  /** Textversion der gesendeten Vorlage (null = Freitext) */
  version: number | null;
  /** PDF im Kopf: vollständig oder Entwurf (Erstinformation unvollständig) */
  pdf: "vollstaendig" | "entwurf" | null;
}> {
  const account = await prisma.whatsAppAccount.findUnique({
    where: { customerId: opts.customerId },
  });
  if (!account || account.status !== "connected" || !account.apiKeyEnc) {
    throw new Error("Kein verbundenes WhatsApp-Konto für diesen Kunden.");
  }

  const existing = await prisma.conversation.findUnique({
    where: {
      customerId_contactPhone: {
        customerId: opts.customerId,
        contactPhone: opts.to,
      },
    },
    select: { id: true, windowExpiresAt: true, optedOutAt: true, leadId: true, botActive: true },
  });
  // „STOPP“: keine Nachrichten mehr an diese Nummer (lib/whatsapp/stopp.ts)
  if (existing?.optedOutAt) throw new WhatsAppOptOutError();
  // Häkchen zur Einwilligung im Leadformular fehlt: kein WhatsApp, außer der Lead hat selbst per WhatsApp geschrieben
  const leadId = opts.leadId ?? existing?.leadId ?? null;
  if (leadId) {
    const l = await prisma.lead.findUnique({ where: { id: leadId }, select: { waConsent: true, waUnavailableAt: true, waUnavailablePhone: true, phone: true } });
    // Kein WhatsApp (Nummer nicht erreichbar, lib/whatsapp/kein-whatsapp.ts): keine weiteren Nachrichten an diese Nummer,
    // außer der Lead schreibt selbst. Die Sperre gilt je Nummer (Ole, 19.12.2026, Fall Barg: Nummer aus der Buchung bleibt frei).
    const { waGesperrtFuer } = await import("@/lib/whatsapp/kein-whatsapp-nummer");
    if (l?.waConsent === "nein" || (l && waGesperrtFuer(l, opts.to))) {
      const wrote = existing ? await prisma.message.count({ where: { conversationId: existing.id, direction: "inbound" } }) : 0;
      if (!wrote) throw l.waConsent === "nein" ? new WhatsAppNoConsentError() : new WhatsAppUnavailableError();
    }
  }
  // Festnetznummern werden nicht mehr vorab gesperrt (Ole, 21.11.2026: manche haben WhatsApp, z. B. über Superchat).
  // Kommt „kein WhatsApp“ zurück, übernimmt lib/whatsapp/kein-whatsapp.ts mit Grund „festnetz“.
  // Allowlist (Ole, 16.11.2026): automatische Nachrichten nur an Leads aus der Pipeline bzw. (Kampagnen, Empfehlungen)
  // an importierte Bestandskunden. Nie an unbekannte Kontakte, z. B. private Chats der Business-App (Coexistence).
  if (!opts.manuell) {
    const { pruefeAutomatik } = await import("@/lib/whatsapp/nur-leads");
    await pruefeAutomatik({ customerId: opts.customerId, to: opts.to, purpose: opts.purpose, leadId, conversationId: existing?.id ?? null });
  }
  const windowOpen =
    !!existing?.windowExpiresAt && existing.windowExpiresAt.getTime() > Date.now();
  // KI-Kennzeichnung (KI-VO Art. 50 Abs. 1 und 5; Ole, 24.11.2026): Sie gehört in die ERSTE Nachricht an den Kontakt und
  // wird danach nicht wiederholt. Steht im Chat noch keine, muss diese Nachricht sie tragen (KI_ERST).
  const kiErst = await kiKennzeichnungOffen({ customerId: opts.customerId, conversationId: existing?.id, botActive: existing?.botActive, purpose: opts.purpose });

  const apiKey = decryptSecret(account.apiKeyEnc);
  let mode: "text" | "template";
  let body: string;
  let messageId: string | null;
  let pricingCategory: string | null = null;
  let variant: TemplateVariant | null = null;
  let documentHeader = false;
  let purpose: NoticePurpose = opts.purpose;
  let version: number | null = null;
  let pdf: "vollstaendig" | "entwurf" | null = null;

  if (windowOpen) {
    mode = "text";
    // Erste Nachricht ohne Kennzeichnung im Text: kursive Zeile „Digitaler KI-Assistent“ darunter (wie das Erstanschreiben)
    body = kiErst ? mitKiZeile(opts.text) : opts.text;
    const buttons = interactiveButtons(opts.textButtons ?? freitextButtonsOf(opts.purpose));
    if (buttons) {
      // Interaktive Knöpfe; die ID trägt den Payload (z. B. Terminvorschlag), sonst den Knopftext
      const ids = buttons.map((b, i) => opts.textPayloads?.[i] ?? opts.buttonPayloads?.[i] ?? b);
      messageId = (await sendButtons(apiKey, opts.to, body, buttons.map((title, i) => ({ id: ids[i], title })))).messageId;
    } else {
      messageId = (await sendText(apiKey, opts.to, body)).messageId;
    }
  } else {
    const kontakt: AnredeKontakt = opts.anrede ?? { fullName: opts.contactName ?? null };
    // A/B-Fassung: fest je Lead bzw. Nummer, nach Entscheidung der Gewinner (lib/whatsapp/ab-test.ts)
    const wanted = opts.variant ?? (await (await import("@/lib/whatsapp/ab-test")).abVariantFor(opts.purpose, leadId ?? opts.to));
    let pick: (NonNullable<Awaited<ReturnType<typeof pickTemplate>>> & { purpose?: NoticePurpose; dokument?: "vollstaendig" | "entwurf" | null }) | null;
    if (opts.outreach) {
      // Erstanschreiben: neueste freigegebene Fassung über Produkt und allgemeine Fassung (rankOutreach)
      const purposes = [opts.purpose, ...opts.outreach.fallbackPurposes.filter((p) => p !== opts.purpose)];
      const [customer, approved] = await Promise.all([
        prisma.customer.findUnique({ where: { id: opts.customerId }, select: { leadAddress: true } }),
        prisma.messageTemplate.findMany({ where: { customerId: opts.customerId, purpose: { in: purposes }, status: "approved" }, orderBy: { updatedAt: "desc" } }),
      ]);
      const pdfStand: OutreachPdf = opts.document ? "vollstaendig" : opts.outreach.documentEntwurf ? "entwurf" : "keins";
      const r = rankOutreach(approved, purposes, asAnsprache(customer?.leadAddress), kontakt, { variant: wanted, pdf: pdfStand, maxVersion: opts.outreach.maxVersion });
      if (r && "wartenAufPdf" in r) throw new ErstinfoPdfFehltError();
      pick = r;
    } else {
      pick = await pickTemplate(opts.customerId, opts.purpose, kontakt, { variant: wanted, documentHeader: !!opts.document, kiErst });
    }
    if (!pick) throw new NoTemplateError(opts.purpose);
    const { tpl } = pick;
    purpose = pick.purpose ?? opts.purpose;
    version = templateVersionOfName(tpl.name);
    // Ältere Fassung mit anderer Belegung: deren Parameter. Nur so viele Werte, wie die Vorlage Platzhalter hat.
    const passend = absenderBelegung(purpose, tpl.name, pick.current);
    const base = opts.paramsFor
      ? opts.paramsFor({ version, ansprache: templateAnspracheOf(tpl), current: pick.current, purpose })
      : !passend && opts.legacyParams
        ? opts.legacyParams
        : opts.params;
    // Berater als Platzhalter (Ole, 08.12.2026): nur bei Vorlagen ab BERATER_PLATZHALTER_AB, Person je Lead wie im Freitext
    const berater = beraterPlatzhalter(purpose, version)
      ? (opts.berater ?? (await (await import("@/lib/lead-anrede")).ansprechpartner({ customerId: opts.customerId, leadId, phone: opts.to, name: opts.contactName ?? null })))
      : null;
    const rest = berater ? vorlagenRest(purpose, tpl.name, base.slice(1), beraterWerte(berater, templateAnspracheOf(tpl))) : base.slice(1);
    const params = pick.params(rest).slice(0, placeholderCount(tpl.body));
    const buttons = Array.isArray(tpl.buttons) ? (tpl.buttons as unknown[]).length : 0;
    const docSource = pick.dokument === "entwurf" ? (opts.outreach?.documentEntwurf ?? null) : (opts.document ?? null);
    const doc = tpl.headerFormat === "DOCUMENT" ? docSource : null;
    // Erstanschreiben nie ohne Erstinformation (Ole, 17.11.2026): ohne PDF im Kopf nicht senden
    if (opts.outreach && !doc) throw new ErstinfoPdfFehltError();
    mode = "template";
    pricingCategory = tpl.category.toLowerCase();
    // A/B-Fassung nur bei der aktuellen Textversion speichern (Ole, 19.11.2026): ältere Fassungen (z. B. v9, solange v10
    // nicht freigegeben ist) zählten sonst als „a“ und verzerrten den Test der aktuellen Fassungen (ab-test.ts)
    // Rückfall auf einen anderen Zweck (z. B. Kfz/Hausrat → allgemeines Erstanschreiben, solange die eigene Vorlage nicht
    // freigegeben ist) nicht als Fassung zählen: der Rückfall wählt immer „a“ und verzerrte sonst den Test (21.11.2026)
    variant = pick.current && purpose === opts.purpose ? pick.variant : null;
    documentHeader = !!doc;
    pdf = doc ? (pick.dokument === "entwurf" ? "entwurf" : "vollstaendig") : null;
    if (pdf === "entwurf") console.warn("[whatsapp] Erstanschreiben mit unvollständiger Erstinformation im Kopf", opts.customerId);
    // Ab v8 steht die KI-Kennzeichnung in der Fußzeile: mitspeichern, damit Verlauf und kiHinweisNoetig sie sehen;
    // ebenso bei der Fassung mit KI-Fußzeile für die erste Nachricht (KI_ERST, Name …_ki…)
    const fuss = doc && version >= 8 ? `\n\n${erstinfoFooterFor(version)}` : istKiFassung(tpl.name) ? `\n\n${KI_FUSSZEILE}` : "";
    // Zweck ohne Fassung mit Fußzeile bzw. sie ist bei Meta noch nicht freigegeben: sichtbar machen (ohne Personendaten)
    if (kiErst && !opts.outreach && !traegtKiHinweis(tpl)) console.warn("[whatsapp] erste Nachricht im Chat ohne KI-Kennzeichnung", opts.customerId, opts.purpose, tpl.name);
    body = `${doc ? `${ERSTINFO_HEADER_MARK}\n` : ""}${renderTemplate(tpl.body, params)}${fuss}`;
    const components = templateComponents({ params, document: doc, buttonPayloads: opts.buttonPayloadsFor ? opts.buttonPayloadsFor(version) : passend ? opts.buttonPayloads : null, buttonCount: buttons });
    messageId = (await sendTemplate(apiKey, opts.to, tpl.name, tpl.language, components)).messageId;
  }

  const now = new Date();
  const conversation = await prisma.conversation.upsert({
    where: {
      customerId_contactPhone: {
        customerId: opts.customerId,
        contactPhone: opts.to,
      },
    },
    create: {
      customerId: opts.customerId,
      whatsAppAccountId: account.id,
      contactPhone: opts.to,
      contactName: opts.contactName ?? null,
      leadId: opts.leadId ?? null,
      status: "open",
      lastMessageAt: now,
    },
    update: {
      lastMessageAt: now,
      // Mit Lead: dessen Name (Formular bzw. von Hand) statt eines früheren WhatsApp-Profilnamens (lib/lead-name.ts)
      ...(opts.leadId ? { leadId: opts.leadId, ...(opts.contactName?.trim() ? { contactName: opts.contactName.trim() } : {}) } : {}),
    },
    select: { id: true },
  });

  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      direction: "outbound",
      kind: mode === "template" ? "template" : "text",
      body,
      waMessageId: messageId,
      status: "sent",
      sentBy: "system",
      purpose,
      // A/B-Messung nur über Vorlagen (Freitext ist der Text des Aufrufers, keine Fassung)
      variant,
      // Vorlagen kosten (vorläufig); der Status-Webhook liefert Metas endgültige Angabe.
      ...(pricingCategory ? { pricingCategory, billable: true } : {}),
    },
  });

  // messageId: für den Zustellstatus am Kampagnen-Empfänger (delivered/read aus dem Webhook)
  return { mode, conversationId: conversation.id, messageId, variant, documentHeader, purpose, version, pdf };
}
