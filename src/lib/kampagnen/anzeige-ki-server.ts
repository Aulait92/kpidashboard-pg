// „Mit KI füllen“ (Ole, 01.12.2026), Server-Teil: Vorlage bei Meta lesen und prüfen, Kontext des Kunden laden, Texte
// und Creative-Ideen mit einem Claude-Aufruf (runAgent, geprüft), dann 3 Creatives mit creativeErzeugen (Foto, Overlay,
// R2). Schreibt nichts bei Meta: das Ergebnis füllt nur das Formular, angelegt wird erst mit dem bewussten Klick.
// Alle Abhängigkeiten (Meta, LLM, Creative, Kontext) sind für Tests ersetzbar.

import type { MetaApi } from "@/lib/kampagnen/builder";
import type { CreativeWunsch, FotoHerkunft } from "@/lib/kampagnen/anzeige-creative-server";
import { ANZEIGE_FELDER, nameTeile, vorlageAusAnzeige, type MetaAnzeigeRoh } from "@/lib/kampagnen/anzeige-hinzufuegen";
import { istKfz, markeKurz } from "@/lib/kampagnen/anzeige-creative";
import {
  formularAusVorschlag,
  KI_THEMA_MAX,
  ortsBegriffe,
  istRegionalesTargeting,
  kiAnweisung,
  kiSchema,
  kiSystem,
  pruefeKiVorschlag,
  themaAusKurzname,
  type KiFormular,
  type KiKontext,
} from "@/lib/kampagnen/anzeige-ki";
import { runAgent, type AgentUsage, type LlmCall } from "@/lib/kampagnen/llm";

const ohneAct = (id: string | undefined | null) => String(id ?? "").replace(/^act_/, "");

/** Angaben zum Kunden für den Texter (ohne Thema, Produkt und Vorlage). */
export type KiKundenKontext = Omit<KiKontext, "thema" | "produkt" | "vorlage">;

export type KiDeps = {
  llm: LlmCall;
  creative: (customerId: string, w: CreativeWunsch, schon: Set<string>) => Promise<{ layout: string; url: string; foto: FotoHerkunft }>;
  kontext: (customerId: string, produkt: string) => Promise<KiKundenKontext>;
};

export type KiEingabe = {
  customerId: string;
  adAccountId: string;
  campaignId: string;
  vorlageAdId: string;
  /** leer: aus dem Kurznamen abgeleitet */
  thema?: string;
  kurzname?: string;
};

export type KiErgebnis = KiFormular & {
  thema: string;
  usage: AgentUsage;
  fotos: FotoHerkunft[];
  /** Creatives, die nicht erzeugt werden konnten (Texte sind trotzdem da) */
  fehler: string[];
};

/** Texte und Bilder für das Formular vorschlagen. Wirft bei falscher Vorlage oder ungültiger KI-Antwort. */
export async function anzeigeKiVorschlag(meta: MetaApi, e: KiEingabe, deps: KiDeps): Promise<KiErgebnis> {
  const roh = await meta.get<MetaAnzeigeRoh>(e.vorlageAdId, { fields: ANZEIGE_FELDER });
  const v = vorlageAusAnzeige(roh);
  if (!v.ok) throw new Error(v.error);
  const vorlage = v.vorlage;
  if (ohneAct(vorlage.accountId) !== ohneAct(e.adAccountId)) throw new Error("Vorlage gehört nicht zum Werbekonto des Kunden.");
  if (vorlage.campaignId !== e.campaignId) throw new Error("Vorlage gehört nicht zur gewählten Kampagne.");

  const teile = nameTeile(vorlage.name);
  let produkt = teile.produkt;
  let kampagnenName = "";
  if (!produkt) {
    const c = await meta.get<{ name?: string }>(e.campaignId, { fields: "name" }).catch(() => ({ name: "" }));
    kampagnenName = c.name ?? "";
    produkt = nameTeile(kampagnenName).produkt;
  }
  // Kfz (Produkt-Schlüssel, Anzeigen- oder Kampagnenname): eigene Kfz-Vorlagen statt Tier-Vorlagen
  const kfz = istKfz(produkt, vorlage.name, kampagnenName);
  produkt = produkt || "Versicherung";
  const thema = (e.thema ?? "").replace(/\s+/g, " ").trim().slice(0, KI_THEMA_MAX) || themaAusKurzname(e.kurzname || teile.kurzname, produkt);

  const kunde = await deps.kontext(e.customerId, produkt);
  // Ort nur bei regionaler Auslieferung der Vorlage (Ole, 01.12.2026: Lohmann bundesweit, Texte nannten Buchholz).
  // Targeting nicht lesbar: wie bundesweit behandeln.
  const regional = await meta
    .get<{ targeting?: unknown }>(vorlage.adSetId, { fields: "targeting" })
    .then((a) => istRegionalesTargeting(a.targeting))
    .catch(() => false);
  const ctx: KiKontext = { ...kunde, produkt, thema, vorlage: vorlage.text, regional };
  const pruefung = regional ? {} : { bundesweit: true, orte: ortsBegriffe(kunde.ort) };
  const { value, usage } = await runAgent(deps.llm, { agent: "Anzeige mit KI füllen", system: kiSystem(kfz), user: kiAnweisung(ctx), schema: kiSchema(kfz), maxTokens: 12000 }, (x) => pruefeKiVorschlag(x, kfz, pruefung));

  // Drei Creatives parallel (gemeinsamer Browser beim Rendern); ein Fehlschlag kostet nur dieses Bild
  const schon = new Set<string>();
  // Kfz: kurzer Absender im Bild (z. B. „Henrik Lohmann“ statt des langen Kundennamens, Ole 01.12.2026); Tier ohne Marke
  const marke = kfz && (kunde.kunde || kunde.vermittler) ? markeKurz(kunde.kunde, kunde.vermittler) : undefined;
  const ergebnisse = await Promise.allSettled(value.creatives.map((c) => deps.creative(e.customerId, { layout: c.layout, foto: { suche: c.suche, brief: c.brief }, texte: c.texte, marke }, schon)));
  const bilder: { url: string; layout: string }[] = [];
  const fotos: FotoHerkunft[] = [];
  const fehler: string[] = [];
  ergebnisse.forEach((r, i) => {
    if (r.status === "fulfilled") {
      bilder.push({ url: r.value.url, layout: r.value.layout });
      fotos.push(r.value.foto);
    } else fehler.push(`Bild ${i + 1}: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`.slice(0, 200));
  });
  return { ...formularAusVorschlag(value, bilder), thema, usage, fotos, fehler };
}
