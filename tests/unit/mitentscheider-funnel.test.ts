// Mitentscheider aus dem Kindersparplan-Quiz (Ole, 28.12.2026): Funnel-Antwort „Wer entscheidet beim Geld fürs Kind
// mit?“ ersetzt die Partnerfrage des Assistenten, Bestätigung, Terminvorschlag und Erinnerungen sagen, dass der
// Mitentscheider dabei sein soll; das Erstanschreiben wartet kurz auf eine Buchung im Funnel.
import { describe, expect, it } from "vitest";
import {
  ENTSCHEIDUNG,
  mitentscheiderAusFormular,
  mitentscheiderAusWert,
  mitentscheiderBekannt,
  mitentscheiderSatz,
  mitentscheiderVorschlagSatz,
  partnerFrageNoetig,
} from "@/lib/whatsapp/gespraech";
import { dabeiDankText, vortagV6Params, vortagV6Text } from "@/lib/termin-strecke-texte";
import { translatePerspective } from "@/lib/ppl/perspective";
import { FUNNEL_BUCHUNG_WARTEN_MS, wartetAufFunnelBuchung } from "@/lib/whatsapp/outreach";
import { EXPERIMENTE } from "@/lib/experimente";

const ALLEIN = "Ich entscheide allein";
const PARTNER = "Mein Partner oder meine Partnerin entscheidet mit";
const ANDERE = "Oma, Opa oder jemand anderes entscheidet mit";
// Neue Antworten (Ole, 30.12.2026): konkret statt „Oma, Opa oder jemand anderes“
const PARTNER_NEU = "Mein Partner oder meine Partnerin";
const OMA_OPA = "Oma oder Opa";
const ELTERNTEIL = "Der andere Elternteil (getrennt lebend)";
const form = (v: string) => [
  { label: "Monatliche Sparrate (KSP)", value: "200 € im Monat" },
  { label: "Wer entscheidet mit?", value: v },
];

describe("Funnel-Antwort zum Mitentscheider", () => {
  it("erkennt die drei Antworten des Quiz", () => {
    expect(mitentscheiderAusFormular(form(ALLEIN))).toBe("allein");
    expect(mitentscheiderAusFormular(form(PARTNER))).toBe("partner");
    expect(mitentscheiderAusFormular(form(ANDERE))).toBe("andere");
    expect(mitentscheiderAusFormular([{ label: "Lebenssituation", value: "Mit Partner" }])).toBeNull();
  });

  it("erkennt die neuen, konkreten Antworten", () => {
    expect(mitentscheiderAusFormular(form(PARTNER_NEU))).toBe("partner");
    expect(mitentscheiderAusFormular(form(OMA_OPA))).toBe("grosseltern");
    expect(mitentscheiderAusFormular(form(ELTERNTEIL))).toBe("elternteil");
    expect(mitentscheiderBekannt(form(OMA_OPA))).toBe("grosseltern");
    expect(mitentscheiderBekannt(form(ELTERNTEIL))).toBe("elternteil");
    for (const v of [PARTNER_NEU, OMA_OPA, ELTERNTEIL]) expect(partnerFrageNoetig(form(v))).toBe(false);
    expect(mitentscheiderAusWert("mit meinem Ex-Partner")).toBe("elternteil");
    expect(mitentscheiderAusWert("meine Oma")).toBe("grosseltern");
  });

  it("gilt wie eine beantwortete Partnerfrage: der Assistent fragt nicht erneut", () => {
    for (const v of [ALLEIN, PARTNER, ANDERE]) expect(partnerFrageNoetig(form(v))).toBe(false);
    expect(partnerFrageNoetig([{ label: "Lebenssituation", value: "Mit Partner" }])).toBe(true);
  });

  it("Angabe aus dem Chat geht vor, sonst das Formular", () => {
    expect(mitentscheiderBekannt(form(PARTNER))).toBe("partner");
    expect(mitentscheiderBekannt(form(ANDERE))).toBe("andere");
    expect(mitentscheiderBekannt(form(ALLEIN))).toBeNull();
    expect(mitentscheiderBekannt(form(PARTNER), { entscheidung: ENTSCHEIDUNG.allein })).toBeNull();
    expect(mitentscheiderBekannt([], { entscheidung: ENTSCHEIDUNG.mit })).toBe("partner");
    expect(mitentscheiderAusWert("mit meiner Mutter")).toBe("andere");
    expect(mitentscheiderAusWert("ich gehe allein")).toBe("allein");
  });
});

describe("Texte an Leads", () => {
  const alle = (["du", "sie"] as const).flatMap((an) =>
    (["partner", "andere"] as const).flatMap((wer) => (["a", "b"] as const).flatMap((v) => [mitentscheiderSatz(an, wer, v), mitentscheiderVorschlagSatz(an, wer, v)])),
  );

  it("ohne Gedankenstriche, in beiden Ansprachen verschieden", () => {
    for (const t of alle) expect(t).not.toMatch(/[–—]/);
    expect(mitentscheiderSatz("sie", "partner")).toBe("Wichtig: Ihr Partner oder Ihre Partnerin sollte beim Termin mit dabei sein, damit Sie direkt gemeinsam entscheiden können.");
    expect(mitentscheiderSatz("du", "partner")).toBe("Wichtig: Dein Partner oder deine Partnerin sollte beim Termin mit dabei sein, damit ihr direkt gemeinsam entscheiden könnt.");
    expect(mitentscheiderSatz("sie", "andere")).toBe("Wichtig: Wer bei Ihnen mitentscheidet, sollte beim Termin mit dabei sein, damit Sie direkt gemeinsam entscheiden können.");
    expect(mitentscheiderVorschlagSatz("sie", "partner")).toBe("Wählen Sie gern eine Zeit, zu der Ihr Partner oder Ihre Partnerin auch dabei sein kann.");
  });

  it("nennt Oma oder Opa bzw. den anderen Elternteil konkret", () => {
    expect(mitentscheiderSatz("sie", "grosseltern")).toBe("Wichtig: Oma oder Opa sollten beim Termin mit dabei sein, damit Sie direkt gemeinsam entscheiden können.");
    expect(mitentscheiderSatz("du", "grosseltern")).toBe("Wichtig: Oma oder Opa sollten beim Termin mit dabei sein, damit ihr direkt gemeinsam entscheiden könnt.");
    expect(mitentscheiderSatz("sie", "elternteil")).toBe("Wichtig: Der andere Elternteil sollte beim Termin mit dabei sein, damit Sie direkt gemeinsam entscheiden können.");
    expect(mitentscheiderSatz("du", "elternteil")).toBe("Wichtig: Der andere Elternteil sollte beim Termin mit dabei sein, damit ihr direkt gemeinsam entscheiden könnt.");
    expect(mitentscheiderSatz("sie", "grosseltern", "b")).toBe("Tipp: Sind Oma oder Opa gleich mit dabei, entscheiden Sie direkt gemeinsam und brauchen keinen zweiten Termin.");
    expect(mitentscheiderSatz("sie", "elternteil", "b")).toBe("Tipp: Ist der andere Elternteil gleich mit dabei, entscheiden Sie direkt gemeinsam und brauchen keinen zweiten Termin.");
    expect(mitentscheiderVorschlagSatz("sie", "grosseltern")).toBe("Wählen Sie gern eine Zeit, zu der auch Oma oder Opa dabei sein können.");
    expect(mitentscheiderVorschlagSatz("du", "grosseltern")).toBe("Wähl gern eine Zeit, zu der auch Oma oder Opa dabei sein können.");
    expect(mitentscheiderVorschlagSatz("sie", "elternteil")).toBe("Wählen Sie gern eine Zeit, zu der auch der andere Elternteil dabei sein kann.");
    expect(mitentscheiderVorschlagSatz("sie", "elternteil", "b")).toBe("Wählen Sie gern eine Zeit, zu der auch der andere Elternteil dabei sein kann, dann brauchen Sie keinen zweiten Termin.");
  });

  it("Fassung b nennt den Nutzen (Splittest mitentscheider_hinweis)", () => {
    expect(mitentscheiderSatz("sie", "partner", "b")).toContain("keinen zweiten Termin");
    expect(EXPERIMENTE.mitentscheider_hinweis.ziel).toBe("erschienen");
  });

  it("nach „Ja, ich bin da“: Satz nach dem Dank, Frage bleibt am Schluss", () => {
    const startsAt = new Date("2026-12-30T10:00:00Z");
    const satz = mitentscheiderSatz("sie", "partner");
    const t = dabeiDankText("sie", { beraterNom: "Herr Schmidt", startsAt, now: new Date("2026-12-28T10:00:00Z"), fragenOffen: true, mitentscheider: satz });
    expect(t.startsWith(`Super, danke! ${satz} Damit Herr Schmidt`)).toBe(true);
    expect(t.endsWith("?")).toBe(true);
    expect(dabeiDankText("sie", { beraterNom: "Herr Schmidt", startsAt, now: new Date("2026-12-28T10:00:00Z"), fragenOffen: false })).toMatch(/^Super, danke! Dann bis/);
  });

  it("Vortag: Satz im freien Platzhalter {{4}} (keine neue Vorlage)", () => {
    const satz = mitentscheiderSatz("sie", "partner");
    const p = vortagV6Params("sie", { startsAt: new Date("2026-12-30T10:00:00Z"), beraterNom: "Herr Schmidt", komplettcheck: false, nutzen: "", zusatz: [null, satz] });
    expect(p[2]).toContain(satz);
    expect(p[2]).not.toContain("\n");
    expect(vortagV6Text("sie", "Guten Tag Frau Müller,", p)).toContain(satz);
  });
});

describe("Perspective-Quiz", () => {
  it("übernimmt die Mitentscheider-Frage und den vollen Namen", () => {
    const { fields } = translatePerspective(
      { id: "abc", values: { name: "Anna Muster", phone: "+491701234567", email: "a@b.de", q12_entscheider: PARTNER, q8_sparbetrag: "200 € im Monat" } },
      "kindersparplan",
    );
    expect(fields["Wer entscheidet mit?"]).toBe(PARTNER);
    expect(fields["Monatliche Sparrate (KSP)"]).toBe("200 € im Monat");
    expect(fields.Name).toBe("Anna Muster");
    expect(mitentscheiderAusFormular(Object.entries(fields).map(([label, value]) => ({ label, value })))).toBe("partner");
  });

  it("kein Feld „Name“, wenn Vor- und Nachname da sind", () => {
    const { fields } = translatePerspective({ profile: { firstName: "Anna", lastName: "Muster" }, values: { name: "Anna Muster" } }, "kindersparplan");
    expect(fields.Name).toBeUndefined();
  });
});

describe("Erstanschreiben wartet auf die Buchung im Funnel", () => {
  const now = Date.parse("2026-12-28T10:00:00Z");
  const quiz = { source: "Kindersparplan", formData: form(PARTNER), gebucht: false, now };
  it("wartet kurz nur beim Quiz und nur ohne Buchung", () => {
    expect(wartetAufFunnelBuchung({ ...quiz, createdAt: new Date(now - 60_000) })).toBe(true);
    expect(wartetAufFunnelBuchung({ ...quiz, createdAt: new Date(now - FUNNEL_BUCHUNG_WARTEN_MS) })).toBe(false);
    expect(wartetAufFunnelBuchung({ ...quiz, gebucht: true, createdAt: new Date(now - 60_000) })).toBe(false);
    expect(wartetAufFunnelBuchung({ ...quiz, formData: [], createdAt: new Date(now - 60_000) })).toBe(false);
    expect(wartetAufFunnelBuchung({ ...quiz, source: "Privatschutz", createdAt: new Date(now - 60_000) })).toBe(false);
  });
});
