// Terminstrecke (Ole, 19.12.2026, freigegeben): neue Texte je Sie und Du, neue Vorlagenfassungen samt Rückfall auf die
// bisher freigegebene Fassung, unbestätigte Termine, 30-Minuten-Erinnerung, „Nicht erreicht“, Fragen je Produkt auf der
// Buchungsseite und deren Auswertung. Rein, ohne Datenbank.
import { describe, expect, it } from "vitest";
import {
  anrufnummerNorm,
  anrufnummerSatz,
  bestaetigungAnText,
  bestaetigungsBetreffKomplettcheck,
  bestaetigungV8Text,
  beraterKontaktkarte,
  bisTerminText,
  dabeiDankText,
  fettTeile,
  istDabeiFrage,
  kurzVorherText,
  nichtErreichtText,
  nutzenNebensatz,
  rueckrufAntwortText,
  seitenDankText,
  seitenFragenIntro,
  telefonterminLaeuft,
  terminStehtText,
  unbestaetigt,
  vorbereitungFertigText,
  vorbereitungFrageSatz,
  vortagV6Params,
  vortagV6Text,
  wochentagUhrzeit,
} from "@/lib/termin-strecke-texte";
import {
  DABEI_PAYLOADS,
  KNOPF,
  PLATZHALTER_AB,
  TEMPLATE_BUTTONS,
  rankTemplates,
  templateVersionFor,
  vorlagenRest,
} from "@/lib/whatsapp/templates";
import { categoryFor, CORE_PURPOSES, exampleValuesFor, metaTemplateProblems, templateBodyFor, templateNameFor, templateNamesOf } from "@/lib/whatsapp/template-plan";
import { knopfAktion } from "@/lib/whatsapp/knopf";
import { erinnerungFaellig, erinnerungsPlan } from "@/lib/showup";
import { ersatzPlan, ersatzSmsText } from "@/lib/termin-ersatz";
import { fragenPlan, offeneFragen, anzahlHauptfragen } from "@/lib/vorbereitung/fragen";
import { SPARTEN_DEFINITIONEN, engineSparten } from "@/lib/vorbereitung/sparten";
import { spartenDesLeads } from "@/lib/preise/rechner-angaben";
import { vorabAuswertung } from "@/lib/vorab-auswertung";
import { ergebnisFaellig } from "@/lib/termin-ergebnis-push";

const MO_10 = new Date("2026-12-21T09:00:00Z"); // Montag, 21.12., 10 Uhr Berlin
const JETZT = new Date("2026-12-19T12:00:00Z"); // Samstag

describe("A: Erfolgsseite", () => {
  it("Termin steht mit Kalender-Satz, Sie und Du", () => {
    expect(terminStehtText("sie", { startsAt: MO_10, beraterDat: "Herrn Schmidt" })).toEqual({
      titel: "Ihr Termin steht: Montag, 21.12., 10 Uhr mit Herrn Schmidt.",
      satz: "Tragen Sie ihn jetzt in Ihren Kalender ein, dann geht er nicht unter.",
    });
    expect(terminStehtText("du", { startsAt: MO_10, beraterDat: "Thomas" })).toEqual({
      titel: "Dein Termin steht: Montag, 21.12., 10 Uhr mit Thomas.",
      satz: "Trag ihn jetzt in deinen Kalender ein, dann geht er nicht unter.",
    });
  });
  it("Bestätigung nur an Kanäle, die gehen", () => {
    expect(bestaetigungAnText("sie", { nummer: "+49 171 2345678", mail: "a@b.de", nummerGeht: true, mailGeht: true })).toBe("Die Bestätigung geht an +49 171 2345678 und an a@b.de.");
    expect(bestaetigungAnText("sie", { nummer: "+49 171 2345678", mail: "a@b.de", nummerGeht: false, mailGeht: true, video: true })).toBe("Die Bestätigung mit dem Link zum Videocall geht an a@b.de.");
    expect(bestaetigungAnText("du", { nummer: null, mail: "a@b.de", nummerGeht: false, mailGeht: true, mailAusAnfrage: true })).toBe("Die Bestätigung geht an die E-Mail-Adresse aus deiner Anfrage.");
    expect(bestaetigungAnText("sie", { nummer: null, mail: null, nummerGeht: false, mailGeht: false })).toBeNull();
  });
  it("Sternchen als Fettdruck", () => {
    expect(fettTeile("Soll *Herr Schmidt* prüfen?")).toEqual([
      { text: "Soll ", fett: false },
      { text: "Herr Schmidt", fett: true },
      { text: " prüfen?", fett: false },
    ]);
  });
  it("Betreff der Bestätigungs-Mail beim Komplettcheck", () => {
    expect(bestaetigungsBetreffKomplettcheck("sie", { startsAt: MO_10, now: JETZT, beraterNom: "Herr Schmidt" })).toBe("Montag, 10 Uhr: Herr Schmidt schaut, wo Sie sparen können");
    expect(bestaetigungsBetreffKomplettcheck("du", { startsAt: MO_10, now: new Date("2026-12-20T12:00:00Z"), beraterNom: "Thomas" })).toBe("Morgen, 10 Uhr: Thomas schaut, wo du sparen kannst");
  });
});

describe("B/C: WhatsApp-Bestätigung und Nachfrage", () => {
  const names = templateNamesOf("Allianz Thomas Schmidt", undefined, "Thomas Schmidt", "Herr");
  it("neue Fassungen v8 bzw. v4, Utility, Sie und Du, nach Meta-Regeln", () => {
    expect(templateVersionFor("booking_confirmation")).toBe("v8");
    expect(templateVersionFor("booking_prep_nudge")).toBe("v4");
    expect(templateVersionFor("reminder")).toBe("v6");
    expect(templateVersionFor("reminder_soon")).toBe("v6");
    expect(templateBodyFor("booking_confirmation", names, "sie")).toBe("Guten Tag {{1}}, {{2}} hält sich {{3}}, {{4}} Minuten nur für Sie frei. Können Sie den Termin sicher wahrnehmen?");
    expect(templateBodyFor("booking_confirmation", names, "du")).toBe("Hallo {{1}}, {{2}} hält sich {{3}}, {{4}} Minuten nur für dich frei. Kannst du den Termin sicher wahrnehmen?");
    expect(templateBodyFor("booking_prep_nudge", names, "sie")).toBe("Guten Tag {{1}}, damit {{2}} im Termin schon konkrete Zahlen für Sie hat: Haben Sie eine Minute für 3 kurze Fragen?");
    expect(templateBodyFor("booking_prep_nudge", names, "du")).toBe("Hallo {{1}}, damit {{2}} im Termin schon konkrete Zahlen für dich hat: Hast du eine Minute für 3 kurze Fragen?");
    expect(templateBodyFor("termin_nicht_erreicht", names, "sie")).toBe("Guten Tag {{1}}, {{2}} hat Sie gerade angerufen. Passt es gerade nicht?");
    for (const p of ["booking_confirmation", "booking_prep_nudge", "reminder", "reminder_soon", "termin_nicht_erreicht"] as const) {
      expect(categoryFor(p)).toBe("UTILITY");
      for (const f of ["du", "sie", "sie_ohne_name"] as const) expect(metaTemplateProblems(templateBodyFor(p, names, f), exampleValuesFor(p, f)), `${p} ${f}`).toEqual([]);
    }
    expect(CORE_PURPOSES).toContain("termin_nicht_erreicht");
    expect(templateNameFor("booking_confirmation", undefined, "sie")).toBe("pg_booking_confirmation_v8_sie");
  });
  it("Knöpfe und Payloads", () => {
    expect(TEMPLATE_BUTTONS.booking_confirmation).toEqual(["Ja, ich bin da", "Lieber anderer Termin"]);
    expect(TEMPLATE_BUTTONS.booking_prep_nudge).toEqual(["Ja, los", "Lieber im Termin"]);
    expect(TEMPLATE_BUTTONS.termin_nicht_erreicht).toEqual(["Jetzt zurückrufen", "In 15 Min.", "Neuer Termin"]);
    expect(knopfAktion("button", "Ja, ich bin da", DABEI_PAYLOADS[0])).toEqual({ aktion: "dabei", ja: true });
    expect(knopfAktion("button", "Lieber anderer Termin", DABEI_PAYLOADS[1])).toEqual({ aktion: "dabei", ja: false });
    expect(knopfAktion("button", KNOPF.los, null)).toEqual({ aktion: "vorbereitung", art: "ja" });
    expect(knopfAktion("button", "In 15 Min.", "rueckruf:15")).toEqual({ aktion: "rueckruf", art: "15" });
    expect(knopfAktion("interactive", "Neuer Termin", "rueckruf:neu")).toEqual({ aktion: "rueckruf", art: "neu" });
  });
  it("bis zur Freigabe bei Meta greift die bisherige Fassung (v7), mit ihrer Belegung", () => {
    const v7 = { name: "pg_booking_confirmation_v7_sie", body: "Guten Tag {{1}}, Ihr Termin bei {{2}} ist bestätigt: {{3}} ({{4}}). {{5}} Wenn Sie …, kann {{6}} …", auto: true };
    const r = rankTemplates([v7], "booking_confirmation", "sie", { fullName: "Anna Becker", salutation: "Frau", lastName: "Becker" });
    expect(r?.tpl.name).toBe(v7.name);
    expect(r?.current).toBe(false);
    // Berater an den Stellen der v7 (Dativ vorn, Nominativ hinten), nicht nach dem Text der v8
    expect(vorlagenRest("booking_confirmation", v7.name, ["Mo., 21.12., 10:00 Uhr", "Videocall", "https://meet"], { nom: "Herr Schmidt", dat: "Herrn Schmidt", voll: "Thomas Schmidt" })).toEqual([
      "Herrn Schmidt",
      "Mo., 21.12., 10:00 Uhr",
      "Videocall",
      "https://meet",
      "Herr Schmidt",
    ]);
    expect(vorlagenRest("booking_confirmation", "pg_booking_confirmation_v8_sie", ["Montag, 21.12., 10 Uhr", "30"], { nom: "Herr Schmidt", dat: "Herrn Schmidt", voll: "Thomas Schmidt" })).toEqual([
      "Herr Schmidt",
      "Montag, 21.12., 10 Uhr",
      "30",
    ]);
    expect(vorlagenRest("booking_prep_nudge", "pg_booking_prep_nudge_v3_sie", ["Montag, 21.12., 10:00 Uhr"], { nom: "Herr Schmidt", dat: "Herrn Schmidt", voll: "Thomas Schmidt" })).toEqual([
      "Montag, 21.12., 10:00 Uhr",
      "Herr Schmidt",
    ]);
    expect(PLATZHALTER_AB.booking_confirmation?.version).toBe(8);
    expect(PLATZHALTER_AB.reminder?.version).toBe(6);
  });
  it("Texte Sie und Du", () => {
    expect(`Guten Tag Frau Becker, ${bestaetigungV8Text("sie", { beraterNom: "Herr Schmidt", startsAt: MO_10, dauerMin: 30 })}`).toBe(
      "Guten Tag Frau Becker, Herr Schmidt hält sich Montag, 21.12., 10 Uhr, 30 Minuten nur für Sie frei. Können Sie den Termin sicher wahrnehmen?",
    );
    expect(bestaetigungV8Text("du", { beraterNom: "Thomas", startsAt: MO_10, dauerMin: 45 })).toBe("Thomas hält sich Montag, 21.12., 10 Uhr, 45 Minuten nur für dich frei. Kannst du den Termin sicher wahrnehmen?");
    expect(istDabeiFrage(`Guten Tag, ${bestaetigungV8Text("sie", { beraterNom: "X", startsAt: MO_10, dauerMin: 30 })}`)).toBe(true);
    expect(dabeiDankText("sie", { beraterNom: "Herr Schmidt", startsAt: MO_10, now: JETZT, fragenOffen: true })).toBe(
      "Super, danke! Damit Herr Schmidt im Termin schon konkrete Zahlen für Sie hat: Haben Sie eine Minute für 3 kurze Fragen?",
    );
    expect(dabeiDankText("du", { beraterNom: "Thomas", startsAt: MO_10, now: JETZT, fragenOffen: false })).toBe("Super, danke! Dann bis Montag, 10 Uhr.");
    expect(vorbereitungFrageSatz("du", "Thomas")).toBe("damit Thomas im Termin schon konkrete Zahlen für dich hat: Hast du eine Minute für 3 kurze Fragen?");
    expect(vorbereitungFertigText("sie", { beraterNom: "Herr Schmidt", startsAt: MO_10, now: JETZT })).toBe("Dann rechnet Herr Schmidt bis Montag schon für Sie. Bis Montag, 10 Uhr!");
    expect(vorbereitungFertigText("du", { beraterNom: "Thomas", startsAt: MO_10, now: JETZT })).toBe("Dann rechnet Thomas bis Montag schon für dich. Bis Montag, 10 Uhr!");
    expect(wochentagUhrzeit(new Date("2026-12-21T09:30:00Z"))).toBe("Montag, 21.12., 10:30 Uhr");
  });
});

describe("D: Vortag", () => {
  it("Sparsatz beim Komplettcheck, sonst der bisherige Nutzensatz, Sie und Du", () => {
    const p = vortagV6Params("sie", { startsAt: MO_10, beraterNom: "Herr Schmidt", komplettcheck: true, nutzen: "egal" });
    expect(vortagV6Text("sie", "Guten Tag Frau Becker,", p)).toBe(
      "Guten Tag Frau Becker, morgen um 10 Uhr schaut Herr Schmidt mit Ihnen, wo Sie bei Ihren Versicherungen sparen können. Legen Sie sich gern Ihre Unterlagen bereit. Passt es weiterhin?",
    );
    const d = vortagV6Params("du", { startsAt: MO_10, beraterNom: "Thomas", komplettcheck: false, nutzen: "In einem kurzen Videotermin zeigt dir Thomas, was eine Zahnzusatzversicherung für dich kostet und worauf du achten solltest." });
    expect(vortagV6Text("du", "Hallo Anna,", d)).toBe(
      "Hallo Anna, morgen um 10 Uhr schaut Thomas mit dir, was eine Zahnzusatzversicherung für dich kostet und worauf du achten solltest. Leg dir gern deine Unterlagen bereit. Passt es weiterhin?",
    );
    expect(nutzenNebensatz("sie", "Kein passender Satz")).toBe("worauf Sie bei Ihrem Schutz achten sollten.");
  });
  it("unbestätigt ab 9 Uhr am Termintag ohne „Ja, passt“", () => {
    const t = { startsAt: new Date("2026-12-21T13:00:00Z"), reminderSentAt: new Date("2026-12-20T13:00:00Z"), confirmedAt: null };
    expect(unbestaetigt(t, new Date("2026-12-21T07:30:00Z"))).toBe(false); // 8:30 Uhr
    expect(unbestaetigt(t, new Date("2026-12-21T08:00:00Z"))).toBe(true); // 9 Uhr
    expect(unbestaetigt({ ...t, confirmedAt: new Date() }, new Date("2026-12-21T08:30:00Z"))).toBe(false);
    expect(unbestaetigt({ ...t, reminderSentAt: null }, new Date("2026-12-21T08:30:00Z"))).toBe(false);
    expect(unbestaetigt(t, new Date("2026-12-21T13:30:00Z"))).toBe(false); // nach Beginn
  });
});

describe("E: Telefontermine und kurzer Vorlauf", () => {
  it("Anrufnummer, Satz und Kontaktkarte", () => {
    expect(anrufnummerNorm("0171 / 234 56 78")).toEqual({ anzeige: "+49 171 2345678", ziffern: "491712345678" });
    expect(anrufnummerNorm("12")).toBeNull();
    expect(anrufnummerSatz("sie", "Herr Schmidt", "01712345678")).toBe("Herr Schmidt ruft Sie von +49 171 2345678 an. Speichern Sie die Nummer gern, dann erkennen Sie den Anruf.");
    expect(anrufnummerSatz("du", "Thomas", "+491712345678")).toBe("Thomas ruft dich von +49 171 2345678 an. Speicher dir die Nummer gern, dann erkennst du den Anruf.");
    expect(anrufnummerSatz("sie", "Herr Schmidt", "")).toBeNull();
    expect(beraterKontaktkarte({ name: "Thomas Schmidt", firma: "Agentur Schmidt", nummer: "0171 2345678" })).toMatchObject({ first: "Thomas", last: "Schmidt", wa: "491712345678" });
  });
  it("30 Minuten vorher bei weniger als 2 Std. Vorlauf", () => {
    const start = new Date("2026-12-21T12:00:00Z");
    const plan = erinnerungsPlan({ startsAt: start, createdAt: new Date("2026-12-21T10:45:00Z"), mode: "phone" });
    expect(plan.stunde?.toISOString()).toBe("2026-12-21T11:30:00.000Z");
    expect(erinnerungFaellig("stunde", { startsAt: start, createdAt: new Date("2026-12-21T10:45:00Z"), mode: "phone" }, new Date("2026-12-21T11:10:00Z"))).toBe("warten");
    expect(erinnerungsPlan({ startsAt: start, createdAt: new Date("2026-12-21T11:20:00Z"), mode: "phone" }).stunde).toBeNull();
    expect(erinnerungsPlan({ startsAt: start, createdAt: new Date("2026-12-20T10:00:00Z"), mode: "phone" }).stunde?.toISOString()).toBe("2026-12-21T11:00:00.000Z");
    expect(bisTerminText(start, new Date("2026-12-21T11:30:00Z"))).toBe("30 Minuten");
    expect(bisTerminText(start, new Date("2026-12-21T11:00:00Z"))).toBe("einer Stunde");
    expect(kurzVorherText("sie", "Guten Tag Frau Becker,", { bis: "30 Minuten", terminMit: "Telefontermin mit Herrn Schmidt", zugang: "Herr Schmidt ruft Sie an." })).toBe(
      "Guten Tag Frau Becker, in 30 Minuten ist Ihr Telefontermin mit Herrn Schmidt. Herr Schmidt ruft Sie an. Passt bei Ihnen alles? Falls etwas dazwischengekommen ist, finden wir gern eine neue Zeit.",
    );
    expect(kurzVorherText("du", "Hallo Anna,", { bis: "einer Stunde", terminMit: "Videotermin mit Thomas", zugang: "https://meet" })).toContain("Passt bei dir alles?");
    // Ersatz-SMS: „In 30 Minuten“
    expect(ersatzSmsText({ art: "stunde", an: "sie", person: { nom: "Herr Schmidt", dat: "Herrn Schmidt" }, startsAt: start, now: new Date("2026-12-21T11:30:00Z"), mode: "phone" })).toMatch(/^In 30 Minuten, um 13:00 Uhr/);
  });
});

describe("F: Telefontermin nicht erreicht", () => {
  it("Text, laufender Termin, Antworten, Ersatz per SMS", () => {
    expect(nichtErreichtText("sie", "Herr Schmidt")).toBe("Herr Schmidt hat Sie gerade angerufen. Passt es gerade nicht?");
    expect(nichtErreichtText("du", "Thomas")).toBe("Thomas hat dich gerade angerufen. Passt es gerade nicht?");
    const t = { mode: "phone", status: "booked", startsAt: new Date("2026-12-21T09:00:00Z"), endsAt: new Date("2026-12-21T09:30:00Z") };
    expect(telefonterminLaeuft(t, new Date("2026-12-21T09:05:00Z"))).toBe(true);
    expect(telefonterminLaeuft(t, new Date("2026-12-21T10:30:00Z"))).toBe(false);
    expect(telefonterminLaeuft({ ...t, mode: "video" }, new Date("2026-12-21T09:05:00Z"))).toBe(false);
    expect(rueckrufAntwortText("sie", { art: "jetzt", beraterNom: "Herr Schmidt", nummer: "01712345678" })).toBe("Gern! Sie erreichen Herr Schmidt unter +49 171 2345678.");
    expect(rueckrufAntwortText("du", { art: "15", beraterNom: "Thomas", um: new Date("2026-12-21T09:20:00Z") })).toBe("Alles klar, Thomas ruft dich um 10:20 Uhr noch einmal an.");
    expect(ersatzPlan("nicht_erreicht", { startsAt: t.startsAt, now: new Date("2026-12-21T09:05:00Z") })).toEqual({ mail: "keine", sms: true });
    expect(ersatzSmsText({ art: "nicht_erreicht", an: "sie", person: { nom: "Herr Schmidt", dat: "Herrn Schmidt" }, startsAt: t.startsAt, now: t.startsAt, mode: "phone", anrufnummer: "+49 171 2345678" })).toBe(
      "Herr Schmidt hat Sie gerade angerufen. Passt es gerade nicht? Rufen Sie gern zurück: +49 171 2345678.",
    );
  });
  it("Ergebnis-Push 30 Minuten nach Terminende", () => {
    const t = { startsAt: new Date("2026-12-21T09:00:00Z"), endsAt: new Date("2026-12-21T09:30:00Z") };
    expect(ergebnisFaellig(t, new Date("2026-12-21T09:59:00Z"))).toBe(false);
    expect(ergebnisFaellig(t, new Date("2026-12-21T10:00:00Z"))).toBe(true);
  });
});

describe("Auftrag 2: Fragen auf der Buchungsseite je Produkt", () => {
  const plan = (source: string, formular: { label: string; value: string }[] = []) => {
    const sparten = engineSparten(spartenDesLeads(source, { formular, angaben: null }));
    const q = { formular, angaben: {}, erledigt: [] };
    const offen = offeneFragen(fragenPlan(sparten, SPARTEN_DEFINITIONEN.filter((d) => !d.vorlaeufig), q), q);
    return { sparten, ids: offen.map((f) => f.id), haupt: anzahlHauptfragen(offen), fragen: offen };
  };
  it("Hausrat, Haftpflicht, Kfz: Fragen aus dem gemeinsamen Katalog", () => {
    const hausrat = plan("Hausrat");
    expect(hausrat.sparten).toEqual(["hausrat"]);
    expect(hausrat.ids.length).toBeGreaterThan(0);
    expect(plan("Kfz-Versicherung").ids).toEqual(["kfz.vorvertrag"]);
    expect(plan("Haftpflicht").ids.length).toBeGreaterThan(0);
  });
  it("Fragenfolge je Produkt (gemeinsamer Katalog, wie im Chat)", () => {
    expect(plan("Hausrat").ids).toEqual(["gemeinsam.geburt", "gemeinsam.plz", "gemeinsam.schaeden", "hausrat.lage", "hausrat.flaeche", "hausrat.vorvertrag", "gemeinsam.adresse"]);
    expect(plan("Haftpflicht").ids).toEqual(["gemeinsam.geburt", "gemeinsam.plz", "gemeinsam.versicherte", "gemeinsam.schaeden", "haftpflicht.vorvertrag"]);
    expect(plan("Unfallversicherung").ids).toEqual(["unfall.fuer", "gemeinsam.geburt", "gemeinsam.plz", "gemeinsam.beruf", "unfall.vorvertrag"]);
  });
  it("Formular schon beantwortet: nicht erneut fragen", () => {
    const ids = plan("Hausrat", [
      { label: "Wohnfläche", value: "75 qm" },
      { label: "Geburtsdatum", value: "15.03.1985" },
    ]).ids;
    expect(ids).not.toContain("hausrat.flaeche");
    expect(ids).not.toContain("gemeinsam.geburt");
    expect(ids).toContain("gemeinsam.plz");
  });
  it("Gesundheitsprodukte (Zahn, PKV, BU) und Tierkranken: keine Fragen auf der Seite", () => {
    expect(plan("Zahnzusatzversicherung").ids).toEqual([]);
    expect(plan("Private Krankenversicherung").ids).toEqual([]);
    expect(plan("Berufsunfähigkeitsversicherung").ids).toEqual([]);
    // Unfall: ohne Gesundheitsfragen (keine Invaliditätsfragen)
    for (const f of plan("Unfallversicherung").fragen) expect(f.frage.sie).not.toMatch(/gesund|krank|vorerkrank|behandl/i);
  });
  it("Texte der Seite Sie und Du", () => {
    expect(seitenFragenIntro("sie", "Herr Schmidt", 3)).toBe("Damit Herr Schmidt im Termin schon konkrete Zahlen für Sie hat: 3 kurze Fragen, etwa 1 Minute.");
    expect(seitenFragenIntro("du", "Thomas", 1)).toBe("Damit Thomas im Termin schon konkrete Zahlen für dich hat: 1 kurze Frage, etwa 1 Minute.");
    expect(seitenDankText("sie", { beraterNom: "Herr Schmidt", startsAt: MO_10, now: JETZT })).toBe("Danke, Herr Schmidt rechnet bis Montag schon für Sie.");
    expect(seitenDankText("du", { beraterNom: "Thomas", startsAt: MO_10, now: JETZT })).toBe("Danke, Thomas rechnet bis Montag schon für dich.");
  });
  it("Auswertung: Seite gegen WhatsApp", () => {
    const now = new Date("2026-12-30T12:00:00Z");
    const [seite, wa] = vorabAuswertung(
      [
        { kind: "seite_fragen", appointmentId: "a" },
        { kind: "seite_fragen_fertig", appointmentId: "a" },
        { kind: "seite_fragen", appointmentId: "b" },
        { kind: "angabe_antwort", appointmentId: "b", art: "seite" },
        { kind: "seite_fragen", appointmentId: "c" },
        { kind: "angaben_rest", appointmentId: "c" },
        { kind: "vorbereitung_frage", appointmentId: "d" },
        { kind: "vorbereitung_antwort", appointmentId: "d", art: "ja" },
        { kind: "angabe_antwort", appointmentId: "d", art: "wert" },
        { kind: "vorbereitung_frage", appointmentId: "e" },
      ],
      [
        { id: "a", status: "completed", attendance: null, startsAt: new Date("2026-12-21T09:00:00Z") },
        { id: "d", status: "no_show", attendance: null, startsAt: new Date("2026-12-21T09:00:00Z") },
      ],
      now,
    );
    expect(seite).toMatchObject({ buchungen: 3, vollstaendig: 1, imTermin: 1, abbruchNach: { 1: 1 }, erschienen: 1 });
    expect(wa).toMatchObject({ buchungen: 2, vollstaendig: 1, nichtErschienen: 1 });
  });
});
