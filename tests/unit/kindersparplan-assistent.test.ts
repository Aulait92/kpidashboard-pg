// Kindersparplan im Assistenten (Ole, 30.12.2026, Fall Valtureon): „Lieber schriftlich“ wird zuerst aufgegriffen,
// Sparplan-Sprache statt Versicherung, glatter Mitentscheider-Satz, keine Antwort auf reine Reaktionen und statt eines
// Personennamens „ein Kindersparplan-Experte“ (Erstinformation unverändert).
import { describe, expect, it } from "vitest";
import { kspSchriftlichText, mitentscheiderVorschlagSatz, terminNutzenSatz, terminVorschlagText, vermittlerName, wuenschtSchriftlich } from "@/lib/whatsapp/gespraech";
import { abschlussEinleitung, terminNachfassText } from "@/lib/whatsapp/gespraech";
import { bestaetigungV8Text, nutzenNebensatz, vorbereitungFrageSatz, vortagV6Params } from "@/lib/termin-strecke-texte";
import { ohneAssistentenAntwort } from "@/lib/whatsapp/gateway";
import { assistentVon, erstinfoBezug, expertenSatzanfang, istExperte, nennungsRegel } from "@/lib/vermittler-nennung";
import { erstinfoZeile, humanHandoverReply } from "@/lib/whatsapp/ki-hinweis";
import { erstanschreibenKopf } from "@/lib/whatsapp/erstanschreiben";
import { beraterWerte, fillNames, TEMPLATE_BODY } from "@/lib/whatsapp/templates";

const KSP = "Kindersparplan";
// Kindersparplan-Lead (lead-anrede.ts ansprechpartner: vermittler.experte, advisor und kurz = Firma)
const wer = { name: null, anrede: null, experte: true } as const;
const expSie = vermittlerName("sie", { ...wer, fallback: "Valtureon" });
const expDu = vermittlerName("du", { ...wer, fallback: "Valtureon" });
const GEDANKENSTRICH = /\s[–—]\s/;

describe("Nutzensatz Kindersparplan", () => {
  it("spricht von Sparplan, Sparrate und Startkapital, nie von Schutz oder Kosten", () => {
    const sie = terminNutzenSatz({ source: KSP, formular: [], an: "sie", person: expSie, video: true });
    expect(sie).toBe("In einem kurzen Videotermin zeigt Ihnen ein Kindersparplan-Experte, wie Sie mit einer passenden Sparrate Startkapital zum 18. Geburtstag aufbauen.");
    const du = terminNutzenSatz({ source: KSP, formular: [], an: "du", person: expDu, video: true });
    expect(du).toBe("In einem kurzen Videotermin zeigt dir ein Kindersparplan-Experte, wie du mit einer passenden Sparrate Startkapital zum 18. Geburtstag aufbaust.");
    for (const t of [sie, du]) {
      expect(t).not.toMatch(/schutz|kostet|versicher/i);
      expect(t).not.toMatch(GEDANKENSTRICH);
    }
  });

  it("Vortags-Erinnerung (reminder {{4}}) übernimmt den Sparplan-Nebensatz statt „Schutz“", () => {
    const nutzen = terminNutzenSatz({ source: KSP, formular: [], an: "sie", person: expSie, video: true });
    expect(nutzenNebensatz("sie", nutzen)).toBe("wie Sie mit einer passenden Sparrate Startkapital zum 18. Geburtstag aufbauen.");
    const p = vortagV6Params("sie", { startsAt: new Date("2026-12-31T09:00:00Z"), beraterNom: expSie.nom, komplettcheck: false, nutzen });
    expect(p[2]).not.toMatch(/schutz/i);
  });

  it("andere Produkte bleiben unverändert", () => {
    expect(terminNutzenSatz({ source: null, formular: [], an: "sie", person: expSie, video: true })).toContain("was ein passender Schutz für Sie kostet");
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
    const t = terminVorschlagText({ an: "sie", source: KSP, formular: [], person: expSie, zeiten: ["heute um 19 Uhr", "morgen um 9 Uhr"], video: true, schriftlich: true });
    expect(t).toBe(
      "Gern auch schriftlich! Ihre Fragen zum Kindersparplan beantworte ich Ihnen gern hier im Chat. Ihr persönliches Angebot mit passender Sparrate rechnet ein Kindersparplan-Experte am besten in einem kurzen Videotermin mit Ihnen durch, ganz ohne Verpflichtung. Passt Ihnen heute um 19 Uhr oder morgen um 9 Uhr?",
    );
    const du = terminVorschlagText({ an: "du", source: KSP, formular: [], person: expDu, zeiten: ["heute um 19 Uhr", "morgen um 9 Uhr"], video: true, schriftlich: true });
    expect(du).toBe(
      "Gern auch schriftlich! Deine Fragen zum Kindersparplan beantworte ich dir gern hier im Chat. Dein persönliches Angebot mit passender Sparrate rechnet ein Kindersparplan-Experte am besten in einem kurzen Videotermin mit dir durch, ganz ohne Verpflichtung. Passt dir heute um 19 Uhr oder morgen um 9 Uhr?",
    );
    for (const x of [t, du]) {
      expect(x).not.toMatch(/schutz|kostet/i);
      expect(x).not.toMatch(GEDANKENSTRICH);
    }
  });

  it("eine Antwort des Assistenten auf eine Frage ersetzt das Angebot, Fragen im Chat zu beantworten", () => {
    const t = kspSchriftlichText("sie", expSie, { antwort: "Die Sparrate können Sie jederzeit anpassen." });
    expect(t).toBe("Gern auch schriftlich! Die Sparrate können Sie jederzeit anpassen. Ihr persönliches Angebot mit passender Sparrate rechnet ein Kindersparplan-Experte am besten in einem kurzen Videotermin mit Ihnen durch, ganz ohne Verpflichtung.");
  });

  it("Mitentscheider-Satz folgt nach der Zeitfrage", () => {
    const t = terminVorschlagText({ an: "sie", source: KSP, formular: [], person: expSie, zeiten: ["heute um 19 Uhr", "morgen um 9 Uhr"], video: true, schriftlich: true, partnerSatz: mitentscheiderVorschlagSatz("sie", "andere") });
    expect(t.endsWith("Passt Ihnen heute um 19 Uhr oder morgen um 9 Uhr? Wählen Sie gern eine Zeit, zu der alle dabei sein können, die mitentscheiden.")).toBe(true);
  });

  it("beim zweiten Vorschlag (erneut) wie bisher ohne Einleitung", () => {
    const t = terminVorschlagText({ an: "sie", source: KSP, formular: [], person: expSie, zeiten: ["Freitag, 01.01. um 10 Uhr", "Samstag, 02.01. um 10 Uhr"], video: true, schriftlich: true, erneut: true });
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

describe("Kindersparplan-Experte statt Personenname", () => {
  const names = { firm: "Valtureon", advisor: "Valtureon", kurz: "Valtureon", vermittler: wer };

  it("richtig gebeugt, in Du und Sie gleich, „KI-Assistent von“ mit der Firma", () => {
    for (const p of [expSie, expDu]) {
      expect(p).toEqual({ nom: "ein Kindersparplan-Experte", dat: "einem Kindersparplan-Experten", akk: "einen Kindersparplan-Experten", experte: true, von: "Valtureon" });
      expect(assistentVon(p)).toBe("Valtureon");
    }
    // ohne Kindersparplan wie bisher
    const herr = vermittlerName("sie", { name: "Dennis Wendt", anrede: "Herr", fallback: "Valtureon" });
    expect(herr).toEqual({ nom: "Herr Wendt", dat: "Herrn Wendt" });
    expect(assistentVon(herr)).toBe("Herrn Wendt");
  });

  it("Bestätigung: am Satzanfang groß, nach der Begrüßung mit Komma klein", () => {
    const t = bestaetigungV8Text("sie", { beraterNom: expSie.nom, startsAt: new Date("2026-12-31T09:00:00Z"), dauerMin: 30 });
    expect(expertenSatzanfang(t)).toMatch(/^Ein Kindersparplan-Experte hält sich .+, 30 Minuten nur für Sie frei\. Können Sie den Termin sicher wahrnehmen\?$/);
    // Freigegebene Meta-Vorlage v8: „Guten Tag {{1}}, [BeraterNom] hält sich …“
    const vorlage = `Guten Tag Frau Becker, ${fillNames(TEMPLATE_BODY.booking_confirmation.sie, names, "sie")}`;
    expect(expertenSatzanfang(vorlage)).toBe("Guten Tag Frau Becker, ein Kindersparplan-Experte hält sich {{2}}, {{3}} Minuten nur für Sie frei. Können Sie den Termin sicher wahrnehmen?");
    expect(beraterWerte(names, "sie")).toMatchObject({ nom: "ein Kindersparplan-Experte", dat: "einem Kindersparplan-Experten" });
    expect(expertenSatzanfang(`Danke! ${vorbereitungFrageSatz("sie", expSie.nom, true)}`)).toBe(
      "Danke! Damit ein Kindersparplan-Experte im Termin schon konkrete Zahlen für Sie hat: Haben Sie eine Minute für 3 kurze Fragen?",
    );
    expect(expertenSatzanfang("Gern. *ein Kindersparplan-Experte meldet sich.*")).toBe("Gern. *Ein Kindersparplan-Experte meldet sich.*");
  });

  it("Dativ und Akkusativ in Erinnerung, Nachfrage und Abschluss", () => {
    expect(terminNachfassText("sie", expSie, ["heute um 19 Uhr", "morgen um 9 Uhr"])).toContain("mit einem Kindersparplan-Experten?");
    expect(abschlussEinleitung("sie", expSie, "komplett_nein")).toBe("Alles klar, damit ist alles Wichtige für einen Kindersparplan-Experten notiert.");
    expect(abschlussEinleitung("du", expDu, "ohne_antwort")).toBe("Damit ist alles Wichtige für einen Kindersparplan-Experten notiert.");
  });

  it("Erstanschreiben und Erstinformation nennen keine Person", () => {
    const kopf = erstanschreibenKopf({ an: "sie", kontakt: { fullName: "Anna Becker", lastName: "Becker", salutation: "Frau" }, name: "Valtureon", vermittler: expSie.dat, source: KSP, herkunft: "nachricht" });
    expect(kopf).toContain("Hier schreibt der digitale KI-Assistent von Valtureon.");
    expect(kopf).not.toMatch(/Experte/);
    expect(erstinfoZeile(expSie.dat, "https://x.de/erstinformation/abc")).toBe("Unsere Erstinformation als Versicherungsvermittler: https://x.de/erstinformation/abc");
    expect(erstinfoBezug(expSie.dat)).toBe("unsere Erstinformation als Versicherungsvermittler");
    expect(erstinfoBezug("Herrn Gritz")).toBe("die Erstinformation zu Herrn Gritz als Versicherungsvermittler");
    expect(istExperte("Herrn Gritz")).toBe(false);
    expect(humanHandoverReply("sie", { firm: "Valtureon", advisor: "Valtureon", person: expSie })).toBe(
      "Ich bin der digitale KI-Assistent von Valtureon, kein Mensch. Ich habe einem Kindersparplan-Experten Bescheid gegeben, er meldet sich persönlich bei Ihnen.",
    );
  });

  it("Regel für den Assistenten: kein Name, alle Fälle", () => {
    const r = nennungsRegel("sie", expSie, "Valtureon");
    expect(r).toContain("keinen Personennamen");
    expect(r).toContain("„ein Kindersparplan-Experte“");
    expect(r).toContain("„einem Kindersparplan-Experten“");
    expect(r).toContain("„einen Kindersparplan-Experten“");
    expect(r).not.toMatch(/Wendt|Gritz|Herr /);
  });
});
