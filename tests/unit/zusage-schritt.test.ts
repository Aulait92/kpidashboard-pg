// Zusage nach dem Komplettcheck, Erinnerungen mit Angebot und Nachricht am Termintag (Ole, 20.12.2026, lib/termin-zusage.ts).
// Reine Texte und Regeln: Sie und Du, keine Gedankenstriche, Zeitfenster der Morgen-Nachricht, Vorlagen, Splittests.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  abschlussNachZusage,
  amWannText,
  berlinUm,
  initialen,
  kurzVorherAngebotText,
  kurzVorherAngebotZugang,
  morgenFaellig,
  morgenFenster,
  morgenGruss,
  morgenText,
  vortagAngebotParams,
  vortagAngebotSatz,
  vortagAngebotText,
  zusageOrtHinweis,
  zusageOrtKurz,
  zusageOrtTexte,
  zusageTexte,
} from "@/lib/termin-zusage";
import { ersatzArtVonZweck, ersatzSmsText, ERSATZ_ZWECKE } from "@/lib/termin-ersatz";
import { content } from "@/lib/calendar/lead-email";
import { EXPERIMENTE, reifeBedingung } from "@/lib/experimente";
import { SPLITTEST_HYPOTHESE } from "@/lib/ab-hypothesen";
import { BERATER_PLATZHALTER_AB, TEMPLATE_BUTTONS, templateTextFor, templateVersionFor } from "@/lib/whatsapp/templates";
import { categoryFor, CORE_PURPOSES, metaTemplateProblems } from "@/lib/whatsapp/template-plan";
import { zusageAuswertung } from "@/lib/vorab-auswertung";

// Montag, 21.12.2026, 11 Uhr Berlin (Winterzeit, UTC+1); jetzt: Samstag, 19.12., 15 Uhr
const MONTAG_11 = new Date("2026-12-21T10:00:00Z");
const JETZT = new Date("2026-12-19T14:00:00Z");
const ohneStrich = (t: string) => expect(t).not.toMatch(/[–—]/);

describe("Schritt „Zusage“", () => {
  it("mit Angebot: Wochentag, Uhrzeit, Dauer, Berater (Sie und Du)", () => {
    const du = zusageTexte("du", { startsAt: MONTAG_11, now: JETZT, beraterNom: "Peter", dauerMin: 30, angebot: true });
    expect(du.titel).toBe("Am Montag um 11 Uhr bekommst du dein Angebot.");
    expect(du.text).toBe("Peter rechnet es vorher mit deinen Angaben aus und geht es im Termin Punkt für Punkt mit dir durch.");
    expect(du.wichtig).toBe("Bitte sei pünktlich dabei: Peter hat die 30 Minuten fest nur für dich reserviert. Dein Angebot bekommst du in diesem Termin.");
    expect(du.freut).toBe("Peter freut sich auf dich");
    const sie = zusageTexte("sie", { startsAt: MONTAG_11, now: JETZT, beraterNom: "Herr Schmidt", dauerMin: 45, angebot: true });
    expect(sie.titel).toBe("Am Montag um 11 Uhr bekommen Sie Ihr Angebot.");
    expect(sie.text).toBe("Herr Schmidt rechnet es vorher mit Ihren Angaben aus und geht es im Termin Punkt für Punkt mit Ihnen durch.");
    expect(sie.wichtig).toBe("Bitte seien Sie pünktlich dabei: Herr Schmidt hat die 45 Minuten fest nur für Sie reserviert. Ihr Angebot bekommen Sie in diesem Termin.");
    expect(sie.freut).toBe("Herr Schmidt freut sich auf Sie");
    for (const t of [...Object.values(du), ...Object.values(sie)]) ohneStrich(t);
  });

  it("ohne Fragen zum Produkt neutral „dein Termin“, kein Angebot", () => {
    const du = zusageTexte("du", { startsAt: MONTAG_11, now: JETZT, beraterNom: "Peter", dauerMin: 30, angebot: false });
    expect(du.titel).toBe("Am Montag um 11 Uhr ist dein Termin.");
    expect(du.text).toBe("Peter nimmt sich die Zeit ganz für dich.");
    expect(du.wichtig).toBe("Bitte sei pünktlich dabei: Peter hat die 30 Minuten fest nur für dich reserviert.");
    expect(du.wichtig).not.toMatch(/Angebot/);
    const sie = zusageTexte("sie", { startsAt: MONTAG_11, now: JETZT, beraterNom: "Frau Lang", dauerMin: 30, angebot: false });
    expect(sie.titel).toBe("Am Montag um 11 Uhr ist Ihr Termin.");
    expect(`${sie.titel} ${sie.text}`).not.toMatch(/Angebot/);
  });

  it("heute, morgen, Wochentag bzw. mit Datum", () => {
    expect(amWannText(MONTAG_11, new Date("2026-12-21T07:00:00Z"))).toBe("Heute um 11 Uhr");
    expect(amWannText(MONTAG_11, new Date("2026-12-20T12:00:00Z"))).toBe("Morgen um 11 Uhr");
    expect(amWannText(new Date("2027-01-04T10:30:00Z"), JETZT)).toBe("Am Montag, 4.1., um 11:30 Uhr");
    expect(abschlussNachZusage(MONTAG_11, JETZT)).toBe("Danke! Bis Montag um 11 Uhr.");
    expect(abschlussNachZusage(MONTAG_11, new Date("2026-12-20T12:00:00Z"))).toBe("Danke! Bis morgen um 11 Uhr.");
  });

  it("Ort: Frage und Bestätigung (Sie und Du), Kopfhörer nur unterwegs beim Videotermin, Anzeige für den Berater", () => {
    expect(zusageOrtTexte("du")).toEqual({ bestaetigt: "Super, du bist dabei.", frage: "Wo bist du zum Termin?" });
    expect(zusageOrtTexte("sie")).toEqual({ bestaetigt: "Super, Sie sind dabei.", frage: "Wo sind Sie zum Termin?" });
    expect(zusageOrtHinweis("unterwegs", "video")).toBe("Tipp: Am besten mit Kopfhörern.");
    expect(zusageOrtHinweis("unterwegs", "phone")).toBeNull();
    expect(zusageOrtHinweis("zuhause", "video")).toBeNull();
    expect(zusageOrtKurz("buero")).toBe("im Büro");
    expect(zusageOrtKurz("anderswo")).toBeNull();
    expect(initialen("Herr Thomas Schmidt")).toBe("TS");
    expect(initialen("Peter")).toBe("P");
  });

  it("Seite: Zusage nach dem Komplettcheck, vor der Police; übersprungen, wenn schon zugesagt; eine Hauptaktion", () => {
    const schritte = readFileSync("src/app/book/[slug]/vorab-fragen.tsx", "utf8");
    const page = readFileSync("src/app/book/[slug]/page.tsx", "utf8");
    // nach dem Komplettcheck die Zusage, nach der Zusage (Ort) die Police
    expect(schritte).toContain('setPhase(p.zusage ? "zusage" : p.police ? "police" : "ende")');
    expect(schritte).toContain('const start0: Phase = p.worum?.produkte.length ? "worum" : p.fragen.length ? "fragen" : p.komplettcheck ? "kc" : p.zusage ? "zusage"');
    // schon zugesagt: kein Schritt
    expect(page).toContain("kommend && appt.manageToken && !appt.zugesagtAt");
    // Zusage-Karte: genau ein Hauptknopf (HAUPT), Kalender ruhig (secondary), Verschieben als Link
    const karte = schritte.slice(schritte.indexOf('if (phase === "zusage" && p.zusage)'), schritte.indexOf("// ── 2. Komplettcheck"));
    expect(karte.match(/\$\{HAUPT\}/g)).toHaveLength(1);
    expect(karte).toContain("ZUSAGE_KNOPF");
    expect(karte).toContain("ZUSAGE_VERSCHIEBEN");
    expect(page).toMatch(/kalender: eingetragen \? null : <KalenderKnopf[^>]*art="secondary"/);
    // Abschluss ohne zweiten Kalenderknopf, wenn er bei der Zusage schon da war
    expect(page).toContain("abschlussOhneKalender={zusage?.kalender ? abschlussMit(false) : undefined}");
  });
});

describe("Erinnerungen mit Angebot", () => {
  it("Vortag: Satz je Zusage und Vorbereitung, ehrlich (Sie und Du)", () => {
    const p = { beraterNom: "Peter" };
    expect(vortagAngebotSatz("du", { ...p, zugesagt: false, vorbereitet: true })).toBe("Es ist mit deinen Angaben schon vorbereitet.");
    expect(vortagAngebotSatz("du", { ...p, zugesagt: false, vorbereitet: false })).toBe("Es wird mit deinen Angaben vorbereitet.");
    expect(vortagAngebotSatz("du", { ...p, zugesagt: true, vorbereitet: true })).toBe("Du hast zugesagt, Peter hat alles vorbereitet.");
    expect(vortagAngebotSatz("sie", { beraterNom: "Herr Schmidt", zugesagt: true, vorbereitet: false })).toBe("Sie haben zugesagt, Herr Schmidt bereitet alles mit Ihren Angaben vor.");
    expect(vortagAngebotSatz("sie", { beraterNom: "Herr Schmidt", zugesagt: false, vorbereitet: true })).toBe("Es ist mit Ihren Angaben schon vorbereitet.");
  });

  it("Vortag als Freitext gleich der Vorlage (Sie und Du)", () => {
    const [uhr, satz] = vortagAngebotParams("du", { startsAt: MONTAG_11, beraterNom: "Peter", zugesagt: false, vorbereitet: true });
    expect(uhr).toBe("11 Uhr");
    expect(vortagAngebotText("du", "Hallo Max,", { uhr, beraterDat: "Peter", satz })).toBe(
      "Hallo Max, morgen um 11 Uhr bekommst du dein Angebot von Peter. Es ist mit deinen Angaben schon vorbereitet. Passt der Termin weiterhin?",
    );
    expect(templateTextFor("reminder_angebot", "du")).toBe("Hallo {{1}}, morgen um {{2}} bekommst du dein Angebot von {{3}}. {{4}} Passt der Termin weiterhin?");
    const [, satzSie] = vortagAngebotParams("sie", { startsAt: MONTAG_11, beraterNom: "Herr Schmidt", zugesagt: true, vorbereitet: true, zusatz: ["Herr Schmidt ruft Sie von +49 171 2345678 an."] });
    expect(vortagAngebotText("sie", "Guten Tag Frau Müller,", { uhr: "11 Uhr", beraterDat: "Herrn Schmidt", satz: satzSie })).toBe(
      "Guten Tag Frau Müller, morgen um 11 Uhr bekommen Sie Ihr Angebot von Herrn Schmidt. Sie haben zugesagt, Herr Schmidt hat alles vorbereitet. Herr Schmidt ruft Sie von +49 171 2345678 an. Passt der Termin weiterhin?",
    );
    expect(templateTextFor("reminder_angebot", "sie")).toBe("Guten Tag {{1}}, morgen um {{2}} bekommen Sie Ihr Angebot von {{3}}. {{4}} Passt der Termin weiterhin?");
    expect(templateTextFor("reminder_angebot", "sie_ohne_name")).toBe("Guten Tag, morgen um {{1}} bekommen Sie Ihr Angebot von {{2}}. {{3}} Passt der Termin weiterhin?");
  });

  it("1 Stunde vorher: „In einer Stunde zeigt dir Peter dein Angebot.“, mit Zusage Bezug darauf", () => {
    const zugang = kurzVorherAngebotZugang("du", { zugesagt: true, zugang: "Hier der Link: https://meet.example.com/x" });
    expect(zugang).toBe("Schön, dass du dabei bist. Hier der Link: https://meet.example.com/x");
    expect(kurzVorherAngebotText("du", "Hallo Max,", { bis: "einer Stunde", beraterNom: "Peter", zugang })).toBe(
      "Hallo Max, in einer Stunde zeigt dir Peter dein Angebot. Schön, dass du dabei bist. Hier der Link: https://meet.example.com/x Passt bei dir alles? Falls etwas dazwischengekommen ist, finden wir gern eine neue Zeit.",
    );
    expect(kurzVorherAngebotZugang("sie", { zugesagt: false, zugang: "Z." })).toBe("Z.");
    expect(templateTextFor("reminder_soon_angebot", "sie")).toBe(
      "Guten Tag {{1}}, in {{2}} zeigt Ihnen {{3}} Ihr Angebot. {{4}} Passt bei Ihnen alles? Falls etwas dazwischengekommen ist, finden wir gern eine neue Zeit.",
    );
  });

  it("neue Vorlagen: Utility, v1, Berater als Platzhalter, Knöpfe wie bisher, Meta-Regeln, werden eingereicht", () => {
    for (const p of ["reminder_angebot", "reminder_soon_angebot", "termin_morgen"] as const) {
      expect(categoryFor(p)).toBe("UTILITY");
      expect(templateVersionFor(p)).toBe("v1");
      expect(BERATER_PLATZHALTER_AB[p]).toBe(1);
      expect(CORE_PURPOSES).toContain(p);
      for (const f of ["du", "sie", "sie_ohne_name"] as const) {
        const t = templateTextFor(p, f);
        const n = new Set([...t.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1])).size;
        expect(metaTemplateProblems(t, Array.from({ length: n }, () => "x")), `${p} ${f}`).toEqual([]);
        ohneStrich(t);
        expect(t).not.toMatch(/Garantie/);
      }
    }
    expect(TEMPLATE_BUTTONS.reminder_angebot).toEqual(TEMPLATE_BUTTONS.reminder);
    expect(TEMPLATE_BUTTONS.reminder_soon_angebot).toEqual(TEMPLATE_BUTTONS.reminder_soon);
    expect(TEMPLATE_BUTTONS.termin_morgen).toBeUndefined();
  });

  it("Ersatzkette: SMS nennt das Angebot nur mit vollständigen Angaben; Zustellfehler lösen den Ersatz aus", () => {
    const basis = { an: "sie" as const, person: { nom: "Herr Schmidt", dat: "Herrn Schmidt" }, startsAt: MONTAG_11, mode: "video", meetUrl: "https://meet.example.com/x" };
    const vortag = ersatzSmsText({ ...basis, art: "vortag", now: JETZT, angebot: true });
    expect(vortag).toContain("Dort bekommen Sie Ihr Angebot.");
    expect(ersatzSmsText({ ...basis, art: "vortag", now: JETZT })).not.toContain("Angebot");
    const stunde = ersatzSmsText({ ...basis, an: "du", person: { nom: "Peter", dat: "Peter" }, art: "stunde", now: new Date("2026-12-21T09:00:00Z"), angebot: true });
    expect(stunde).toContain("Peter zeigt dir dort dein Angebot.");
    ohneStrich(vortag);
    ohneStrich(stunde);
    expect(ERSATZ_ZWECKE.has("reminder_angebot")).toBe(true);
    expect(ersatzArtVonZweck("reminder_angebot", { gesendetAt: JETZT, startsAt: MONTAG_11 })).toBe("vortag");
    expect(ersatzArtVonZweck("reminder_soon_angebot", { gesendetAt: JETZT, startsAt: MONTAG_11 })).toBe("stunde");
    expect(ersatzArtVonZweck("termin_morgen", { gesendetAt: JETZT, startsAt: MONTAG_11 })).toBeNull();
  });

  it("E-Mail: Vortag und 1 Stunde mit Angebot, sonst wie bisher (Sie und Du)", () => {
    const ev = { start: MONTAG_11, mode: "video", videoUrl: "https://meet.example.com/x", ort: null, advisorName: "Thomas Schmidt", manageUrl: "https://x.de/book/manage/t", token: "t" } as unknown as Parameters<typeof content>[1];
    const mitSie = content("reminder", ev, { fullName: "Anna Müller", salutation: "Frau" } as never, "sie", { person: { nom: "Herr Schmidt", dat: "Herrn Schmidt" }, now: new Date("2026-12-20T10:00:00Z"), angebot: { zugesagt: false, vorbereitet: true } });
    expect(mitSie.subject).toBe("Morgen um 11 Uhr: Ihr Angebot von Herrn Schmidt");
    expect(mitSie.lines[1]).toBe("morgen um 11 Uhr bekommen Sie Ihr Angebot von Herrn Schmidt (Videoberatung). Es ist mit Ihren Angaben schon vorbereitet.");
    const mitDu = content("stunde", ev, "Max", "du", { person: { nom: "Peter", dat: "Peter" }, now: new Date("2026-12-21T09:00:00Z"), angebot: { zugesagt: true, vorbereitet: false } });
    expect(mitDu.subject).toBe("In einer Stunde: Peter zeigt dir dein Angebot");
    expect(mitDu.lines[1]).toBe("in einer Stunde, um 11 Uhr, zeigt dir Peter dein Angebot (Videoberatung). Schön, dass du dabei bist.");
    const ohne = content("reminder", ev, "Max", "du", { person: { nom: "Peter", dat: "Peter" }, now: new Date("2026-12-20T10:00:00Z") });
    expect(ohne.subject).not.toMatch(/Angebot/);
    for (const t of [mitSie.subject, ...mitSie.lines, mitDu.subject, ...mitDu.lines]) ohneStrich(t);
  });

  it("Splittest erinnerung_angebot: a = Angebot (Standard), b = bisherige Texte, Erscheinen, Reife nach der Zuteilung, Hypothese", () => {
    const d = EXPERIMENTE.erinnerung_angebot;
    expect(d.ziel).toBe("erschienen");
    expect(d.nurReif).toBe("termin_nach_zuteilung");
    expect(d.a).toMatch(/Angebot/);
    expect(SPLITTEST_HYPOTHESE.erinnerung_angebot).toMatch(/Angebot/);
    expect(EXPERIMENTE.termin_morgen.ziel).toBe("erschienen");
    expect(SPLITTEST_HYPOTHESE.termin_morgen).toBeTruthy();
    const r = reifeBedingung("termin_nach_zuteilung", JETZT);
    expect(r.sql).toContain('a."startsAt" >= z."createdAt"');
    // im Lernbuch vor dem Start eingetragen
    const buch = readFileSync("docs/firma/ab-tests.md", "utf8");
    expect(buch).toContain("`erinnerung_angebot`");
    expect(buch).toContain("`termin_morgen`");
  });
});

describe("Nachricht am Termintag morgens", () => {
  const t = (startsAt: Date, extra: Record<string, unknown> = {}) => ({ status: "booked", startsAt, createdAt: new Date("2026-12-18T10:00:00Z"), rescheduleRequestedAt: null, morgenNachrichtAt: null, ...extra });

  it("Fenster: 8:30 Uhr, bei Terminen vor 10 Uhr 7:30 Uhr, bis 75 Minuten vor Beginn; sehr früh keins", () => {
    expect(berlinUm(MONTAG_11, 8, 30).toISOString()).toBe("2026-12-21T07:30:00.000Z");
    // Sommerzeit (UTC+2)
    expect(berlinUm(new Date("2026-07-06T09:00:00Z"), 8, 30).toISOString()).toBe("2026-07-06T06:30:00.000Z");
    expect(morgenFenster(MONTAG_11)).toEqual({ ab: new Date("2026-12-21T07:30:00Z"), bis: new Date("2026-12-21T08:45:00Z") });
    // 9:30 Uhr: ab 7:30, bis 8:15
    expect(morgenFenster(new Date("2026-12-21T08:30:00Z"))).toEqual({ ab: new Date("2026-12-21T06:30:00Z"), bis: new Date("2026-12-21T07:15:00Z") });
    // 8:30 Uhr: kein Fenster (die Erinnerung 1 Stunde vorher reicht)
    expect(morgenFenster(new Date("2026-12-21T07:30:00Z"))).toBeNull();
  });

  it("fällig nur am Termintag im Fenster, nicht doppelt, nicht nach Absage, Verschieben oder Termin-Nachricht der letzten 2 Stunden", () => {
    const um = (iso: string) => new Date(iso);
    expect(morgenFaellig(t(MONTAG_11), um("2026-12-21T07:00:00Z"), null)).toBe("warten");
    expect(morgenFaellig(t(MONTAG_11), um("2026-12-21T07:31:00Z"), null)).toBe("senden");
    expect(morgenFaellig(t(MONTAG_11), um("2026-12-21T08:50:00Z"), null)).toBe("entfaellt");
    // am Vorabend nie
    expect(morgenFaellig(t(MONTAG_11), um("2026-12-20T19:00:00Z"), null)).toBe("entfaellt");
    expect(morgenFaellig(t(MONTAG_11, { status: "cancelled" }), um("2026-12-21T07:31:00Z"), null)).toBe("entfaellt");
    expect(morgenFaellig(t(MONTAG_11, { rescheduleRequestedAt: um("2026-12-20T10:00:00Z") }), um("2026-12-21T07:31:00Z"), null)).toBe("entfaellt");
    expect(morgenFaellig(t(MONTAG_11, { morgenNachrichtAt: um("2026-12-21T07:30:00Z") }), um("2026-12-21T07:35:00Z"), null)).toBe("entfaellt");
    // erst heute gebucht: die Bestätigung ist frisch
    expect(morgenFaellig(t(MONTAG_11, { createdAt: um("2026-12-21T06:00:00Z") }), um("2026-12-21T07:31:00Z"), null)).toBe("entfaellt");
    // Termin-Nachricht vor 1 Stunde: warten (später im Fenster ggf. ja)
    expect(morgenFaellig(t(MONTAG_11), um("2026-12-21T07:31:00Z"), um("2026-12-21T06:31:00Z"))).toBe("warten");
    expect(morgenFaellig(t(MONTAG_11), um("2026-12-21T07:31:00Z"), um("2026-12-21T05:00:00Z"))).toBe("senden");
  });

  it("Text im Namen des Beraters, Gruß nach Uhrzeit (Sie und Du), Vorlage gleich aufgebaut", () => {
    const now = new Date("2026-12-21T07:30:00Z");
    expect(morgenText("du", "Hallo Max,", { beraterVoll: "Peter Schmidt", startsAt: MONTAG_11, now })).toBe(
      "Guten Morgen Max, hier ist Peter Schmidt. Bis später um 11 Uhr, ich freu mich auf unser Gespräch.",
    );
    expect(morgenText("sie", "Guten Tag Frau Müller,", { beraterVoll: "Thomas Schmidt", startsAt: MONTAG_11, now })).toBe(
      "Guten Morgen Frau Müller, hier ist Thomas Schmidt. Bis später um 11 Uhr, ich freue mich auf unser Gespräch.",
    );
    expect(morgenGruss("Guten Tag,", new Date("2026-12-21T11:00:00Z"))).toBe("Guten Tag,");
    expect(templateTextFor("termin_morgen", "du")).toBe("Hallo {{1}}, guten Morgen! Hier ist {{2}}. Bis später um {{3}}, ich freu mich auf unser Gespräch.");
    expect(templateTextFor("termin_morgen", "sie")).toBe("Guten Tag {{1}}, hier ist {{2}}. Bis später um {{3}}, ich freue mich auf unser Gespräch.");
  });
});

describe("Messung: Zusage im Admin", () => {
  it("gezeigt, Ich bin dabei, Ort je Antwort, Erscheinen mit und ohne Zusage", () => {
    const now = new Date("2026-12-30T12:00:00Z");
    const m = [
      { kind: "seite_zusage_gezeigt", appointmentId: "a" },
      { kind: "seite_zusage_ja", appointmentId: "a" },
      { kind: "seite_zusage_ort", appointmentId: "a", art: "buero" },
      { kind: "seite_zusage_ort", appointmentId: "a", art: "unterwegs" },
      { kind: "seite_zusage_gezeigt", appointmentId: "b" },
      { kind: "seite_zusage_gezeigt", appointmentId: "c" },
      { kind: "seite_zusage_ja", appointmentId: "c" },
      { kind: "seite_zusage_ort", appointmentId: "c", art: "zuhause" },
    ];
    const termine = [
      { id: "a", status: "completed", attendance: "erschienen", startsAt: new Date("2026-12-21T10:00:00Z") },
      { id: "b", status: "booked", attendance: "nicht_erschienen", startsAt: new Date("2026-12-21T10:00:00Z") },
      { id: "c", status: "booked", attendance: null, startsAt: new Date("2027-01-04T10:00:00Z") },
    ];
    expect(zusageAuswertung(m, termine, now)).toEqual({
      gezeigt: 3,
      ja: 2,
      ort: { unterwegs: 1, zuhause: 1 },
      mitZusage: { erschienen: 1, nichtErschienen: 0 },
      ohneZusage: { erschienen: 0, nichtErschienen: 1 },
    });
  });
});
