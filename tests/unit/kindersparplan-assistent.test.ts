// Kindersparplan im Assistenten (Ole, 30.12.2026, Fall Valtureon): „Lieber schriftlich“ wird zuerst aufgegriffen,
// Sparplan-Sprache statt Versicherung, glatter Mitentscheider-Satz, keine Antwort auf reine Reaktionen und ein eigener
// Berater gegenüber Leads (AgentConfig.beraterName) ohne Änderung der Erstinformation.
import { describe, expect, it } from "vitest";
import { kspSchriftlichText, mitentscheiderVorschlagSatz, terminNutzenSatz, terminVorschlagText, vermittlerName, wuenschtSchriftlich } from "@/lib/whatsapp/gespraech";
import { nutzenNebensatz, vortagV6Params } from "@/lib/termin-strecke-texte";
import { ohneAssistentenAntwort } from "@/lib/whatsapp/gateway";
import { beraterFuerLeads } from "@/lib/lead-anrede";

const KSP = "Kindersparplan";
const wendtSie = vermittlerName("sie", { name: "Dennis Wendt", anrede: "Herr", fallback: "Valtureon" });
const wendtDu = vermittlerName("du", { name: "Dennis Wendt", anrede: "Herr", fallback: "Valtureon" });
const GEDANKENSTRICH = /\s[–—]\s/;

describe("Nutzensatz Kindersparplan", () => {
  it("spricht von Sparplan, Sparrate und Startkapital, nie von Schutz oder Kosten", () => {
    const sie = terminNutzenSatz({ source: KSP, formular: [], an: "sie", person: wendtSie, video: true });
    expect(sie).toBe("In einem kurzen Videotermin zeigt Ihnen Herr Wendt, wie Sie mit einer passenden Sparrate Startkapital zum 18. Geburtstag aufbauen.");
    const du = terminNutzenSatz({ source: KSP, formular: [], an: "du", person: wendtDu, video: true });
    expect(du).toBe("In einem kurzen Videotermin zeigt dir Dennis, wie du mit einer passenden Sparrate Startkapital zum 18. Geburtstag aufbaust.");
    for (const t of [sie, du]) {
      expect(t).not.toMatch(/schutz|kostet|versicher/i);
      expect(t).not.toMatch(GEDANKENSTRICH);
    }
  });

  it("Vortags-Erinnerung (reminder {{4}}) übernimmt den Sparplan-Nebensatz statt „Schutz“", () => {
    const nutzen = terminNutzenSatz({ source: KSP, formular: [], an: "sie", person: wendtSie, video: true });
    expect(nutzenNebensatz("sie", nutzen)).toBe("wie Sie mit einer passenden Sparrate Startkapital zum 18. Geburtstag aufbauen.");
    const p = vortagV6Params("sie", { startsAt: new Date("2026-12-31T09:00:00Z"), beraterNom: wendtSie.nom, komplettcheck: false, nutzen });
    expect(p[2]).not.toMatch(/schutz/i);
  });

  it("andere Produkte bleiben unverändert", () => {
    expect(terminNutzenSatz({ source: null, formular: [], an: "sie", person: wendtSie, video: true })).toContain("was ein passender Schutz für Sie kostet");
  });
});

describe("„Lieber schriftlich“ beim Kindersparplan", () => {
  it("erkennt den Knopf und freie Wünsche, nicht aber Terminwünsche", () => {
    expect(wuenschtSchriftlich("Lieber schriftlich")).toBe(true);
    expect(wuenschtSchriftlich("lieber hier im Chat bitte")).toBe(true);
    expect(wuenschtSchriftlich("Bitte keinen Anruf")).toBe(true);
    expect(wuenschtSchriftlich("Morgen")).toBe(false);
    expect(wuenschtSchriftlich("Heute")).toBe(false);
    expect(wuenschtSchriftlich("Was kostet das?")).toBe(false);
    expect(wuenschtSchriftlich(null)).toBe(false);
  });

  it("geht zuerst auf den Wunsch ein, bietet Fragen im Chat an und schlägt dann den Termin vor", () => {
    const t = terminVorschlagText({ an: "sie", source: KSP, formular: [], person: wendtSie, zeiten: ["heute um 19 Uhr", "morgen um 9 Uhr"], video: true, schriftlich: true });
    expect(t).toBe(
      "Gern auch schriftlich! Ihre Fragen zum Kindersparplan beantworte ich Ihnen gern hier im Chat. Ihr persönliches Angebot mit passender Sparrate rechnet Herr Wendt am besten in einem kurzen Videotermin mit Ihnen durch, ganz ohne Verpflichtung. Passt Ihnen heute um 19 Uhr oder morgen um 9 Uhr?",
    );
    const du = terminVorschlagText({ an: "du", source: KSP, formular: [], person: wendtDu, zeiten: ["heute um 19 Uhr", "morgen um 9 Uhr"], video: true, schriftlich: true });
    expect(du).toBe(
      "Gern auch schriftlich! Deine Fragen zum Kindersparplan beantworte ich dir gern hier im Chat. Dein persönliches Angebot mit passender Sparrate rechnet Dennis am besten in einem kurzen Videotermin mit dir durch, ganz ohne Verpflichtung. Passt dir heute um 19 Uhr oder morgen um 9 Uhr?",
    );
    for (const x of [t, du]) {
      expect(x).not.toMatch(/schutz|kostet/i);
      expect(x).not.toMatch(GEDANKENSTRICH);
    }
  });

  it("eine Antwort des Assistenten auf eine Frage ersetzt das Angebot, Fragen im Chat zu beantworten", () => {
    const t = kspSchriftlichText("sie", wendtSie, { antwort: "Die Sparrate können Sie jederzeit anpassen." });
    expect(t).toBe("Gern auch schriftlich! Die Sparrate können Sie jederzeit anpassen. Ihr persönliches Angebot mit passender Sparrate rechnet Herr Wendt am besten in einem kurzen Videotermin mit Ihnen durch, ganz ohne Verpflichtung.");
  });

  it("Mitentscheider-Satz folgt nach der Zeitfrage", () => {
    const t = terminVorschlagText({ an: "sie", source: KSP, formular: [], person: wendtSie, zeiten: ["heute um 19 Uhr", "morgen um 9 Uhr"], video: true, schriftlich: true, partnerSatz: mitentscheiderVorschlagSatz("sie", "andere") });
    expect(t.endsWith("Passt Ihnen heute um 19 Uhr oder morgen um 9 Uhr? Wählen Sie gern eine Zeit, zu der alle dabei sein können, die mitentscheiden.")).toBe(true);
  });

  it("beim zweiten Vorschlag (erneut) wie bisher ohne Einleitung", () => {
    const t = terminVorschlagText({ an: "sie", source: KSP, formular: [], person: wendtSie, zeiten: ["Freitag, 01.01. um 10 Uhr", "Samstag, 02.01. um 10 Uhr"], video: true, schriftlich: true, erneut: true });
    expect(t).toBe("Passt Ihnen Freitag, 01.01. um 10 Uhr oder Samstag, 02.01. um 10 Uhr?");
  });
});

describe("Mitentscheider-Satz im Terminvorschlag", () => {
  it("allgemeine Fassung ist grammatisch glatt (a und b, Sie und Du)", () => {
    expect(mitentscheiderVorschlagSatz("sie", "andere")).toBe("Wählen Sie gern eine Zeit, zu der alle dabei sein können, die mitentscheiden.");
    expect(mitentscheiderVorschlagSatz("du", "andere")).toBe("Wähl gern eine Zeit, zu der alle dabei sein können, die mitentscheiden.");
    expect(mitentscheiderVorschlagSatz("sie", "andere", "b")).toBe("Wählen Sie gern eine Zeit, zu der alle dabei sein können, die mitentscheiden, dann brauchen Sie keinen zweiten Termin.");
    expect(mitentscheiderVorschlagSatz("du", "andere", "b")).toBe("Wähl gern eine Zeit, zu der alle dabei sein können, die mitentscheiden, dann braucht ihr keinen zweiten Termin.");
    expect(mitentscheiderVorschlagSatz("sie", "partner")).toBe("Wählen Sie gern eine Zeit, zu der Ihr Partner oder Ihre Partnerin auch dabei sein kann.");
  });
});

describe("Reaktionen lösen keine Antwort aus", () => {
  it("Reaktion, Sticker und Systemmeldungen ohne Assistent, Text und Knöpfe mit", () => {
    expect(ohneAssistentenAntwort("reaction")).toBe(true);
    expect(ohneAssistentenAntwort("sticker")).toBe(true);
    expect(ohneAssistentenAntwort("system")).toBe(true);
    expect(ohneAssistentenAntwort("text")).toBe(false);
    expect(ohneAssistentenAntwort("button")).toBe(false);
    expect(ohneAssistentenAntwort("interactive")).toBe(false);
    expect(ohneAssistentenAntwort(undefined)).toBe(false);
  });
});

describe("Berater gegenüber Leads", () => {
  it("eingestellter Berater mit Anrede, leer bzw. unvollständig = keiner", () => {
    expect(beraterFuerLeads({ beraterName: " Dennis  Wendt ", beraterAnrede: "Herr" })).toEqual({ name: "Dennis Wendt", anrede: "Herr" });
    expect(beraterFuerLeads({ beraterName: "Dennis Wendt", beraterAnrede: "keine" })).toEqual({ name: "Dennis Wendt", anrede: null });
    expect(beraterFuerLeads({ beraterName: "Wendt" })).toBeNull();
    expect(beraterFuerLeads({ beraterName: null })).toBeNull();
    expect(beraterFuerLeads(null)).toBeNull();
  });

  it("wird als „Herr Wendt“ bzw. „Dennis“ genannt", () => {
    const b = beraterFuerLeads({ beraterName: "Dennis Wendt", beraterAnrede: "Herr" })!;
    expect(vermittlerName("sie", { ...b, fallback: "Valtureon" })).toEqual({ nom: "Herr Wendt", dat: "Herrn Wendt" });
    expect(vermittlerName("du", { ...b, fallback: "Valtureon" }).nom).toBe("Dennis");
  });
});
