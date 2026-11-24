// Antwortvorschläge auf Cold-Mail-Antworten (Ole, 24.11.2026): Einordnung, Texte (ohne Gedankenstriche, Sie bzw. Du,
// Pflichtangaben der Auskunft nach Art. 15), Fristen. Nur Platzhalterdaten.
import { describe, expect, it } from "vitest";
import {
  aktionenText,
  antwortEinordnen,
  antwortVorschlag,
  duErkannt,
  fristen,
  gesetzlicheFrist,
  sendbareArt,
  VORSCHLAG_ARTEN,
  type AntwortMail,
  type VorschlagKontext,
} from "@/lib/vertrieb/antwortvorschlag";
import type { AuskunftAkte } from "@/lib/vertrieb/datenschutz-recht";
import { PROVIDER } from "@/lib/legal-texts";

const mail = (text: string, extra: Partial<AntwortMail> = {}): AntwortMail => ({ text, subject: "Re: Kurze Frage", sentiment: "NEUTRAL", isAutoReply: false, rechtsArt: null, ...extra });

// Beispiel aus der Praxis (anonymisiert), Ole 24.11.2026
const HERKUNFT_UND_STOPP =
  "Bitte teilen Sie mir mit, ob wir bereits Kontakt hatten, woher Sie meine E-Mail-Adresse haben und aus welchem konkreten Grund Sie mich anschreiben. Bis zur Klärung bitte ich Sie, von weiteren Nachrichten abzusehen.";

describe("Einordnung", () => {
  it.each([
    [HERKUNFT_UND_STOPP, "auskunft"],
    ["Bitte erteilen Sie mir Auskunft nach Art. 15 DSGVO.", "auskunft"],
    ["Löschen Sie bitte umgehend meine Daten.", "loeschung"],
    ["Ich widerspreche der Nutzung meiner Daten für Werbung.", "widerspruch"],
    ["Bitte austragen.", "widerspruch"],
    ["Bitte nehmen Sie mich aus Ihrem Verteiler.", "widerspruch"],
    ["Das ist ein Verstoß gegen § 7 UWG. Ich mahne Sie hiermit ab.", "abmahnung"],
    ["Ich werde mich bei der Aufsichtsbehörde beschweren.", "abmahnung"],
  ] as const)("%s → %s", (t, art) => {
    expect(antwortEinordnen(mail(t)).art).toBe(art);
  });

  it("gespeicherte Einordnung: positiv, später, negativ, neutral, automatisch", () => {
    expect(antwortEinordnen(mail("Klingt gut, rufen Sie mich an.", { sentiment: "POSITIV" })).art).toBe("positiv");
    expect(antwortEinordnen(mail("Gern ab März wieder.", { sentiment: "SPAETER" })).art).toBe("spaeter");
    expect(antwortEinordnen(mail("Kein Interesse, danke.", { sentiment: "NEGATIV" })).art).toBe("kein_interesse");
    expect(antwortEinordnen(mail("Was genau bieten Sie an?")).art).toBe("frage");
    expect(antwortEinordnen(mail("Ich bin bis 30.11. nicht im Büro.", { isAutoReply: true })).art).toBe("abwesenheit");
  });

  it("gespeicherte Kategorie Datenschutz/Recht hat Vorrang; Löschverlangen wird erkannt", () => {
    expect(antwortEinordnen(mail("Danke.", { rechtsArt: "widerspruch", sentiment: "NEGATIV" }))).toEqual({ art: "widerspruch", rechtsArt: "widerspruch", loeschen: false });
    const beides = antwortEinordnen(mail("Woher haben Sie meine E-Mail-Adresse? Löschen Sie danach bitte meine Daten."));
    expect(beides).toEqual({ art: "auskunft", rechtsArt: "auskunft", loeschen: true });
    expect(antwortEinordnen(mail("Löschen Sie bitte umgehend meine Daten.")).loeschen).toBe(true);
    // Reine Abmeldung: kein Rechtsfall
    expect(antwortEinordnen(mail("Bitte austragen.")).rechtsArt).toBeNull();
  });

  it("Senden nur, wo eine Antwort passt", () => {
    expect(sendbareArt("abmahnung")).toBe(false);
    expect(sendbareArt("abwesenheit")).toBe(false);
    expect(sendbareArt("auskunft")).toBe(true);
  });

  it("Du erkennen", () => {
    expect(duErkannt("Hi, woher hast du meine Adresse?")).toBe(true);
    expect(duErkannt("Woher haben Sie meine Adresse? Können Sie mir das sagen?")).toBe(false);
    expect(duErkannt("Kein Interesse.")).toBe(false);
  });
});

describe("Fristen", () => {
  it("intern 7 Tage, gesetzlich ein Monat (Monatsende beachtet)", () => {
    const eingang = new Date("2026-11-24T10:00:00Z");
    expect(fristen({ art: "auskunft", rechtsArt: "auskunft", loeschen: false }, eingang)).toEqual({ intern: "01.12.2026", gesetzlich: "24.12.2026" });
    expect(gesetzlicheFrist(new Date("2026-01-31T10:00:00Z")).toISOString().slice(0, 10)).toBe("2026-02-28");
    expect(fristen({ art: "abmahnung", rechtsArt: "abmahnung", loeschen: false }, eingang)).toBeNull();
    expect(fristen({ art: "positiv", rechtsArt: null, loeschen: false }, eingang)).toBeNull();
  });
});

const AKTE: AuskunftAkte = {
  felder: { Anrede: "Herr", Nachname: "Muster", "Firma bzw. Name": "Agentur Muster", "E-Mail": "max@agentur-beispiel.de" },
  herkunft: { art: "öffentliche Vermittlerliste", quelle: "vertretersuche", gesellschaft: "Beispiel AG", quelleUrl: "https://vertretung.example/max", abgerufenAm: "2026-11-01" },
  weitereEmpfaenger: [],
  mailsAnIhn: [{ datum: "2026-11-05", weg: "Instantly" }, { datum: "2026-11-09", weg: "Instantly" }],
  antwortenVonIhm: ["2026-11-24"],
  gesperrtSeit: "2026-11-24",
};

const ctx = (extra: Partial<VorschlagKontext> = {}): VorschlagKontext => ({
  kontakt: { salutation: "Herr", firstName: "Max", lastName: "Muster" },
  du: false,
  betreffAntwort: "Re: Kurze Frage",
  buchungslink: "https://app.example/termin/sales-call?k=abc",
  akte: AKTE,
  now: new Date("2026-11-24T12:00:00Z"),
  ...extra,
});

const DU_WORTE = /\b(du|dich|dir|dein\w*)\b/i;

describe("Texte", () => {
  it("alle Arten: ohne Gedankenstriche, ohne „Garantie“, unterschrieben von Ole, Sie bzw. Du", () => {
    for (const art of VORSCHLAG_ARTEN) {
      for (const du of [false, true]) {
        const v = antwortVorschlag({ art, rechtsArt: null, loeschen: false }, ctx({ du })).vorlage;
        if (!sendbareArt(art)) {
          expect(v, art).toBeNull();
          continue;
        }
        expect(v, art).not.toBeNull();
        expect(v!.text, art).not.toMatch(/[–—]/);
        expect(v!.betreff, art).not.toMatch(/[–—]/);
        expect(v!.text, art).not.toMatch(/garantie/i);
        expect(v!.text, art).toContain(PROVIDER.manager);
        expect(v!.text.startsWith(du ? "Hallo Max," : "Guten Tag Herr Muster,"), art).toBe(true);
        if (du) expect(v!.text, art).not.toMatch(/\b(Sie|Ihnen|Ihre[mnrs]?)\b/);
        else expect(v!.text, art).not.toMatch(DU_WORTE);
      }
    }
  });

  it("Auskunft (Art. 15): alle Pflichtangaben und Antwort auf die Fragen vorab", () => {
    const v = antwortVorschlag({ art: "auskunft", rechtsArt: "auskunft", loeschen: false }, ctx()).vorlage!;
    expect(v.betreff).toBe("Auskunft nach Art. 15 DSGVO");
    for (const teil of [
      "Kurz vorab zu Ihren Fragen",
      `Wer wir sind: ${PROVIDER.name}`,
      "Bisheriger Kontakt: Wir haben Ihnen E-Mails geschrieben (am 05.11.2026, 09.11.2026). Persönlichen Kontakt hatten wir nicht.",
      "Warum wir Sie angeschrieben haben",
      "1. Gespeicherte Daten",
      "- E-Mail: max@agentur-beispiel.de",
      "2. Herkunft",
      "öffentlich zugänglichen Vermittlerverzeichnis",
      "Quell-URL: https://vertretung.example/max",
      "abgerufen am 01.11.2026",
      "3. Zweck",
      "Art. 6 Abs. 1 lit. f DSGVO",
      "5. Empfänger",
      "Instantly",
      "Standardvertragsklauseln",
      "6. Speicherdauer",
      "Löschung (Art. 17)",
      "widersprechen (Art. 21 DSGVO)",
      "Aufsichtsbehörde beschweren (Art. 77 DSGVO)",
      "keine weiteren Werbe-E-Mails",
      `8. Verantwortlicher\n${PROVIDER.name}`,
    ]) {
      expect(v.text, teil).toContain(teil);
    }
  });

  it("Auskunft mit Löschverlangen kündigt die Löschung an; mit Ausnahme nicht", () => {
    const mit = antwortVorschlag({ art: "auskunft", rechtsArt: "auskunft", loeschen: true }, ctx()).vorlage!;
    expect(mit.text).toContain("löschen wir Ihre Daten direkt nach dieser Auskunft");
    const ausnahme = antwortVorschlag({ art: "auskunft", rechtsArt: "auskunft", loeschen: true }, ctx({ loeschAusnahme: true })).vorlage!;
    expect(ausnahme.text).not.toContain("direkt nach dieser Auskunft");
  });

  it("Auskunft mit Telefonat bzw. Termin laut Akte", () => {
    const v = antwortVorschlag({ art: "auskunft", rechtsArt: "auskunft", loeschen: false }, ctx({ persoenlicherKontakt: true })).vorlage!;
    expect(v.text).toContain("ein Telefonat bzw. einen Termin");
    expect(v.text).not.toContain("Persönlichen Kontakt hatten wir nicht");
  });

  it("Löschung bestätigt Datum und Sperrvermerk; bei Ausnahme nur Widerspruch", () => {
    const v = antwortVorschlag({ art: "loeschung", rechtsArt: "loeschung", loeschen: true }, ctx()).vorlage!;
    expect(v.text).toContain("Ihre Daten haben wir am 24.11.2026 gelöscht.");
    expect(v.text).toContain("verschlüsselter Abgleichwert");
    const a = antwortVorschlag({ art: "loeschung", rechtsArt: "loeschung", loeschen: true }, ctx({ loeschAusnahme: true })).vorlage!;
    expect(a.text).not.toContain("gelöscht");
    expect(a.text).toContain("keine Werbung mehr");
  });

  it("Widerspruch und kein Interesse bestätigen den Stopp", () => {
    expect(antwortVorschlag({ art: "widerspruch", rechtsArt: null, loeschen: false }, ctx()).vorlage!.text).toContain("Sie erhalten von uns keine Werbung mehr");
    expect(antwortVorschlag({ art: "kein_interesse", rechtsArt: null, loeschen: false }, ctx()).vorlage!.text).toContain("aus unserem Verteiler entfernt");
  });

  it("Interesse mit Termin-Link, ohne Link mit Frage nach dem Termin", () => {
    const v = antwortVorschlag({ art: "positiv", rechtsArt: null, loeschen: false }, ctx());
    expect(v.vorlage!.text).toContain("https://app.example/termin/sales-call?k=abc");
    expect(v.vorlage!.betreff).toBe("Re: Kurze Frage");
    const ohne = antwortVorschlag({ art: "positiv", rechtsArt: null, loeschen: false }, ctx({ buchungslink: null }));
    expect(ohne.vorlage!.text).toContain("Wann passt es Ihnen");
    expect(ohne.hinweis).toContain("Kein Buchungslink");
  });

  it("Später nennt den Monat des Follow-ups", () => {
    const v = antwortVorschlag({ art: "spaeter", rechtsArt: null, loeschen: false }, ctx({ spaeterAm: new Date("2027-03-02T09:00:00Z") })).vorlage!;
    expect(v.text).toContain("im März 2027");
  });

  it("Abmahnung: kein Text, Hinweis „nicht selbst antworten“", () => {
    const v = antwortVorschlag({ art: "abmahnung", rechtsArt: "abmahnung", loeschen: false }, ctx());
    expect(v.vorlage).toBeNull();
    expect(v.hinweis).toContain("Nicht selbst antworten");
  });

  it("Aktionen je Art", () => {
    expect(aktionenText({ art: "auskunft", rechtsArt: "auskunft", loeschen: true })).toContain("danach alle Daten gelöscht (Art. 17)");
    expect(aktionenText({ art: "auskunft", rechtsArt: "auskunft", loeschen: true }, { loeschAusnahme: true })).not.toContain("gelöscht");
    expect(aktionenText({ art: "widerspruch", rechtsArt: null, loeschen: false })).toContain("Nie kontaktieren");
    expect(aktionenText({ art: "positiv", rechtsArt: null, loeschen: false })).toContain("Nachfassen");
  });
});
