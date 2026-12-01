import { describe, expect, it } from "vitest";
import { alterText, monatAus, spanneAusAlterText, tierAlter, tierAlterGrund } from "@/lib/ppl/tieralter";
import { rejectReason, type PoolLeadFacts, type SubscriptionRules } from "@/lib/ppl/rules";

const jetzt = new Date("2026-12-01T10:00:00Z");
const marco = { tierAlterBis: 4, tierAlterUeber: null };
const cl = { tierAlterBis: null, tierAlterUeber: 4 };

describe("Tieralter aus dem Formular", () => {
  it("Monat und Jahr (Perspective-Felder)", () => {
    expect(tierAlter({ "Geburtsmonat (Tier)": "Juni", "Geburtsjahr (Tier)": "2021" }, jetzt)).toMatchObject({ von: 5, bis: 5 });
    // Dezember 2022 am 01.12.2026: 3 oder (am 1.) schon 4 Jahre, beides „bis 4“
    expect(tierAlter({ "Geburtsmonat (Tier)": "Dezember", "Geburtsjahr (Tier)": "2022" }, jetzt)).toMatchObject({ von: 3, bis: 4 });
    // Geburtsmonat ist der laufende Monat: Geburtstag schon gewesen oder nicht → Spanne
    expect(tierAlter({ "Geburtsmonat (Tier)": "12", "Geburtsjahr (Tier)": "2021" }, jetzt)).toMatchObject({ von: 4, bis: 5 });
    expect(tierAlter({ "Geburtsmonat (Tier)": "November", "Geburtsjahr (Tier)": "2022" }, jetzt)).toMatchObject({ von: 4, bis: 4 });
  });
  it("nur Jahr, Datum, Freitext", () => {
    expect(tierAlter({ "Geburtsjahr (Tier)": "2020" }, jetzt)).toMatchObject({ von: 5, bis: 6 });
    expect(tierAlter({ "Geburtsdatum der Katze": "12.03.2021" }, jetzt)).toMatchObject({ von: 5, bis: 5 });
    expect(tierAlter({ "Wie alt ist Ihre Katze?": "3 Jahre" }, jetzt)).toMatchObject({ von: 3, bis: 3 });
    expect(tierAlter({ "Alter Ihrer Katze": "1-4 Jahre" }, jetzt)).toMatchObject({ von: 1, bis: 4 });
    expect(tierAlter({ "Alter Ihrer Katze": "über 4 Jahre" }, jetzt)).toMatchObject({ von: 5, bis: 99 });
    expect(tierAlter({ "Alter (Tier)": "unter 1 Jahr" }, jetzt)).toMatchObject({ von: 0, bis: 0 });
    expect(tierAlter({ "Geburtsjahr (Tier)": "2019 oder früher" }, jetzt)).toMatchObject({ bis: 99 });
    expect(tierAlter({ Tiername: "Minka", Rasse: "EKH" }, jetzt)).toBeNull();
    expect(tierAlter({ "Geburtsjahr (Tier)": "weiß nicht" }, jetzt)).toBeNull();
  });
  it("Felder mit Tier-Wort gehen vor allgemeinen (Geburtsdatum der Person)", () => {
    expect(tierAlter({ Geburtsdatum: "01.01.1980", "Geburtsjahr (Tier)": "2024" }, jetzt)).toMatchObject({ von: 1, bis: 2 });
  });
  it("Hilfen", () => {
    expect(monatAus("März")).toBe(3);
    expect(monatAus("Jun.")).toBe(6);
    expect(monatAus("13")).toBeNull();
    expect(spanneAusAlterText("8 Monate", "x")).toMatchObject({ von: 0, bis: 0 });
    expect(alterText({ von: 3, bis: 4, quelle: "" })).toBe("3 bis 4 Jahre");
    expect(alterText({ von: 5, bis: 99, quelle: "" })).toBe("mindestens 5 Jahre");
  });
});

describe("Filter je Bezug: Marco bis 4 Jahre, CL über 4 Jahre", () => {
  it("ordnet zu, ohne Annahme bei fehlender oder unklarer Angabe", () => {
    const jung = { "Geburtsmonat (Tier)": "Mai", "Geburtsjahr (Tier)": "2023" };
    const alt = { "Geburtsmonat (Tier)": "Mai", "Geburtsjahr (Tier)": "2019" };
    expect(tierAlterGrund(marco, jung, jetzt)).toBeNull();
    expect(tierAlterGrund(cl, jung, jetzt)).toBe("Tier zu jung");
    expect(tierAlterGrund(marco, alt, jetzt)).toBe("Tier zu alt");
    expect(tierAlterGrund(cl, alt, jetzt)).toBeNull();
    expect(tierAlterGrund(marco, {}, jetzt)).toBe("Alter fehlt");
    expect(tierAlterGrund(cl, {}, jetzt)).toBe("Alter fehlt");
    // nur Geburtsjahr 2022: 3 oder 4 Jahre → passt zu „bis 4“
    expect(tierAlterGrund(marco, { "Geburtsjahr (Tier)": "2022" }, jetzt)).toBeNull();
    // nur Geburtsjahr 2021: 4 oder 5 Jahre → unklar für beide
    expect(tierAlterGrund(marco, { "Geburtsjahr (Tier)": "2021" }, jetzt)).toBe("Alter unklar");
    expect(tierAlterGrund(cl, { "Geburtsjahr (Tier)": "2021" }, jetzt)).toBe("Alter unklar");
    expect(tierAlterGrund({ tierAlterBis: null, tierAlterUeber: null }, {}, jetzt)).toBeNull();
  });
  it("hängt in rejectReason", () => {
    const rules: SubscriptionRules = { plzRanges: null, acceptWeak: true, weakThreshold: null, acceptCivilServants: true, onlyWeak: false, scoreFloor: null, insurerInclude: [], insurerExclude: [], excludeRules: null, tierAlterBis: 4 };
    const facts = (answers: Record<string, string>): PoolLeadFacts => ({ plz: null, insurer: null, contribution: null, civilServant: false, smsVerified: false, score: null, answers });
    expect(rejectReason(rules, facts({ "Geburtsjahr (Tier)": "2018" }), jetzt)).toBe("Tier zu alt");
    expect(rejectReason(rules, facts({}), jetzt)).toBe("Alter fehlt");
    expect(rejectReason(rules, facts({ "Geburtsjahr (Tier)": "2024" }), jetzt)).toBeNull();
  });
});
