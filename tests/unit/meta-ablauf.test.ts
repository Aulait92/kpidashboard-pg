// „Meta-Konto freigeben“ geführt (Ole, 19.12.2026): Pfade je nach Ausgangslage, Wiedereinstieg, Speichern.
import { describe, expect, it } from "vitest";
import { asMetaTeil, leseMetaAblauf, META_TEXT, metaNachbarn, metaPfad, metaSpeichern, metaStart, type MetaAblauf } from "@/lib/meta-ablauf";

const speichern = (a: MetaAblauf, teil: string, wert: string | null = null) => {
  const r = metaSpeichern(a, teil, wert);
  if (!r.ok) throw new Error(r.error);
  return r.ablauf;
};

describe("metaPfad", () => {
  it("kürzester Weg: alles vorhanden, keine Anleitungen zum Anlegen", () => {
    const a: MetaAblauf = { konto: "ja", zweiFaktor: "ja", business: "ja", seite: "ja", werbekonto: "ja", datensatz: "ja", admins: "nein" };
    expect(metaPfad(a)).toEqual([
      "konto",
      "zweiFaktor",
      "business",
      "seite",
      "werbekonto",
      "datensatz",
      "partner-oeffnen",
      "partner-id",
      "partner-werbekonto",
      "partner-seite",
      "partner-datensatz",
      "admins",
      "eintragen",
    ]);
  });

  it("ohne alles: Konto, Sicherheit, Business, Seite, Werbekonto mit Zahlung und Datensatz anlegen, keine Admin-Frage", () => {
    const a: MetaAblauf = { konto: "nein", zweiFaktor: "nein", business: "nein", seite: "nein", werbekonto: "nein", datensatz: "nein" };
    const p = metaPfad(a);
    for (const t of ["konto-anlegen", "zweiFaktor-an", "business-anlegen", "seite-anlegen", "werbekonto-anlegen", "zahlung", "datensatz-anlegen"]) expect(p).toContain(t);
    expect(p).not.toContain("admins");
    expect(p).not.toContain("seite-verbinden");
    expect(p.at(-1)).toBe("eintragen");
  });

  it("neues Business-Konto mit vorhandener Seite: Seite ins Business-Konto holen", () => {
    expect(metaPfad({ business: "nein", seite: "ja" })).toContain("seite-verbinden");
    expect(metaPfad({ business: "ja", seite: "ja" })).not.toContain("seite-verbinden");
  });

  it("„Weiß nicht“: Nachsehen-Bildschirm, Zwei-Faktor-Anleitung, Admin-Hinweis", () => {
    const p = metaPfad({ zweiFaktor: "unklar", business: "unklar", werbekonto: "unklar", admins: "unklar" });
    expect(p).toContain("zweiFaktor-an");
    expect(p).toContain("business-pruefen");
    expect(p).toContain("werbekonto-pruefen");
    expect(p).toContain("admins-bestaetigen");
    expect(p).not.toContain("business-anlegen");
  });

  it("ohne Datensatz weiter: kein Datensatz bei der Partnerfreigabe", () => {
    expect(metaPfad({ datensatz: "spaeter" })).not.toContain("partner-datensatz");
    expect(metaPfad({ datensatz: "spaeter" })).toContain("datensatz-anlegen");
  });
});

describe("metaSpeichern und Wiedereinstieg", () => {
  it("startet bei der ersten Frage und geht nach jeder Antwort an die richtige Stelle", () => {
    let a: MetaAblauf = {};
    expect(metaStart(a)).toBe("konto");
    a = speichern(a, "konto", "nein");
    expect(metaStart(a)).toBe("konto-anlegen");
    expect(metaNachbarn(a, "konto").weiter).toBe("konto-anlegen");
    a = speichern(a, "konto-anlegen");
    expect(metaStart(a)).toBe("zweiFaktor");
    a = speichern(a, "zweiFaktor", "ja");
    expect(metaStart(a)).toBe("business");
  });

  it("Nachsehen beantwortet die Frage und bleibt im Pfad (stabiler Fortschritt)", () => {
    let a = speichern({}, "business", "unklar");
    expect(metaNachbarn(a, "business").weiter).toBe("business-pruefen");
    a = speichern(a, "business-pruefen", "nein");
    expect(a.business).toBe("nein");
    expect(metaPfad(a)).toContain("business-pruefen");
    expect(metaNachbarn(a, "business-pruefen").weiter).toBe("business-anlegen");
    // direkt neu beantwortet: Nachsehen fällt weg
    a = speichern(a, "business", "ja");
    expect(metaPfad(a)).not.toContain("business-pruefen");
  });

  it("Datensatz später: speichert und überspringt die Freigabe des Datensatzes", () => {
    let a = speichern({}, "datensatz", "nein");
    a = speichern(a, "datensatz-anlegen", "spaeter");
    expect(a.datensatz).toBe("spaeter");
    expect(metaNachbarn(a, "datensatz-anlegen").weiter).toBe("partner-oeffnen");
  });

  it("alles erledigt: Wiedereinstieg bei Eintragen und prüfen", () => {
    let a: MetaAblauf = {};
    for (let i = 0; i < 30; i++) {
      const t = metaStart(a);
      if (t === "eintragen") break;
      a = speichern(a, t, t in { konto: 1, zweiFaktor: 1, business: 1, seite: 1, werbekonto: 1, datensatz: 1, admins: 1 } ? (t === "admins" ? "nein" : "ja") : null);
    }
    expect(metaStart(a)).toBe("eintragen");
    expect(metaNachbarn(a, "eintragen")).toMatchObject({ nummer: 13, gesamt: 13, weiter: null, zurueck: "admins" });
  });

  it("lehnt Unbekanntes ab und liest nur gültige Werte", () => {
    expect(metaSpeichern({}, "gibtsnicht", null).ok).toBe(false);
    expect(metaSpeichern({}, "konto", "vielleicht").ok).toBe(false);
    expect(metaSpeichern({}, "business-pruefen", "unklar").ok).toBe(false);
    expect(leseMetaAblauf({ konto: "ja", seite: "x", erledigt: ["partner-id", "boese"] })).toEqual({ konto: "ja", erledigt: ["partner-id"] });
    expect(leseMetaAblauf(null)).toEqual({});
  });

  it("Teil aus der Adresse nur, wenn er auf dem Pfad liegt", () => {
    expect(asMetaTeil("partner-id", {})).toBe("partner-id");
    expect(asMetaTeil("konto-anlegen", { konto: "ja" })).toBeNull();
    expect(asMetaTeil("admins", { business: "nein" })).toBeNull();
  });
});

describe("Texte", () => {
  it("jeder Bildschirm hat einen Titel, keine Gedankenstriche", () => {
    for (const [k, v] of Object.entries(META_TEXT)) {
      expect(v.titel, k).toBeTruthy();
      expect(`${v.titel} ${v.satz ?? ""}`, k).not.toMatch(/[–—]/);
    }
  });
});
