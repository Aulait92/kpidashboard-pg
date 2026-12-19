// „Worum geht es?“ auf der Erfolgsseite der Buchung (Ole, 19.12.2026): Buchung ohne bekanntes Produkt (allgemeiner
// Terminlink der Agentur) fragt zuerst das Thema, als Knöpfe nur Produkte der Agentur mit Fragen; Adresse nie auf der
// Seite (steht im Leadformular) und bessere Erkennung der Straße im Formular; kein Link „Lieber im Termin besprechen“.
// Rein, ohne Datenbank.
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ABSCHLUSS_WA_KNOPF, abschlussDankOhne, abschlussWaSatz, fragenFortschritt, fragenTitel, POLICE_SPAETER, policeKnopf, policeSchritt, WORUM_ANDERES, worumFrage } from "@/lib/termin-strecke-texte";
import { worumAuswahl, WORUM_MAX } from "@/lib/worum-produkte";
import { NICHT_AUF_SEITE, produktHatSeitenFragen } from "@/lib/whatsapp/termin-strecke";
import { strasseImFormular, SPARTEN_DEFINITIONEN, engineSparten } from "@/lib/vorbereitung/sparten";
import { fragenPlan, offeneFragen } from "@/lib/vorbereitung/fragen";
import { spartenDesLeads } from "@/lib/preise/rechner-angaben";
import { worumAuswertung } from "@/lib/vorab-auswertung";

const STRICH = /[–—]/;
const ENV = process.env.VORBEREITUNG_FRAGEN;
afterEach(() => {
  process.env.VORBEREITUNG_FRAGEN = ENV;
});

describe("Texte Sie und Du", () => {
  it("Frage und „Etwas anderes“ ohne Gedankenstriche", () => {
    expect(worumFrage("sie")).toBe("Worum geht es bei Ihrem Termin?");
    expect(worumFrage("du")).toBe("Worum geht es bei deinem Termin?");
    expect(WORUM_ANDERES).toBe("Etwas anderes");
  });

  it("Erfolgsseite: Nutzen als Überschrift, Fortschritt, Police-Schritt und Abschluss je Sie und Du", () => {
    expect(fragenTitel("du", "Peter")).toBe("Damit Peter im Termin schon dein Angebot dabei hat");
    expect(fragenTitel("sie", "Herr Schmidt")).toBe("Damit Herr Schmidt im Termin schon Ihr Angebot dabei hat");
    expect(fragenFortschritt(1, 5)).toBe("Frage 1 von 5, etwa 2 Minuten");
    expect(fragenFortschritt(2, 4)).toBe("Frage 2 von 4, etwa 1 Minute");
    expect(policeSchritt("du", "Peter", false)).toEqual({ titel: "Schick Peter deine aktuelle Police", text: "Dann ist im Termin sofort klar, wo du vielleicht sparen kannst." });
    expect(policeSchritt("du", "Peter", true).titel).toBe("Schick Peter deine aktuellen Policen");
    expect(policeSchritt("sie", "Herrn Schmidt", false)).toEqual({ titel: "Schicken Sie Herrn Schmidt Ihre aktuelle Police", text: "Dann ist im Termin sofort klar, wo Sie vielleicht sparen können." });
    expect(policeSchritt("sie", "Herrn Schmidt", true).titel).toBe("Schicken Sie Herrn Schmidt Ihre aktuellen Policen");
    expect(policeKnopf(false)).toBe("Police per WhatsApp schicken");
    expect(policeKnopf(true)).toBe("Policen per WhatsApp schicken");
    expect(abschlussWaSatz("du", "video")).toBe("Dann bekommst du Erinnerung und Videolink direkt aufs Handy.");
    expect(abschlussWaSatz("sie", "phone")).toBe("Dann bekommen Sie die Erinnerung direkt aufs Handy.");
    expect(abschlussDankOhne("du", "Peter")).toBe("Danke, Peter freut sich auf dich.");
    expect(abschlussDankOhne("sie", "Herr Schmidt")).toBe("Danke, Herr Schmidt freut sich auf Sie.");
    const alle = [
      worumFrage("sie"), worumFrage("du"), WORUM_ANDERES, fragenTitel("du", "P"), fragenTitel("sie", "P"), fragenFortschritt(3, 9),
      ...(["du", "sie"] as const).flatMap((an) => [
        ...Object.values(policeSchritt(an, "P", false)), ...Object.values(policeSchritt(an, "P", true)),
        abschlussWaSatz(an, "video"), abschlussWaSatz(an, "phone"), abschlussDankOhne(an, "P"),
      ]),
      ABSCHLUSS_WA_KNOPF, POLICE_SPAETER, policeKnopf(true), policeKnopf(false),
    ];
    for (const t of alle) {
      expect(t).not.toMatch(STRICH);
      expect(t).not.toMatch(/garantie/i);
    }
    // Abschluss verspricht kein Angebot (auch bei Produkten ohne Fragen)
    for (const an of ["du", "sie"] as const) for (const m of ["video", "phone"]) expect(abschlussWaSatz(an, m)).not.toMatch(/Angebot/);
  });
});

describe("Produktliste der Agentur", () => {
  it("nur Produkte mit Fragen, ohne Dubletten, höchstens WORUM_MAX, Reihenfolge bleibt", () => {
    const mitFragen = (p: string) => !/zahn|pkv|kranken|bu\b/i.test(p);
    expect(worumAuswahl(["Hausrat", "hausrat", " Hausrat ", "Zahnzusatz", "Haftpflicht", "", "PKV"], mitFragen)).toEqual(["Hausrat", "Haftpflicht"]);
    const viele = Array.from({ length: 9 }, (_, i) => `Produkt ${i}`);
    expect(worumAuswahl(viele, () => true)).toHaveLength(WORUM_MAX);
  });

  it("Fragen je Produkt über das Interesse (gleicher Weg wie zur Laufzeit), Gesundheit und Tier ohne Fragen", () => {
    process.env.VORBEREITUNG_FRAGEN = "1";
    for (const p of ["Hausrat", "Hausratversicherung", "Privathaftpflicht", "Rechtsschutz", "Unfallversicherung"]) expect(produktHatSeitenFragen(p, "k1"), p).toBe(true);
    for (const p of ["Zahnzusatzversicherung", "Private Krankenversicherung", "Berufsunfähigkeitsversicherung", "Tierkrankenversicherung", "Sterbegeld"]) {
      expect(produktHatSeitenFragen(p, "k1"), p).toBe(false);
    }
    // Fragen-Engine aus (Schalter): keine Knöpfe
    process.env.VORBEREITUNG_FRAGEN = "0";
    expect(produktHatSeitenFragen("Hausrat", "k1")).toBe(false);
  });
});

describe("Adresse: nie auf der Seite, im Formular erkannt", () => {
  const plan = (source: string, formular: { label: string; value: string }[] = []) => {
    const sparten = engineSparten(spartenDesLeads(source, { formular, angaben: null }));
    const q = { formular, angaben: {}, erledigt: [] };
    return offeneFragen(fragenPlan(sparten, SPARTEN_DEFINITIONEN.filter((d) => !d.vorlaeufig), q), q).map((f) => f.id);
  };

  it("Adressfrage ist auf der Seite ausgenommen", () => {
    expect(NICHT_AUF_SEITE.has("gemeinsam.adresse")).toBe(true);
    // im Plan (WhatsApp) ohne Formularadresse weiterhin vorhanden, auf der Seite gefiltert
    expect(plan("Hausrat")).toContain("gemeinsam.adresse");
    expect(plan("Hausrat").filter((id) => !NICHT_AUF_SEITE.has(id))).not.toContain("gemeinsam.adresse");
  });

  it("Straßenfelder aus dem Formular: auch getrennt und hinter „E-Mail-Adresse“", () => {
    const ja: { label: string; value: string }[][] = [
      [{ label: "Straße", value: "Hauptstraße 5" }],
      [{ label: "Strasse und Hausnummer", value: "Am Markt 12a" }],
      [{ label: "Adresse", value: "Lindenweg 3, 20095 Hamburg" }],
      [{ label: "street_address", value: "Gartenstr. 7" }],
      [{ label: "Str.", value: "Ringweg 9" }],
      [
        { label: "Straße", value: "Hauptstraße" },
        { label: "Hausnummer", value: "5" },
      ],
      [
        { label: "E-Mail-Adresse", value: "max@example.de" },
        { label: "Anschrift", value: "Bergweg 1" },
      ],
    ];
    for (const f of ja) {
      expect(strasseImFormular(f), JSON.stringify(f)).toBe(true);
      expect(plan("Hausrat", f), JSON.stringify(f)).not.toContain("gemeinsam.adresse");
    }
    const nein: { label: string; value: string }[][] = [
      [{ label: "E-Mail-Adresse", value: "max1985@example.de" }],
      [{ label: "Adresse", value: "20095 Hamburg" }],
      [{ label: "Straße", value: "Hauptstraße" }],
      [{ label: "Webadresse", value: "www.beispiel2.de" }],
    ];
    for (const f of nein) {
      expect(strasseImFormular(f), JSON.stringify(f)).toBe(false);
      expect(plan("Hausrat", f), JSON.stringify(f)).toContain("gemeinsam.adresse");
    }
  });
});

describe("Seite: kein Link „Lieber im Termin besprechen“", () => {
  it("weder bei den Fragen noch bei „Worum geht es?“", () => {
    const src = readFileSync(path.resolve(__dirname, "../../src/app/book/[slug]/vorab-fragen.tsx"), "utf8");
    expect(src).not.toMatch(/>\s*Lieber im Termin besprechen\s*</);
    expect(src).not.toMatch(/data-vorab-im-termin/);
    expect(src).toMatch(/data-vorab-worum/);
  });
});

describe("Messung „Worum geht es?“", () => {
  it("gezeigt, Produkt gewählt (je Produkt), Etwas anderes; doppelte Wahl zählt einmal", () => {
    const z = worumAuswertung([
      { kind: "seite_worum", appointmentId: "a" },
      { kind: "seite_worum", appointmentId: "b" },
      { kind: "seite_worum", appointmentId: "c" },
      { kind: "seite_worum_wahl", appointmentId: "a", art: "produkt", produkt: "Hausrat" },
      { kind: "seite_worum_wahl", appointmentId: "a", art: "anderes", produkt: "" },
      { kind: "seite_worum_wahl", appointmentId: "b", art: "anderes", produkt: "" },
    ]);
    expect(z).toEqual({ gezeigt: 3, produkt: 1, anderes: 1, jeProdukt: { Hausrat: 1 } });
  });
});

describe("Messung am Ende der Erfolgsseite", () => {
  it("Schritte und Klicks je Termin einmal", async () => {
    const { abschlussAuswertung } = await import("@/lib/vorab-auswertung");
    expect(
      abschlussAuswertung([
        { kind: "wa_updates_klick", appointmentId: "a" },
        { kind: "wa_updates_klick", appointmentId: "a" },
        { kind: "kalender_klick", appointmentId: "a" },
        { kind: "kalender_klick", appointmentId: "b" },
      ]),
    ).toEqual({ kcGezeigt: 0, policeGezeigt: 0, policeKlick: 0, policeSpaeter: 0, wa: 1, kalender: 2 });
  });
});
