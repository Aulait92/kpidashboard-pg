// Eigenes Erstanschreiben für Kindersparplan-Leads (Ole, 28.12.2026: „ja eigenes bauen“). Leads aus dem Perspective-Quiz
// „Kindersparplan“ bekommen statt der allgemeinen Telefonatsfrage outreach_kindersparplan mit fester Terminfrage und den
// Knöpfen Heute/Morgen/Lieber schriftlich, Fassung b „Ihren Sparplan durchgehen“. Schon gebucht: ohne Terminfrage. Bis zur
// Freigabe bei Meta das bisherige allgemeine Erstanschreiben. Rein, ohne Datenbank.
import { describe, expect, it } from "vitest";
import {
  enthaeltErsteFrage,
  ERSTANSCHREIBEN_V10,
  erstanschreibenText,
  erstanschreibenZweck,
  ersteFrageKnoepfe,
  ersteFrageRegel,
  erstfrageKnopfWert,
  frageplan,
  istKindersparplanProdukt,
  outreachProdukt,
  v10FrageIn,
  v10Moeglich,
} from "@/lib/whatsapp/erstanschreiben";
import { CORE_PURPOSES, CUSTOMER_TITLES, KINDERSPARPLAN_PURPOSES, purposesFor } from "@/lib/whatsapp/template-plan";
import { OUTREACH_PURPOSES, outreachMaxVersion, rankOutreach, TEMPLATE_BODY, TEMPLATE_BODY_B, TEMPLATE_BUTTONS, TEMPLATE_HEADER, templateTextFor, type NoticePurpose } from "@/lib/whatsapp/templates";
import { knopfAktion } from "@/lib/whatsapp/knopf";
import { wartetAufFunnelBuchung } from "@/lib/whatsapp/outreach";
import { vermittlerName } from "@/lib/vermittler-nennung";
import { VORLAGEN_HYPOTHESE } from "@/lib/ab-hypothesen";

const QUIZ = [
  { label: "Für wen sparen (KSP)", value: "Für mein Enkelkind" },
  { label: "Monatliche Sparrate (KSP)", value: "50 bis 100 €" },
  { label: "Wer entscheidet mit?", value: "Ich entscheide allein" },
];
const HERR = vermittlerName("sie", { name: "Ole Kannapinn", anrede: "Herr", fallback: "Agentur" });
const kontakt = { fullName: "Erika Mustermann", salutation: "Frau" };
const text = (o: { an?: "sie" | "du"; variant?: "a" | "b"; gebucht?: boolean } = {}) =>
  erstanschreibenText({ an: o.an ?? "sie", kontakt, name: "Ole", vermittler: HERR.dat, vermittlerNom: HERR.nom, source: "Kindersparplan", formular: QUIZ, variant: o.variant, gebucht: o.gebucht });

describe("Kindersparplan: Zweck und Texte", () => {
  it("Kindersparplan-Leads bekommen den eigenen Zweck, andere Produkte bleiben unverändert", () => {
    expect(istKindersparplanProdukt("Kindersparplan")).toBe(true);
    expect(outreachProdukt("Kindersparplan")).toBeNull();
    expect(erstanschreibenZweck("Kindersparplan", QUIZ)).toBe("outreach_kindersparplan");
    expect(erstanschreibenZweck("TKV-Katze", [])).toBe("outreach_tkv");
    expect(erstanschreibenZweck("Sterbegeld", [])).toBe("outreach");
    expect(erstanschreibenZweck(null, [])).toBe("outreach");
  });

  it("Vorlagentexte a und b (Sie und Du), wie im Lernbuch eingetragen", () => {
    expect(templateTextFor("outreach_kindersparplan", "sie")).toBe("Hallo {{1}}, danke für Ihre Anfrage zum Kindersparplan! *Wann passt Ihnen ein kurzes Gespräch?*");
    expect(TEMPLATE_BODY.outreach_kindersparplan.du).toBe("danke für deine Anfrage zum Kindersparplan! *Wann passt dir ein kurzes Gespräch?*");
    expect(TEMPLATE_BODY_B.outreach_kindersparplan?.sie).toBe("danke für Ihre Anfrage zum Kindersparplan! *Wann gehen wir Ihren Sparplan kurz durch?*");
    expect(TEMPLATE_BODY_B.outreach_kindersparplan?.du).toBe("danke für deine Anfrage zum Kindersparplan! *Wann gehen wir deinen Sparplan kurz durch?*");
    // Keine Zahlen-, Rendite- oder Ergebnisversprechen
    for (const v of ["a", "b"] as const) for (const an of ["sie", "du"] as const) expect(ERSTANSCHREIBEN_V10.outreach_kindersparplan[v][an]).not.toMatch(/\d|%|€|rendite|mehr geld|garant|sicher/i);
    expect(TEMPLATE_BUTTONS.outreach_kindersparplan).toEqual(["Heute", "Morgen", "Lieber schriftlich"]);
    expect(TEMPLATE_HEADER.outreach_kindersparplan).toBe("DOCUMENT");
    expect(VORLAGEN_HYPOTHESE.outreach_kindersparplan).toMatch(/Sparplan/);
  });

  it("Freitext im offenen Fenster: zugeteilte Fassung mit Knöpfen, Fußzeile wie v12", () => {
    expect(text()).toBe("Hallo Frau Mustermann, danke für Ihre Anfrage zum Kindersparplan! *Wann passt Ihnen ein kurzes Gespräch?*\n\n_Digitaler KI-Assistent_");
    expect(text({ variant: "b", an: "du" })).toBe("Hallo Erika, danke für deine Anfrage zum Kindersparplan! *Wann gehen wir deinen Sparplan kurz durch?*\n\n_Digitaler KI-Assistent_");
    expect(ersteFrageKnoepfe("Kindersparplan", QUIZ)).toEqual(["Heute", "Morgen", "Lieber schriftlich"]);
    for (const k of ERSTANSCHREIBEN_V10.outreach_kindersparplan.knoepfe) expect(knopfAktion("button", k, k), k).toBeNull();
  });

  it("Schon gebucht (Buchung im Funnel): Erstanschreiben ohne Terminfrage und ohne Knöpfe", () => {
    expect(v10Moeglich("Kindersparplan", QUIZ, { gebucht: true })).toBe(false);
    expect(v10Moeglich("Kindersparplan", QUIZ)).toBe(true);
    const t = text({ gebucht: true });
    expect(t).not.toMatch(/Wann passt|Gespräch\?|Telefonat|Sparplan kurz durch/);
    expect(t).toContain("Gibt es vorab noch etwas");
    expect(ersteFrageKnoepfe("Kindersparplan", QUIZ, { gebucht: true })).toEqual([]);
    // Warten auf die Buchung im Funnel gilt weiter für Quiz-Leads (outreach.ts)
    const createdAt = new Date("2026-12-28T10:00:00Z");
    expect(wartetAufFunnelBuchung({ source: "Kindersparplan", formData: QUIZ, createdAt, gebucht: false, now: createdAt.getTime() + 60_000 })).toBe(true);
  });
});

describe("Kindersparplan: Antwort und Assistent", () => {
  it("Feste Frage wird in a und b erkannt, nicht mit der allgemeinen Telefonatsfrage verwechselt", () => {
    expect(v10FrageIn(text(), "outreach_kindersparplan")).toMatchObject({ zweck: "outreach_kindersparplan", variant: "a", frage: "Wann passt Ihnen ein kurzes Gespräch?" });
    expect(v10FrageIn(text({ variant: "b" }))).toMatchObject({ zweck: "outreach_kindersparplan", variant: "b" });
    expect(v10FrageIn("Hallo, danke für Ihre Anfrage! *Wann passt Ihnen ein kurzes Telefonat?*")?.zweck).toBe("outreach");
    expect(enthaeltErsteFrage(text({ variant: "b" }), "Kindersparplan")).toBe(true);
    expect(enthaeltErsteFrage("Hallo, wie geht es?", "Kindersparplan")).toBe(false);
  });

  it("Knopf „Heute“ wird als Wunsch festgehalten, danach direkt der Terminvorschlag", () => {
    expect(erstfrageKnopfWert(text(), "Heute", "outreach_kindersparplan")).toEqual({ feld: "wunsch", wert: "Gespräch heute", frage: "Wann passt Ihnen ein kurzes Gespräch?", knopf: "Heute" });
    const plan = frageplan("Kindersparplan", QUIZ, { gesendet: text({ variant: "b" }) });
    expect(plan.gestellt?.key).toBe("telefonat");
    expect(plan.offen).toEqual([]);
    const regel = ersteFrageRegel("Kindersparplan", "Herr Kannapinn", { gesendet: text({ variant: "b" }), formular: QUIZ });
    expect(regel).toContain("„Wann gehen wir Ihren Sparplan kurz durch?“");
    expect(regel).toContain("„Heute“, „Morgen“, „Lieber schriftlich“");
    expect(regel).toMatch(/Quiz zum Kindersparplan liegen vor/);
    // Allgemeine Fassung unverändert
    expect(ersteFrageRegel(null, "Herr Kannapinn", { gesendet: "Hallo, danke für Ihre Anfrage! *Wann passt Ihnen ein kurzes Telefonat?*" })).toMatch(/frag in einem Satz, worum es genau geht/);
  });
});

describe("Kindersparplan: Einreichung bei Meta und Rückfall", () => {
  it("Nur Kunden mit Kindersparplan-Bezug bekommen die Vorlage eingereicht und angezeigt", () => {
    expect(CORE_PURPOSES).not.toContain("outreach_kindersparplan");
    expect(KINDERSPARPLAN_PURPOSES).toEqual(["outreach_kindersparplan"]);
    expect(purposesFor({ bestand: false })).not.toContain("outreach_kindersparplan");
    expect(purposesFor({ bestand: false, kindersparplan: true })).toContain("outreach_kindersparplan");
    expect(OUTREACH_PURPOSES).toContain("outreach_kindersparplan");
    expect(CUSTOMER_TITLES.outreach_kindersparplan.title).toBe("Erste Nachricht: Kindersparplan");
  });

  it("Bis zur Freigabe: das bisherige allgemeine Erstanschreiben (neueste Fassung), danach die eigene Vorlage", () => {
    const t = (name: string, purpose: NoticePurpose) => ({ name, purpose, body: "Hallo {{1}}, x", headerFormat: "DOCUMENT" });
    const max = outreachMaxVersion("outreach_kindersparplan", true);
    expect(max).toEqual({});
    const nur = [t("pg_outreach_v12_sie", "outreach")];
    const r = rankOutreach(nur, ["outreach_kindersparplan", "outreach"], "sie", kontakt, { pdf: "vollstaendig", maxVersion: max });
    expect(r && "tpl" in r ? [r.tpl.name, r.purpose] : r).toEqual(["pg_outreach_v12_sie", "outreach"]);
    const mit = [...nur, t("pg_outreach_kindersparplan_v12_sie", "outreach_kindersparplan")];
    const k = rankOutreach(mit, ["outreach_kindersparplan", "outreach"], "sie", kontakt, { pdf: "vollstaendig", maxVersion: max });
    expect(k && "tpl" in k ? k.tpl.name : k).toBe("pg_outreach_kindersparplan_v12_sie");
  });
});
