import { describe, expect, it } from "vitest";
import { anforderungenAus, anforderungenLabels, antwortHinweis, vorlageAntwort } from "@/lib/vertrieb/datenschutz-antwort";
import type { AuskunftAkte } from "@/lib/vertrieb/datenschutz-recht";

// Anfragen aus dem Vertrieb (Ole, 16.12.2026), gekürzt
const LUH = `Sehr geehrter Herr Kannapinn,
ich nehme Bezug auf Ihre unaufgeforderten E-Mails.
Fehlende Einwilligung und Widerspruch
Werbung per elektronischer Post ohne vorherige ausdrückliche Einwilligung ist nach § 7 Abs. 2 Nr. 2 UWG stets eine unzumutbare Belästigung.
Hiermit widerspreche ich ausdrücklich und umfassend jeder weiteren Kontaktaufnahme durch Sie, Ihr Unternehmen oder von Ihnen beauftragte Dritte. Das gilt für E-Mail, Telefon, SMS, WhatsApp, Messenger-Dienste, soziale Netzwerke und den Postweg. Zugleich widerspreche ich gemäß Art. 21 Abs. 2 und 3 DSGVO der Verarbeitung meiner personenbezogenen Daten zu Zwecken der Direktwerbung.
Auskunft und Löschung
Ich fordere Sie auf, mir gemäß Art. 15 DSGVO vollständig Auskunft zu erteilen.
Nach erteilter Auskunft sind sämtliche meiner Daten gemäß Art. 17 Abs. 1 lit. c und lit. d DSGVO unverzüglich zu löschen. Eine Speicherung meiner E-Mail-Adresse in einer Sperrliste ist nur zulässig, soweit sie allein dazu dient, eine erneute Kontaktaufnahme auszuschließen. Bitte bestätigen Sie mir die Löschung schriftlich.
Vorbehalt: die Forderung einer strafbewehrten Unterlassungs- und Verpflichtungserklärung.
Mit freundlichen Grüßen`;

const NUR_WIDERSPRUCH = "Bitte keine Werbung mehr an diese Adresse. Ich widerspreche der Nutzung meiner Daten für Werbung.";

const AKTE: AuskunftAkte = {
  felder: { Vorname: "Philipp", Nachname: "Luh", "E-Mail": "philipp.luh@tecis.de" },
  herkunft: { art: "Instantly (Liste direkt in Instantly hochgeladen)", angelegt: "2026-11-26" },
  weitereEmpfaenger: [],
  mailsAnIhn: [{ datum: "2026-11-26", weg: "Instantly" }],
  antwortenVonIhm: ["2026-12-02"],
  gesperrtSeit: "2026-12-02",
};
const NOW = new Date("2026-12-16T10:00:00Z");

describe("anforderungenAus", () => {
  it("erkennt alle Forderungen von Herrn Luh", () => {
    const a = anforderungenAus(LUH);
    expect(a).toMatchObject({ widerspruch: true, auskunft: true, loeschung: true, dritte: true, bestaetigung: true, sperrlisteNurSperre: true, unterlassungserklaerung: true });
    expect(a.kanaele).toEqual(["E-Mail", "Telefon", "SMS", "WhatsApp", "Messenger-Dienste", "soziale Netzwerke", "Post"]);
    expect(anforderungenLabels(a)).toContain("Auskunft (Art. 15)");
    expect(antwortHinweis(a)).toMatch(/keine Unterlassungserklärung/);
  });

  it("reiner Widerspruch: keine Auskunft, keine Löschung, keine Kanäle", () => {
    const a = anforderungenAus(NUR_WIDERSPRUCH);
    expect(a).toMatchObject({ auskunft: false, loeschung: false, dritte: false });
    expect(a.kanaele).toEqual([]);
  });
});

describe("vorlageAntwort", () => {
  it("Luh: Widerspruch mit allen Kanälen, Auskunft, Löschung mit schriftlicher Bestätigung", () => {
    const v = vorlageAntwort("Guten Tag Herr Luh,", anforderungenAus(LUH), { akte: AKTE, gesperrtSeit: "2026-12-02", geloeschtAm: null, now: NOW });
    expect(v.betreff).toBe("Ihr Widerspruch, Auskunft und Löschung");
    expect(v.text).toContain("Weder wir noch von uns beauftragte Dritte");
    expect(v.text).toContain("Das gilt für E-Mail, Telefon, SMS, WhatsApp, Messenger-Dienste, soziale Netzwerke und Post.");
    expect(v.text).toContain("seit 02.12.2026");
    for (const t of ["1. Gespeicherte Daten", "2. Herkunft", "3. Zweck", "4. Rechtsgrundlage", "5. Empfänger", "weder erfolgt noch geplant"]) expect(v.text).toContain(t);
    expect(v.text).toContain("Im Anschluss an diese Auskunft löschen wir heute, am 16.12.2026");
    expect(v.text).toContain("ausschließlich dazu, eine erneute Kontaktaufnahme auszuschließen");
    expect(v.text).toContain("schriftliche Bestätigung der Löschung");
    expect(v.text).not.toMatch(/Unterlassungserklärung/);
    expect(v.text).not.toMatch(/[–—]/);
  });

  it("reiner Widerspruch: kurz, ohne Auskunft und Löschung", () => {
    const v = vorlageAntwort("Guten Tag,", anforderungenAus(NUR_WIDERSPRUCH), { akte: AKTE, gesperrtSeit: "2026-12-02", geloeschtAm: null, now: NOW });
    expect(v.betreff).toBe("Ihr Widerspruch: keine Werbung mehr");
    expect(v.text).not.toContain("Auskunft");
    expect(v.text).not.toContain("Löschung");
  });

  it("schon gelöscht: bestätigt das Löschdatum statt einer Auskunft", () => {
    const v = vorlageAntwort("Guten Tag,", anforderungenAus(LUH), { akte: null, gesperrtSeit: null, geloeschtAm: new Date("2026-12-10T10:00:00Z"), now: NOW });
    expect(v.text).toContain("bereits am 10.12.2026 gelöscht");
    expect(v.text).not.toContain("1. Gespeicherte Daten");
  });
});

describe("eigenerText schneidet Aufzählungen von Kanälen nicht ab", () => {
  it("„Telefon, SMS“ im Text ist keine Signatur, „Telefon: 0171“ schon", async () => {
    const { eigenerText } = await import("@/lib/vertrieb/spaeter");
    expect(eigenerText("Das gilt für E-Mail, Telefon, SMS. Ich verlange Auskunft nach Art. 15 DSGVO.")).toContain("Art. 15");
    expect(eigenerText("Nein danke. Max Muster Telefon: 0171 1234567")).toBe("Nein danke. Max Muster");
    expect(eigenerText("Nein danke. Max Muster Mobil 0171 1234567")).toBe("Nein danke. Max Muster");
  });
});
