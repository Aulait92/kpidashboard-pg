// „Mit KI füllen“ (Ole, 01.12.2026): Thema aus dem Kurznamen, Prüfung der KI-Antwort, Übernahme ins Formular und der
// Ablauf mit nachgebildetem LLM, Creative-Generator und Meta (kein Netz, nichts wird bei Meta angelegt).
import { describe, expect, it, vi } from "vitest";
import type { MetaApi } from "@/lib/kampagnen/builder";
import type { MetaAnzeigeRoh } from "@/lib/kampagnen/anzeige-hinzufuegen";
import {
  formularAusVorschlag,
  istRegionalesTargeting,
  kanalBeschreibung,
  kiAnweisung,
  kiSchema,
  kiSystem,
  kiTextProblem,
  ohneOrt,
  ortsBegriffe,
  pruefeKiVorschlag,
  themaAusKurzname,
  KI_SCHEMA,
  KI_SYSTEM,
} from "@/lib/kampagnen/anzeige-ki";
import { KFZ_FOTO_MOTIVE, KFZ_SUCHEN } from "@/lib/kampagnen/anzeige-creative";
import { anzeigeKiVorschlag, type KiDeps } from "@/lib/kampagnen/anzeige-ki-server";
import { anzeigenAnlegen } from "@/lib/kampagnen/anzeige-hinzufuegen-server";
import type { LlmCall } from "@/lib/kampagnen/llm";

const KONTO = "837321052753778";
const KAMPAGNE = "52586477531009";

const gueltig = () => ({
  texte: [
    { winkel: "Ersparnis", haupttext: "Ihr Kfz-Beitrag ist gestiegen? Lassen Sie ihn kostenlos prüfen.\n\nFormular ausfüllen, wir melden uns.", ueberschrift: "Kfz-Beitrag gestiegen?", beschreibung: "Kostenlos prüfen" },
    { winkel: "Rechnung", haupttext: "Neue Beitragsrechnung bekommen? Wir schauen gemeinsam drauf.", ueberschrift: "Beitragsrechnung prüfen lassen", beschreibung: "" },
    { winkel: "Wechselfrist", haupttext: "Nach einer Beitragserhöhung gilt ein Sonderkündigungsrecht. Wir prüfen Ihre Möglichkeiten.", ueberschrift: "Sonderkündigung nutzen", beschreibung: "" },
    { winkel: "Persönlich", haupttext: "Persönlicher Vergleich mit Ihrem Berater.", ueberschrift: "Persönlich vergleichen", beschreibung: "Termin online buchen" },
  ],
  creatives: [
    { layout: "frage", titel: "Kfz-Beitrag gestiegen?", sprechblase: "Wir prüfen Ihre Rechnung kostenlos.", badge: "Jetzt prüfen", balken: "", blasen: [], suche: "car insurance bill", brief: "Person reading a letter at a kitchen table" },
    { layout: "balken", titel: "", sprechblase: "", badge: "", balken: "Kfz-Beitrag jetzt vergleichen lassen", blasen: [], suche: "car on road", brief: "Modern car on a country road" },
    { layout: "leo", titel: "Ihr Auto, gut versichert", sprechblase: "", badge: "", balken: "", blasen: ["Beitrag geprüft", "Persönlich beraten", "Online Termin"], suche: "advisor meeting", brief: "Advisor talking with client" },
  ],
});

// Kfz-Kampagnen: eigene Vorlagen (Ole, 01.12.2026)
const gueltigKfz = () => ({
  ...gueltig(),
  creatives: [
    { layout: "kfz-rechnung", titel: "Neue Kfz-Rechnung bekommen?", sprechblase: "Wir prüfen Ihren Beitrag persönlich.", badge: "Jetzt vergleichen", balken: "", blasen: [] as string[], suche: "woman reading letter at home" },
    { layout: "kfz-auto", titel: "Kfz-Beitrag gestiegen?", sprechblase: "Wir vergleichen Ihren Tarif.", badge: "Termin per WhatsApp", balken: "", blasen: [] as string[], suche: "woman driving car smiling" },
    { layout: "kfz-mix", titel: "Kfz-Check in 3 Schritten", sprechblase: "", badge: "", balken: "", blasen: ["Formular ausfüllen", "Termin per WhatsApp", "Tarif vergleichen lassen"], suche: "smiling man with smartphone" },
  ],
});

describe("Thema aus dem Kurznamen", () => {
  it("leitet ein lesbares Thema ab", () => {
    expect(themaAusKurzname("beitrag-gestiegen", "Kfz")).toBe("Kfz-Beitrag gestiegen, jetzt vergleichen");
    expect(themaAusKurzname("sonderkuendigung", "Kfz")).toBe("Kfz-Sonderkündigung, jetzt vergleichen");
    expect(themaAusKurzname("", "Kfz")).toBe("Kfz jetzt vergleichen");
    expect(themaAusKurzname("neu", "Hausrat")).toBe("Hausrat jetzt vergleichen");
    expect(themaAusKurzname("kfz-vergleich", "Kfz")).toBe("Kfz vergleich");
    expect(themaAusKurzname(null, null)).toBe("Jetzt vergleichen");
  });
});

describe("Prüfung der KI-Antwort", () => {
  it("nimmt eine gültige Antwort an; Nutzenleiste bei „frage“ leer", () => {
    const v = pruefeKiVorschlag(gueltig());
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.value.texte).toHaveLength(4);
    expect(v.value.creatives.map((c) => c.layout)).toEqual(["frage", "balken", "leo"]);
    expect(v.value.creatives[0].texte).toEqual({ titel: "Kfz-Beitrag gestiegen?", sprechblase: "Wir prüfen Ihre Rechnung kostenlos.", badge: "Jetzt prüfen", nutzen: [] });
    expect(v.value.creatives[2].texte.blasen).toHaveLength(3);
  });

  it("verlangt genau 4 Texte und 3 Creatives, je Layout eines", () => {
    const x = gueltig();
    x.texte.pop();
    x.creatives[2] = { ...x.creatives[1] };
    const v = pruefeKiVorschlag(x);
    expect(v.ok).toBe(false);
    if (v.ok) return;
    expect(v.errors.join("\n")).toMatch(/Genau 4 Texte/);
    expect(v.errors.join("\n")).toMatch(/Jedes Layout/);
  });

  it("Längen: Überschrift höchstens 40, Haupttext höchstens 600 Zeichen", () => {
    const x = gueltig();
    x.texte[0].ueberschrift = "Ü".repeat(41);
    x.texte[1].haupttext = "a".repeat(601);
    const v = pruefeKiVorschlag(x);
    expect(v.ok).toBe(false);
    if (v.ok) return;
    expect(v.errors.some((e) => /Text 1: Überschrift 41 Zeichen/.test(e))).toBe(true);
    expect(v.errors.some((e) => /Text 2: Haupttext 601 Zeichen/.test(e))).toBe(true);
  });

  it("keine Gedankenstriche, keine Garantie, keine Preise, keine persönlichen Merkmale", () => {
    expect(kiTextProblem("Jetzt prüfen – kostenlos", "x")).toMatch(/Gedankenstrich/);
    expect(kiTextProblem("Mit Garantie günstiger", "x")).toMatch(/Garantie/);
    expect(kiTextProblem("Bis zu 300 € sparen", "x")).toMatch(/Betrag|Preis/);
    expect(kiTextProblem("20 % weniger zahlen", "x")).toMatch(/Prozent/);
    expect(kiTextProblem("Sind Sie verschuldet?", "x")).toMatch(/persönliches Merkmal/);
    expect(kiTextProblem("Kfz-Beitrag gestiegen? Am besten jetzt vergleichen.", "x")).toBeNull();
    const x = gueltig();
    x.texte[2].haupttext = "Garantiert günstiger";
    x.creatives[1].balken = "Jetzt 100 Euro sparen";
    const v = pruefeKiVorschlag(x);
    expect(v.ok).toBe(false);
  });

  it("Schema: alle Felder Pflicht, ohne Zusatzfelder", () => {
    expect(KI_SCHEMA.properties.creatives.items.required).toContain("suche");
    expect(KI_SCHEMA.additionalProperties).toBe(false);
  });

  it("Kfz: Prompt und Schema bieten nur die Kfz-Vorlagen an, Tier bleibt unverändert", () => {
    expect(kiSchema(true).properties.creatives.items.properties.layout.enum).toEqual(["kfz-rechnung", "kfz-auto", "kfz-mix"]);
    expect(KI_SCHEMA.properties.creatives.items.properties.layout.enum).toEqual(["frage", "balken", "leo"]);
    const kfz = kiSystem(true);
    expect(kfz).toMatch(/Reihenfolge: kfz-rechnung, kfz-auto, kfz-mix/);
    // Fotos nur aus der festen Liste, kein freier Suchbegriff oder Bild-Brief
    expect(kfz).toMatch(/„woman driving car smiling“/);
    expect(kfz).not.toMatch(/car highway|car dashboard|modern car parking/);
    expect(kfz).toMatch(/höchstens 6 Wörter/);
    expect(kfz).toMatch(/Kein Ort/);
    const items = kiSchema(true).properties.creatives.items;
    expect((items.properties.suche as { enum?: string[] }).enum).toEqual(KFZ_SUCHEN);
    expect(items.required).not.toContain("brief");
    expect("brief" in items.properties).toBe(false);
    expect(KI_SCHEMA.properties.creatives.items.required).toContain("brief");
    expect(kfz).not.toMatch(/\bleo\b|frage, balken/);
    expect(KI_SYSTEM).toBe(kiSystem(false));
    expect(KI_SYSTEM).toMatch(/Reihenfolge: frage, balken, leo/);
    expect(KI_SYSTEM).not.toMatch(/kfz-/);
  });

  it("Kfz: Prüfung mit Kfz-Layouts, Längen wie in der Vorlage, genau 3 Punkte", () => {
    const v = pruefeKiVorschlag(gueltigKfz(), true);
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.value.creatives.map((c) => c.layout)).toEqual(["kfz-rechnung", "kfz-auto", "kfz-mix"]);
      expect(v.value.creatives[0].texte).toEqual({ titel: "Neue Kfz-Rechnung bekommen?", sprechblase: "Wir prüfen Ihren Beitrag persönlich.", badge: "Jetzt vergleichen" });
      // Bild-Brief kommt aus der festen Liste, nicht vom Modell
      expect(v.value.creatives[1]).toMatchObject({ suche: "woman driving car smiling", brief: KFZ_FOTO_MOTIVE["kfz-auto"][0].brief });
    }
    // Tier-Layouts in einer Kfz-Antwort und umgekehrt: abgelehnt
    expect(pruefeKiVorschlag(gueltig(), true).ok).toBe(false);
    expect(pruefeKiVorschlag(gueltigKfz(), false).ok).toBe(false);
    const x = gueltigKfz();
    x.creatives[1].badge = "Jetzt Termin per WhatsApp!";
    x.creatives[2].blasen = ["Eins", "Zwei", "Drei", "Vier"];
    const f = pruefeKiVorschlag(x, true);
    expect(f.ok).toBe(false);
    if (f.ok) return;
    expect(f.errors.join("\n")).toMatch(/badge 26 Zeichen, höchstens 22/);
    expect(f.errors.join("\n")).toMatch(/genau 3 Blasen/);
  });

  it("Kfz: Aufhänger höchstens 6 Wörter, Foto-Motiv nur aus der Liste des Layouts", () => {
    const x = gueltigKfz();
    x.creatives[0].titel = "Ja, ist das so ok für Sie?";
    x.creatives[1].suche = "car highway"; // erster Lauf: Autobahn von oben
    x.creatives[2].suche = "woman driving car smiling"; // Motiv eines anderen Layouts
    const f = pruefeKiVorschlag(x, true);
    expect(f.ok).toBe(false);
    if (f.ok) return;
    const alle = f.errors.join("\n");
    expect(alle).toMatch(/titel 7 Wörter, höchstens 6/);
    expect(alle).toMatch(/suche „car highway“ nicht erlaubt/);
    expect(alle).toMatch(/Creative 3 \(kfz-mix\): suche „woman driving car smiling“ nicht erlaubt/);
  });

  it("bundesweit: kein Ort, kein „vor Ort“ (Ole, 01.12.2026: „persönlich in Buchholz“)", () => {
    const orte = ortsBegriffe("21244 Buchholz in der Nordheide");
    expect(orte).toEqual(["21244", "Buchholz", "Nordheide"]);
    expect(ortsBegriffe(null, "")).toEqual([]);
    const opt = { bundesweit: true, orte };
    expect(kiTextProblem("Persönlich in Buchholz für Sie da.", "x", opt)).toMatch(/Ortsangabe „Buchholz“/);
    expect(kiTextProblem("Ihr Berater aus der Nordheide", "x", opt)).toMatch(/Ortsangabe „Nordheide“/);
    expect(kiTextProblem("Persönlich vor Ort beraten", "x", opt)).toMatch(/Ortsbezug/);
    expect(kiTextProblem("Agentur in Ihrer Nähe", "x", opt)).toMatch(/Ortsbezug/);
    expect(kiTextProblem("Buchholzer Straße", "x", opt)).toBeNull(); // nur ganze Wörter
    expect(kiTextProblem("Persönlich beraten, Termin per WhatsApp.", "x", opt)).toBeNull();
    // ohne Optionen (alte Aufrufe) und regional: erlaubt
    expect(kiTextProblem("Persönlich in Buchholz für Sie da.", "x")).toBeNull();
    const x = gueltigKfz();
    x.creatives[1].sprechblase = "Persönlich in Buchholz für Sie da.";
    x.texte[3].haupttext = "Ihr Berater vor Ort in Buchholz.";
    const f = pruefeKiVorschlag(x, true, opt);
    expect(f.ok).toBe(false);
    if (!f.ok) expect(f.errors.filter((e) => /Ortsangabe|Ortsbezug/.test(e))).toHaveLength(2);
    expect(pruefeKiVorschlag(x, true).ok).toBe(true);
    expect(ohneOrt("Persönlich in Buchholz für Sie da.", orte)).toBe("Persönlich für Sie da.");
  });

  it("Ort in der Anweisung nur bei regionaler Kampagne", () => {
    const basis = {
      kunde: "Allianz Agentur Buchholz",
      vermittler: "Henrik Lohmann",
      vermittlerTyp: "vertreter" as const,
      versicherer: "Allianz",
      ort: "21244 Buchholz",
      produkt: "Kfz",
      thema: "Kfz-Beitrag gestiegen",
      kanal: null,
      vorlage: { haupttext: "Persönlich in Buchholz für Sie da.", ueberschrift: "Kfz prüfen", beschreibung: "" },
      besonderheiten: "Büro in Buchholz, Termine auch per Video",
    };
    const bundesweit = kiAnweisung(basis);
    expect(bundesweit).not.toMatch(/Buchholz|21244/);
    expect(bundesweit).toMatch(/Gebiet: bundesweit/);
    expect(bundesweit).toMatch(/Termine auch per Video/);
    const regional = kiAnweisung({ ...basis, regional: true });
    expect(regional).toMatch(/Ort: 21244 Buchholz \(regionale Kampagne\)/);
    expect(regional).toMatch(/Persönlich in Buchholz/);
    expect(istRegionalesTargeting({ geo_locations: { countries: ["DE"] } })).toBe(false);
    expect(istRegionalesTargeting({ geo_locations: { cities: [{ key: "123", radius: 25 }] } })).toBe(true);
    expect(istRegionalesTargeting({ geo_locations: { zips: [{ key: "DE:21244" }] } })).toBe(true);
    expect(istRegionalesTargeting({ geo_locations: { custom_locations: [{ latitude: 53, longitude: 9.8, radius: 20 }] } })).toBe(true);
    expect(istRegionalesTargeting(undefined)).toBe(false);
  });
});

describe("Übernahme ins Formular", () => {
  it("Texte 1 bis 4 und Bilder als url:-Referenz, höchstens 3", () => {
    const v = pruefeKiVorschlag(gueltig());
    if (!v.ok) throw new Error("ungültig");
    const f = formularAusVorschlag(v.value, [
      { url: "https://r2.example/a.jpg", layout: "frage" },
      { url: "http://unsicher.example/b.jpg", layout: "balken" },
      { url: "https://r2.example/c.jpg", layout: "leo" },
    ]);
    expect(f.texte).toHaveLength(4);
    expect(f.texte[0]).toEqual({ haupttext: v.value.texte[0].haupttext, ueberschrift: "Kfz-Beitrag gestiegen?", beschreibung: "Kostenlos prüfen" });
    expect(f.bilder.map((b) => b.ref)).toEqual(["url:https://r2.example/a.jpg", "url:https://r2.example/c.jpg"]);
    expect(f.bilder[0].thumbnail).toBe("https://r2.example/a.jpg");
  });

  it("Lead-Weg aus dem Kontext", () => {
    expect(kanalBeschreibung({ needsBooking: true, bookingUrl: "https://x/book/a" })).toMatch(/WhatsApp.*online buchbar/);
    expect(kanalBeschreibung({ needsBooking: false })).toMatch(/persönlich/);
  });
});

// ─── Ablauf mit nachgebildetem LLM, Creative und Meta ─────────────────

const vorlageRoh: MetaAnzeigeRoh = {
  id: "ad1",
  name: "PG | Kfz | 2026-11-21 | beitrag-gestiegen | whatsapp",
  adset_id: "set1",
  campaign_id: KAMPAGNE,
  account_id: KONTO,
  status: "ACTIVE",
  creative: {
    id: "cr1",
    object_story_spec: {
      page_id: "page1",
      link_data: { link: "http://fb.me/", message: "Ihr Kfz-Beitrag ist gestiegen?", name: "Jetzt vergleichen", image_hash: "abcdef0123456789abcdef0123456789", call_to_action: { type: "SIGN_UP", value: { lead_gen_form_id: "form1" } } },
    },
  },
};

function fakeMeta() {
  const posts: { path: string; body: Record<string, unknown> }[] = [];
  let n = 0;
  const meta: MetaApi = {
    async get<T>(path: string, params: Record<string, string> = {}) {
      if (path === "ad1") return vorlageRoh as T;
      if (params.fields === "preview_shareable_link") return { preview_shareable_link: "https://fb.me/vorschau" } as T;
      throw new Error(`unerwartetes GET ${path}`);
    },
    async post<T>(path: string, body: Record<string, unknown>) {
      posts.push({ path, body });
      if (path.endsWith("/adimages")) return { images: { x: { hash: "fedcba9876543210fedcba9876543210" } } } as T;
      n += 1;
      return { id: `${path.endsWith("/adcreatives") ? "cr" : "ad"}${n}` } as T;
    },
    async del() {
      throw new Error("nie");
    },
  };
  return { meta, posts };
}

const kontext: KiDeps["kontext"] = async () => ({ kunde: "Agentur Muster", vermittler: "Max Muster", vermittlerTyp: "makler", versicherer: null, ort: "12345 Musterstadt", kanal: "Rückmeldung per WhatsApp", besonderheiten: null });

describe("anzeigeKiVorschlag (nachgebildet)", () => {
  it("füllt 4 Texte und 3 Bilder, schreibt nichts bei Meta, zweiter Versuch nach ungültiger Antwort", async () => {
    const schlecht: { texte: ReturnType<typeof gueltig>["texte"]; creatives: unknown[] } = gueltig();
    schlecht.texte[0].ueberschrift = "Mit Garantie zum besten Beitrag überhaupt";
    schlecht.creatives = gueltigKfz().creatives;
    const antworten = [JSON.stringify(schlecht), JSON.stringify(gueltigKfz())];
    const anfragen: string[] = [];
    const systeme: string[] = [];
    const llm: LlmCall = vi.fn(async (req) => {
      anfragen.push(req.user);
      systeme.push(req.system);
      return { text: antworten.shift()!, usage: { tokensIn: 1000, tokensOut: 500, costCents: 2 } };
    });
    const creative = vi.fn<KiDeps["creative"]>(async (_c, w) => ({ layout: w.layout, url: `https://r2.example/${w.layout}.jpg`, foto: { quelle: "pexels", lizenz: "Pexels" } }));
    const { meta, posts } = fakeMeta();
    const r = await anzeigeKiVorschlag(meta, { customerId: "c1", adAccountId: KONTO, campaignId: KAMPAGNE, vorlageAdId: "ad1", thema: "" }, { llm, creative, kontext });
    expect(r.thema).toBe("Kfz-Beitrag gestiegen, jetzt vergleichen");
    expect(anfragen[0]).toMatch(/THEMA DER NEUEN ANZEIGEN: Kfz-Beitrag gestiegen, jetzt vergleichen/);
    expect(anfragen[0]).toMatch(/Rückmeldung per WhatsApp/);
    expect(anfragen[1]).toMatch(/ungültig/);
    expect(r.usage).toEqual({ tokensIn: 2000, tokensOut: 1000, costCents: 4 });
    expect(r.texte).toHaveLength(4);
    expect(systeme[0]).toMatch(/kfz-rechnung, kfz-auto, kfz-mix/);
    expect(r.bilder.map((b) => b.ref)).toEqual(["url:https://r2.example/kfz-rechnung.jpg", "url:https://r2.example/kfz-auto.jpg", "url:https://r2.example/kfz-mix.jpg"]);
    expect(creative).toHaveBeenCalledTimes(3);
    // Kfz: kurzer Absender (Vermittler als Person), Foto-Motiv mit Bild-Brief aus der festen Liste
    expect(creative.mock.calls[0][1]).toMatchObject({
      layout: "kfz-rechnung",
      marke: "Max Muster",
      foto: { suche: "woman reading letter at home", brief: KFZ_FOTO_MOTIVE["kfz-rechnung"][0].brief },
      texte: { titel: "Neue Kfz-Rechnung bekommen?", badge: "Jetzt vergleichen" },
    });
    expect(creative.mock.calls[2][1]).toMatchObject({ layout: "kfz-mix", texte: { blasen: ["Formular ausfüllen", "Termin per WhatsApp", "Tarif vergleichen lassen"] } });
    // Targeting der Vorlage nicht lesbar: bundesweit, ohne Ort in der Anweisung
    expect(anfragen[0]).toMatch(/Gebiet: bundesweit/);
    expect(anfragen[0]).not.toMatch(/Musterstadt|12345/);
    expect(r.fehler).toEqual([]);
    expect(posts).toEqual([]);
  });

  it("andere Produkte (Tier): weiter frage, balken, leo ohne Marke", async () => {
    const tierRoh: MetaAnzeigeRoh = { ...vorlageRoh, name: "PG | Tier | 2026-11-21 | tierarztkosten | whatsapp" };
    const systeme: string[] = [];
    const llm: LlmCall = async (req) => (systeme.push(req.system), { text: JSON.stringify(gueltig()), usage: { tokensIn: 1, tokensOut: 1, costCents: 0 } });
    const creative = vi.fn<KiDeps["creative"]>(async (_c, w) => ({ layout: w.layout, url: `https://r2.example/${w.layout}.jpg`, foto: { quelle: "pexels", lizenz: "Pexels" } }));
    const { meta } = fakeMeta();
    const tierMeta: MetaApi = { ...meta, get: async <T,>(path: string, params?: Record<string, string>) => (path === "ad1" ? (tierRoh as T) : meta.get<T>(path, params)) };
    const r = await anzeigeKiVorschlag(tierMeta, { customerId: "c1", adAccountId: KONTO, campaignId: KAMPAGNE, vorlageAdId: "ad1" }, { llm, creative, kontext });
    expect(systeme[0]).toBe(KI_SYSTEM);
    expect(r.bilder.map((b) => b.ref)).toEqual(["url:https://r2.example/frage.jpg", "url:https://r2.example/balken.jpg", "url:https://r2.example/leo.jpg"]);
    expect(creative.mock.calls[0][1]).toMatchObject({ layout: "frage", foto: { suche: "car insurance bill" }, texte: { titel: "Kfz-Beitrag gestiegen?", nutzen: [] } });
    expect(creative.mock.calls.every(([, w]) => w.marke === undefined)).toBe(true);
  });

  it("regionale Vorlage (Städte im Targeting): Ort in der Anweisung, Ort im Text erlaubt; bundesweit abgelehnt", async () => {
    const mitOrt = gueltigKfz();
    mitOrt.creatives[1].sprechblase = "Persönlich in Musterstadt beraten.";
    const lauf = async (geo: Record<string, unknown>) => {
      const anfragen: string[] = [];
      const llm: LlmCall = async (req) => (anfragen.push(req.user), { text: JSON.stringify(mitOrt), usage: { tokensIn: 1, tokensOut: 1, costCents: 0 } });
      const creative: KiDeps["creative"] = async (_c, w) => ({ layout: w.layout, url: `https://r2.example/${w.layout}.jpg`, foto: { quelle: "pexels", lizenz: "Pexels" } });
      const { meta } = fakeMeta();
      const geoMeta: MetaApi = { ...meta, get: async <T,>(path: string, params?: Record<string, string>) => (path === "set1" ? ({ targeting: { geo_locations: geo } } as T) : meta.get<T>(path, params)) };
      const r = await anzeigeKiVorschlag(geoMeta, { customerId: "c1", adAccountId: KONTO, campaignId: KAMPAGNE, vorlageAdId: "ad1" }, { llm, creative, kontext }).catch((e: Error) => e);
      return { r, anfragen };
    };
    const regional = await lauf({ cities: [{ key: "1", radius: 25 }] });
    expect(regional.r).not.toBeInstanceOf(Error);
    expect(regional.anfragen[0]).toMatch(/Ort: 12345 Musterstadt \(regionale Kampagne\)/);
    const bundesweit = await lauf({ countries: ["DE"] });
    expect(bundesweit.r).toBeInstanceOf(Error);
    expect(bundesweit.anfragen[1]).toMatch(/Ortsangabe „Musterstadt“/);
  });

  it("ein fehlgeschlagenes Bild: Texte und übrige Bilder kommen trotzdem", async () => {
    const llm: LlmCall = async () => ({ text: JSON.stringify(gueltigKfz()), usage: { tokensIn: 1, tokensOut: 1, costCents: 0 } });
    const creative: KiDeps["creative"] = async (_c, w) => {
      if (w.layout === "kfz-auto") throw new Error("Kein Foto gefunden");
      return { layout: w.layout, url: `https://r2.example/${w.layout}.jpg`, foto: { quelle: "ki", lizenz: "KI" } };
    };
    const r = await anzeigeKiVorschlag(fakeMeta().meta, { customerId: "c1", adAccountId: KONTO, campaignId: KAMPAGNE, vorlageAdId: "ad1", thema: "Wechselfrist 30.11." }, { llm, creative, kontext });
    expect(r.thema).toBe("Wechselfrist 30.11.");
    expect(r.bilder).toHaveLength(2);
    expect(r.fehler[0]).toMatch(/Bild 2: Kein Foto/);
  });

  it("fremdes Werbekonto oder falsche Kampagne: kein KI-Aufruf", async () => {
    const llm = vi.fn<LlmCall>();
    const creative = vi.fn<KiDeps["creative"]>();
    await expect(anzeigeKiVorschlag(fakeMeta().meta, { customerId: "c1", adAccountId: "999", campaignId: KAMPAGNE, vorlageAdId: "ad1" }, { llm, creative, kontext })).rejects.toThrow(/Werbekonto/);
    await expect(anzeigeKiVorschlag(fakeMeta().meta, { customerId: "c1", adAccountId: KONTO, campaignId: "1", vorlageAdId: "ad1" }, { llm, creative, kontext })).rejects.toThrow(/Kampagne/);
    expect(llm).not.toHaveBeenCalled();
  });

  it("Anlegen mit KI-Bildern: Adresse wird per adimages zum Bild-Hash, alles PAUSED", async () => {
    const { meta, posts } = fakeMeta();
    const r = await anzeigenAnlegen(
      meta,
      { adAccountId: KONTO, campaignId: KAMPAGNE, vorlageAdId: "ad1", kurzname: "beitrag-gestiegen", texte: [{ haupttext: "T", ueberschrift: "Ü", beschreibung: "" }], bilder: ["url:https://r2.example/frage.jpg"], dateien: [] },
      async () => "https://r2.example/x.jpg",
    );
    expect(r.error).toBeUndefined();
    expect(posts.find((p) => p.path.endsWith("/adimages"))?.body).toEqual({ url: "https://r2.example/frage.jpg" });
    const cr = posts.find((p) => p.path.endsWith("/adcreatives"))?.body as { object_story_spec: { link_data: Record<string, unknown> } };
    expect(cr.object_story_spec.link_data.image_hash).toBe("fedcba9876543210fedcba9876543210");
    expect(cr.object_story_spec.link_data.picture).toBeUndefined();
    expect(posts.filter((p) => p.path.endsWith("/ads")).every((p) => p.body.status === "PAUSED")).toBe(true);
  });
});
