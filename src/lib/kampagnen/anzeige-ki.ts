// „Mit KI füllen“ auf Anzeige hinzufügen (Ole, 01.12.2026: „erstell die texte und creatives und baue sie direkt ein. das
// soll automatisiert laufen“). Reine Teile ohne Server-Abhängigkeiten: Thema aus dem Kurznamen, Anweisung und Schema
// für den Texter (ein Claude-Aufruf für 4 Texte und 3 Creative-Ideen), Prüfung der Antwort und Übernahme ins Formular.
// Angelegt wird weiterhin nur mit dem bewussten Klick „N Anzeigen pausiert anlegen“.

import { hatGedankenstrich } from "@/lib/gedankenstriche";
import { KFZ_LAYOUTS, KFZ_LIMITS, KFZ_PUNKTE, pruefeText, type CreativeTexte } from "@/lib/kampagnen/anzeige-creative";
import type { TextVariante } from "@/lib/kampagnen/anzeige-hinzufuegen";
import type { Valid } from "@/lib/kampagnen/types";

export const KI_TEXTE = 4;
export const KI_BILDER = 3;
export const MAX_HAUPTTEXT = 600;
export const MAX_UEBERSCHRIFT = 40;
export const MAX_BESCHREIBUNG = 60;
export const KI_THEMA_MAX = 160;

/** Layouts aus anzeige-creative.ts, die mit Text arbeiten (ohne „ohne“). Tier und andere Produkte. */
export const KI_LAYOUTS = ["frage", "balken", "leo"] as const;
/** Kfz-Kampagnen bekommen eigene Vorlagen (Ole, 01.12.2026), Erkennung mit istKfz aus anzeige-creative.ts. */
export const KI_LAYOUTS_KFZ = KFZ_LAYOUTS;
export type KiLayout = (typeof KI_LAYOUTS)[number] | (typeof KI_LAYOUTS_KFZ)[number];
export const kiLayouts = (kfz: boolean): readonly KiLayout[] => (kfz ? KI_LAYOUTS_KFZ : KI_LAYOUTS);

const WOERTER: Record<string, string> = {
  kuendigung: "Kündigung",
  sonderkuendigung: "Sonderkündigung",
  kuendigen: "kündigen",
  guenstig: "günstig",
  guenstiger: "günstiger",
  pruefen: "prüfen",
  ueberpruefen: "überprüfen",
  erhoeht: "erhöht",
  erhoehung: "Erhöhung",
  beitragserhoehung: "Beitragserhöhung",
  hoeher: "höher",
  beitraege: "Beiträge",
  vertraege: "Verträge",
  fuer: "für",
  ueber: "über",
  aendern: "ändern",
  waehlen: "wählen",
  jaehrlich: "jährlich",
  stichtag: "Stichtag",
};

/**
 * Standard-Thema aus Kurzname und Produkt, z. B. „beitrag-gestiegen“ und „Kfz“ → „Kfz-Beitrag gestiegen, jetzt
 * vergleichen“. Ohne brauchbaren Kurznamen: „<Produkt> jetzt vergleichen“.
 */
export function themaAusKurzname(kurzname: string | null | undefined, produkt: string | null | undefined): string {
  const p = (produkt ?? "").trim();
  const woerter = (kurzname ?? "")
    .toLowerCase()
    .split(/[^a-z0-9äöüß]+/)
    .filter(Boolean)
    // Varianten- und Testkennungen wie „t1“, „b2“, „v3“, „neu“, „test“ tragen kein Thema
    .filter((w) => !/^([tbv]\d+|neu|test|kopie|copy|\d+)$/.test(w))
    .map((w) => WOERTER[w] ?? w);
  if (!woerter.length) return p ? `${p} jetzt vergleichen` : "Jetzt vergleichen";
  const erstes = woerter[0].charAt(0).toUpperCase() + woerter[0].slice(1);
  const kern = [p && !new RegExp(`^${p}$`, "i").test(woerter[0]) ? `${p}-${erstes}` : erstes, ...woerter.slice(1)].join(" ");
  return /vergleich/i.test(kern) ? kern : `${kern}, jetzt vergleichen`;
}

export type KiKontext = {
  kunde: string;
  vermittler: string;
  vermittlerTyp: "vertreter" | "mehrfachvertreter" | "makler";
  versicherer: string | null;
  ort: string | null;
  produkt: string;
  thema: string;
  /** Was nach dem Formular passiert (WhatsApp, Termin online buchen), kurz */
  kanal: string | null;
  vorlage: TextVariante;
  /** Wissen des Assistenten bzw. Besonderheiten, gekürzt */
  besonderheiten: string | null;
};

/** Kurzbeschreibung des Lead-Wegs aus dem Kampagnen-Kontext (Paket mit Software: WhatsApp und Termin online). */
export function kanalBeschreibung(e: { needsBooking?: boolean; bookingUrl?: string | null }): string | null {
  if (e.needsBooking === false) return "Nach dem Formular meldet sich der Vermittler persönlich.";
  if (e.bookingUrl) return "Nach dem Formular: Rückmeldung per WhatsApp, Termin für den Vergleich direkt online buchbar.";
  if (e.needsBooking) return "Nach dem Formular: Rückmeldung per WhatsApp.";
  return null;
}

export const KI_WINKEL = ["Ersparnis prüfen (ohne Beträge)", "Rechnung bzw. Beitragsschreiben prüfen", "Wechselfrist bzw. Sonderkündigung", "Persönlicher Vergleich mit dem Vermittler"];

const CREATIVES_STANDARD = `2. Genau ${KI_BILDER} Creatives (quadratisches Foto mit Text-Overlay), je eines pro Layout in dieser Reihenfolge: frage, balken, leo.
   - frage: titel (große Frage oben, höchstens 40 Zeichen), sprechblase (ein Satz, höchstens 100 Zeichen), badge (Handlung, höchstens 24 Zeichen). balken und blasen leer.
   - balken: balken (ein Satz unten im Farbbalken, höchstens 60 Zeichen). titel, sprechblase, badge leer, blasen leer.
   - leo: titel (kurz, höchstens 30 Zeichen) und blasen (3 kurze Vorteile, je höchstens 28 Zeichen). sprechblase, badge, balken leer.
   - suche: englische Suchbegriffe für ein Stockfoto (Pexels), 2 bis 5 Wörter, passend zum Thema (z. B. Rechnung und Vergleich, Auto, Mensch im Gespräch). Keine Logos, keine Marken.
   - brief: englischer Bild-Brief für ein realistisches Foto (Fallback ohne Stockfoto), ohne Text im Bild.
   - Die drei Fotos sollen sich deutlich unterscheiden.`;

const L = KFZ_LIMITS;
const CREATIVES_KFZ = `2. Genau ${KI_BILDER} Creatives (quadratisches Auto-Foto mit Text-Overlay im Kfz-Stil), je eines pro Layout in dieser Reihenfolge: ${KI_LAYOUTS_KFZ.join(", ")}.
   - kfz-rechnung (Foto mit stilisierter Beitragsrechnung, Pfeil nach oben, Knopf): titel (Aufhänger zur neuen Beitragsrechnung, höchstens ${L["kfz-rechnung"].titel} Zeichen), sprechblase (Unterzeile, ein Satz, höchstens ${L["kfz-rechnung"].sprechblase} Zeichen), badge (Knopftext als Handlung, höchstens ${L["kfz-rechnung"].badge} Zeichen, z. B. „Jetzt vergleichen“). balken leer, blasen leer.
   - kfz-auto (Auto-Foto, Titelband unten): titel (höchstens ${L["kfz-auto"].titel} Zeichen), sprechblase (Unterzeile, höchstens ${L["kfz-auto"].sprechblase} Zeichen), badge (Knopftext passend zum Lead-Weg, höchstens ${L["kfz-auto"].badge} Zeichen, z. B. „Termin per WhatsApp“). balken leer, blasen leer.
   - kfz-mix (Auto-Foto neben Liste): titel (höchstens ${L["kfz-mix"].titel} Zeichen) und blasen (genau ${KFZ_PUNKTE} kurze Vorteile, je höchstens ${L["kfz-mix"].blasen} Zeichen). sprechblase, badge, balken leer.
   - suche: englische Suchbegriffe für ein Stockfoto mit Auto (Pexels), 2 bis 5 Wörter, z. B. „car highway“, „car dashboard“, „modern car parking“. Keine Logos, keine Automarken, keine Versicherer-Marken.
   - brief: englischer Bild-Brief für ein realistisches Auto-Foto (Fallback ohne Stockfoto), ohne Text, ohne Logos, ohne lesbares Kennzeichen.
   - Die drei Fotos sollen sich deutlich unterscheiden (z. B. Straße, Innenraum, geparktes Auto).`;

const KI_SYSTEM_BASIS = `Du bist Werbetexter für Meta-Anzeigen (Facebook, Instagram) von Versicherungsvermittlern in Deutschland.
Du schreibst neue Varianten zu einer laufenden Anzeige: Formular, Knopf und Zielgruppe bleiben, neu sind nur Texte und Bilder.

Regeln für alle Texte (Anzeigentext und Texte im Bild):
- Absender ist der Vermittler bzw. seine Agentur, nicht der Versicherer als Konzern.
- Sie-Form, korrektes Deutsch, keine Gedankenstriche (stattdessen Komma, Doppelpunkt oder neuer Satz).
- Nie das Wort „Garantie“ oder „garantiert“, keine Leistungszusagen, keine Preise, Euro-Beträge, Prozentzahlen oder Ersparnis-Beträge, keine Superlative ohne Beleg („günstigste“, „beste“), keine Sterne, Siegel oder Bewertungen.
- Meta-Richtlinie „persönliche Merkmale“: keine Unterstellungen über die Person (nicht „Sind Sie verschuldet?“, nicht „Ihr Beitrag ist zu hoch“). Erlaubt: allgemeine Aussagen und Fragen zur Lage („Kfz-Beitrag gestiegen?“, „Für Autofahrer in …“).
- Keine Angstmache, keine erfundene Dringlichkeit. Fristen nur, wenn sie allgemein gelten (z. B. Sonderkündigung nach Beitragserhöhung).
- Ein Vertreter mit einem Versicherer vergleicht nicht „alle Anbieter“, sondern prüft Tarife und Beitrag seines Versicherers.

Aufgabe:
1. Genau ${KI_TEXTE} Textvarianten mit klar unterschiedlichem Blickwinkel, in dieser Reihenfolge: ${KI_WINKEL.join("; ")}.
   - haupttext: höchstens ${MAX_HAUPTTEXT} Zeichen, erste Zeile als Aufhänger, kurze Absätze, am Ende eine klare Handlung zum Formular.
   - ueberschrift: höchstens ${MAX_UEBERSCHRIFT} Zeichen.
   - beschreibung: optional, höchstens ${MAX_BESCHREIBUNG} Zeichen (leer lassen erlaubt).
{CREATIVES}
Antworte ausschließlich mit dem JSON-Objekt laut Schema.`;

/** Anweisung für den Texter; Kfz bekommt die Kfz-Vorlagen statt frage, balken, leo. */
export function kiSystem(kfz = false): string {
  return KI_SYSTEM_BASIS.replace("{CREATIVES}", kfz ? CREATIVES_KFZ : CREATIVES_STANDARD);
}

export const KI_SYSTEM = kiSystem(false);

export function kiAnweisung(k: KiKontext): string {
  const typ =
    k.vermittlerTyp === "makler"
      ? "Versicherungsmakler, vergleicht mehrere Versicherer"
      : k.vermittlerTyp === "mehrfachvertreter"
        ? "Mehrfachvertreter, vermittelt für mehrere Versicherer"
        : `Versicherungsvertreter${k.versicherer ? ` der ${k.versicherer}` : ""}`;
  const v = k.vorlage;
  return `KUNDE:
- Agentur/Kunde: ${k.kunde}
- Vermittler: ${k.vermittler} (${typ})
- Ort: ${k.ort ?? "Deutschland"}
- Produkt: ${k.produkt}
${k.kanal ? `- Lead-Weg: ${k.kanal}\n` : ""}${k.besonderheiten ? `- Besonderheiten: ${k.besonderheiten.slice(0, 600)}\n` : ""}
THEMA DER NEUEN ANZEIGEN: ${k.thema}

LAUFENDE VORLAGE (Ton und Formular übernehmen, nicht wörtlich kopieren):
- Haupttext: ${v.haupttext || "(leer)"}
- Überschrift: ${v.ueberschrift || "(leer)"}
- Beschreibung: ${v.beschreibung || "(leer)"}`;
}

/** JSON-Schema der Antwort; Kfz mit den Kfz-Layouts im enum. */
export function kiSchema(kfz = false) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["texte", "creatives"],
    properties: {
      texte: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["winkel", "haupttext", "ueberschrift", "beschreibung"],
          properties: { winkel: { type: "string" }, haupttext: { type: "string" }, ueberschrift: { type: "string" }, beschreibung: { type: "string" } },
        },
      },
      creatives: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["layout", "titel", "sprechblase", "badge", "balken", "blasen", "suche", "brief"],
          properties: {
            layout: { type: "string", enum: [...kiLayouts(kfz)] },
            titel: { type: "string" },
            sprechblase: { type: "string" },
            badge: { type: "string" },
            balken: { type: "string" },
            blasen: { type: "array", items: { type: "string" } },
            suche: { type: "string" },
            brief: { type: "string" },
          },
        },
      },
    },
  } as const;
}

export const KI_SCHEMA = kiSchema(false);

export type KiText = TextVariante & { winkel: string };
export type KiCreative = { layout: KiLayout; texte: CreativeTexte; suche: string; brief: string };
export type KiVorschlag = { texte: KiText[]; creatives: KiCreative[] };

// Zusätzlich zu pruefeText (Garantie, Prozent, Leistungszusage, Siegel): Preise und Beträge, persönliche Merkmale
const NICHT_ERLAUBT: [RegExp, string][] = [
  [/\d[\d.,]*\s*(€|euro\b|eur\b)|€\s*\d/i, "Preis bzw. Betrag"],
  [/\b(sparen|spart|ersparnis)\b[^.!?]{0,20}\b(bis zu|über|mehr als|rund|ca\.?)?\s*\d/i, "Ersparnis-Betrag"],
  [/\b(sind|waren)\s+sie\s+(verschuldet|pleite|krank|arbeitslos|geschieden|schwanger|überschuldet|insolvent)\b/i, "persönliches Merkmal"],
  [/\bihre\s+(schulden|krankheit|diagnose|scheidung)\b/i, "persönliches Merkmal"],
  [/(günstigste|billigste)/i, "Superlativ ohne Beleg"],
];

/** Fehler eines Textes oder null: Gedankenstrich, Garantie, Prozent, Preise, persönliche Merkmale. */
export function kiTextProblem(text: string, feld: string): string | null {
  if (hatGedankenstrich(text)) return `${feld}: Gedankenstrich (Komma oder neuer Satz verwenden).`;
  const p = pruefeText(text);
  if (!p.ok) return `${feld}: ${p.error}`;
  for (const [re, was] of NICHT_ERLAUBT) if (re.test(text)) return `${feld}: nicht erlaubt (${was}): ${text.slice(0, 80)}`;
  return null;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");

const CREATIVE_LIMITS: Record<KiLayout, { felder: (keyof CreativeTexte)[]; max: Partial<Record<keyof CreativeTexte, number>>; blasen?: [number, number] }> = {
  frage: { felder: ["titel", "sprechblase", "badge"], max: { titel: 40, sprechblase: 110, badge: 30 } },
  balken: { felder: ["balken"], max: { balken: 70 } },
  leo: { felder: ["titel", "blasen"], max: { titel: 40, blasen: 32 } },
  // Kfz: gleiche Grenzen wie texteFuer (anzeige-creative.ts), damit nichts beim Rendern scheitert
  "kfz-rechnung": { felder: ["titel", "sprechblase", "badge"], max: KFZ_LIMITS["kfz-rechnung"] },
  "kfz-auto": { felder: ["titel", "sprechblase", "badge"], max: KFZ_LIMITS["kfz-auto"] },
  "kfz-mix": { felder: ["titel", "blasen"], max: KFZ_LIMITS["kfz-mix"], blasen: [KFZ_PUNKTE, KFZ_PUNKTE] },
};

/** Antwort des Texters prüfen: 4 Texte, 3 Creatives (je Layout eines), Längen, Regeln. kfz: Kfz-Layouts statt frage, balken, leo. */
export function pruefeKiVorschlag(x: unknown, kfz = false): Valid<KiVorschlag> {
  const erlaubt = kiLayouts(kfz);
  const errors: string[] = [];
  if (!isObj(x)) return { ok: false, errors: ["Antwort ist kein Objekt."] };
  const texteRoh = Array.isArray(x.texte) ? x.texte : [];
  if (texteRoh.length !== KI_TEXTE) errors.push(`Genau ${KI_TEXTE} Texte nötig (geliefert: ${texteRoh.length}).`);
  const texte: KiText[] = [];
  texteRoh.slice(0, KI_TEXTE).forEach((t, i) => {
    const o = isObj(t) ? t : {};
    const v: KiText = { winkel: str(o.winkel), haupttext: str(o.haupttext), ueberschrift: str(o.ueberschrift), beschreibung: str(o.beschreibung) };
    const n = `Text ${i + 1}`;
    if (!v.haupttext) errors.push(`${n}: Haupttext fehlt.`);
    if (!v.ueberschrift) errors.push(`${n}: Überschrift fehlt.`);
    if (v.haupttext.length > MAX_HAUPTTEXT) errors.push(`${n}: Haupttext ${v.haupttext.length} Zeichen, höchstens ${MAX_HAUPTTEXT}.`);
    if (v.ueberschrift.length > MAX_UEBERSCHRIFT) errors.push(`${n}: Überschrift ${v.ueberschrift.length} Zeichen, höchstens ${MAX_UEBERSCHRIFT}.`);
    if (v.beschreibung.length > MAX_BESCHREIBUNG) errors.push(`${n}: Beschreibung ${v.beschreibung.length} Zeichen, höchstens ${MAX_BESCHREIBUNG}.`);
    for (const [feld, wert] of [["Haupttext", v.haupttext], ["Überschrift", v.ueberschrift], ["Beschreibung", v.beschreibung]] as const) {
      const p = wert ? kiTextProblem(wert, `${n} ${feld}`) : null;
      if (p) errors.push(p);
    }
    texte.push(v);
  });
  const ueberschriften = new Set(texte.map((t) => t.ueberschrift.toLowerCase()));
  if (texte.length === KI_TEXTE && ueberschriften.size < KI_TEXTE) errors.push("Die Überschriften müssen sich unterscheiden.");

  const crRoh = Array.isArray(x.creatives) ? x.creatives : [];
  if (crRoh.length !== KI_BILDER) errors.push(`Genau ${KI_BILDER} Creatives nötig (geliefert: ${crRoh.length}).`);
  const creatives: KiCreative[] = [];
  crRoh.slice(0, KI_BILDER).forEach((c, i) => {
    const o = isObj(c) ? c : {};
    const n = `Creative ${i + 1}`;
    const layout = str(o.layout) as KiLayout;
    if (!erlaubt.includes(layout)) {
      errors.push(`${n}: unbekanntes Layout „${str(o.layout)}“.`);
      return;
    }
    const regel = CREATIVE_LIMITS[layout];
    const texteC: CreativeTexte = {};
    for (const feld of regel.felder) {
      const max = regel.max[feld] ?? 60;
      if (feld === "blasen" || feld === "nutzen") {
        const liste = (Array.isArray(o[feld]) ? (o[feld] as unknown[]) : []).map(str).filter(Boolean);
        const [min, maxAnzahl] = regel.blasen ?? [3, 4];
        if (liste.length < min || liste.length > maxAnzahl) errors.push(`${n} (${layout}): ${min === maxAnzahl ? `genau ${min}` : `${min} bis ${maxAnzahl}`} Blasen nötig.`);
        for (const b of liste) {
          if (b.length > max) errors.push(`${n} (${layout}): Blase „${b}“ länger als ${max} Zeichen.`);
          const p = kiTextProblem(b, `${n} Blase`);
          if (p) errors.push(p);
        }
        texteC[feld] = liste.slice(0, maxAnzahl);
      } else {
        const wert = str(o[feld]);
        if (!wert) errors.push(`${n} (${layout}): ${feld} fehlt.`);
        else if (wert.length > max) errors.push(`${n} (${layout}): ${feld} ${wert.length} Zeichen, höchstens ${max}.`);
        const p = wert ? kiTextProblem(wert, `${n} ${feld}`) : null;
        if (p) errors.push(p);
        texteC[feld] = wert;
      }
    }
    // Leere Nutzenleiste: die Standard-Symbole (u. a. Stethoskop) passen nicht zu jedem Produkt
    if (layout === "frage") texteC.nutzen = [];
    const suche = str(o.suche);
    const brief = str(o.brief);
    if (!suche) errors.push(`${n}: suche fehlt.`);
    if (!brief) errors.push(`${n}: brief fehlt.`);
    creatives.push({ layout, texte: texteC, suche: suche.slice(0, 80), brief: brief.slice(0, 600) });
  });
  if (creatives.length === KI_BILDER && new Set(creatives.map((c) => c.layout)).size < KI_BILDER) errors.push(`Jedes Layout (${erlaubt.join(", ")}) genau einmal.`);
  return errors.length ? { ok: false, errors } : { ok: true, value: { texte, creatives } };
}

/** Bild im Formular (gleiche Form wie BildKurz aus anzeige-hinzufuegen-server.ts). */
export type KiBild = { ref: string; thumbnail: string | null; ausAnzeige: string };
export type KiFormular = { texte: TextVariante[]; bilder: KiBild[] };

/** Ergebnis ins Formular: Texte 1 bis 4, Bilder als „url:…“ (R2), höchstens 3. */
export function formularAusVorschlag(v: Pick<KiVorschlag, "texte">, bilder: { url: string; layout: string }[]): KiFormular {
  return {
    texte: v.texte.slice(0, KI_TEXTE).map((t) => ({ haupttext: t.haupttext, ueberschrift: t.ueberschrift, beschreibung: t.beschreibung })),
    bilder: bilder
      .filter((b) => /^https:\/\//.test(b.url))
      .slice(0, KI_BILDER)
      .map((b, i) => ({ ref: `url:${b.url}`, thumbnail: b.url, ausAnzeige: `KI-Bild ${i + 1} (${b.layout})` })),
  };
}
