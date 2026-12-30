// Kindersparplan-Quiz (Ole, 30.12.2026: „einige Felder, die im Funnel sind, tauchen noch nicht in der App unter dem Lead
// auf“): Jede Quiz-Antwort steht in der Lead-Ansicht in der Gruppe, mit kurzer Bezeichnung ohne „(KSP)“.
import { describe, expect, it } from "vitest";
import { ALL_GROUP_KEYS, detectLeadKind, feldLabel, fieldGroupFor, fieldsFromLead } from "@/lib/lead-fields";
import { translatePerspective } from "@/lib/ppl/perspective";

const QUIZ = {
  p0s0_fuer_wen: "Für mein Kind",
  p1s0_alter: "1 bis 6 Jahre",
  q3_bisher: "Sparbuch",
  q5_18_geburtstag: "Führerschein",
  q7_geldgeschenke: "Ja, öfter",
  q8_sparbetrag: "50 bis 100 €",
  q9_wichtiger: "Sicherheit",
  q10_mehr_als_sparen: "Ja",
  q11_erfahrung: "Ein bisschen",
  q12_entscheider: "Oma oder Opa",
};

describe("Kindersparplan-Quiz in der Lead-Ansicht", () => {
  const { fields } = translatePerspective({ id: "x", values: { name: "Anna Muster", ...QUIZ } }, "kindersparplan");
  const formData = Object.entries(fields).map(([label, value]) => ({ label, value }));

  it("jede Quiz-Antwort hat ein Feld in der Kindersparplan-Gruppe", () => {
    const group = fieldGroupFor("kindersparplan");
    const keys = new Set(group.map((f) => f.key));
    for (const label of Object.keys(fields).filter((k) => k.endsWith("(KSP)") || k === "Wer entscheidet mit?")) expect(keys.has(label)).toBe(true);
    for (const f of group) expect(f.label).not.toContain("(KSP)");
  });

  it("kurze Bezeichnungen in Quiz-Reihenfolge", () => {
    const lead = { name: "Anna Muster", phone: null, email: null, status: null, source: "Kindersparplan", formData };
    const f = fieldsFromLead(lead);
    const gezeigt = fieldGroupFor(detectLeadKind(lead.source, f)).filter((d) => f[d.key]).map((d) => d.label);
    expect(gezeigt).toEqual(["Für wen", "Alter des Kindes", "Bisher", "18. Geburtstag", "Geldgeschenke", "Sparrate pro Monat", "Wichtiger", "Extras", "Erfahrung", "Mitentscheider"]);
  });

  it("erkennt Kindersparplan auch ohne Produktnamen an jedem (KSP)-Feld", () => {
    expect(detectLeadKind(null, { "Für wen sparen (KSP)": "Für mein Kind" })).toBe("kindersparplan");
  });

  it("ältere Leads mit früheren Bezeichnungen bleiben zugeordnet", () => {
    const f = fieldsFromLead({ name: null, phone: null, email: null, status: null, source: "Kindersparplan", formData: [{ label: "Monatliche Sparrate", value: "100 €" }] });
    expect(f["Monatliche Sparrate (KSP)"]).toBe("100 €");
  });

  it("feldLabel für Listen aus Lead.formData", () => {
    expect(feldLabel("Für wen sparen (KSP)")).toBe("Für wen");
    expect(feldLabel("Wer entscheidet mit?")).toBe("Mitentscheider");
    expect(feldLabel("Unbekannt")).toBe("Unbekannt");
    expect(ALL_GROUP_KEYS).toContain("Mehr als sparen (KSP)");
  });
});
