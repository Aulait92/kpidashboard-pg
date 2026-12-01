// Anzeige hinzufügen (Ole, 01.12.2026), Meta-Teil: Kampagnen und Anzeigen lesen, Bilder hochladen, neue Anzeigen
// PAUSED in einer bestehenden Anzeigengruppe anlegen, auf ausdrücklichen Wunsch eine einzelne Anzeige aktivieren.
// Alles über die MetaApi der Kampagnen-Agenten (graphApi, System-User-Token), in Tests vollständig ersetzbar.
// Schreibend nur: /act_{id}/adimages, /act_{id}/adcreatives, /act_{id}/ads und beim Aktivieren /{ad_id}. Anzeigengruppe
// und Kampagne werden nie geändert (kein Budget, keine Zielgruppe), damit die Lernphase nicht von uns neu startet.

import { randomBytes } from "node:crypto";
import { assertNotActive, bildFuerAnzeige, explainMetaError, type MetaApi } from "@/lib/kampagnen/builder";
import { GESPERRTE_QUELLEN } from "@/lib/html-to-png";
import { bildUrlErlaubt } from "@/lib/kampagnen/anzeige-creative";
import {
  ANZEIGE_FELDER,
  anzeigeImManager,
  anzeigePayload,
  anzeigenName,
  creativePayload,
  nameTeile,
  variantenBilden,
  vorlageAusAnzeige,
  vorschauAusIframe,
  type BildRef,
  type MetaAnzeigeRoh,
  type TextVariante,
  type Vorlage,
} from "@/lib/kampagnen/anzeige-hinzufuegen";

const act = (id: string) => `act_${id.replace(/^act_/, "")}`;
const ohneAct = (id: string | undefined | null) => String(id ?? "").replace(/^act_/, "");

export type KampagneKurz = { id: string; name: string; status: string };
export type GruppeKurz = { id: string; name: string; status: string };
export type BildKurz = { ref: BildRef; thumbnail: string | null; ausAnzeige: string };
export type VorlageKurz = Pick<Vorlage, "adId" | "name" | "status" | "adSetId" | "adSetName" | "thumbnail" | "bild" | "text"> & { kurzname: string | null; produkt: string | null };

/** Kampagnen des Werbekontos (laufende zuerst), ohne gelöschte und archivierte. */
export async function kampagnenLaden(meta: MetaApi, adAccountId: string): Promise<KampagneKurz[]> {
  const r = await meta.get<{ data?: { id: string; name: string; effective_status?: string; status?: string }[] }>(`${act(adAccountId)}/campaigns`, {
    fields: "id,name,status,effective_status",
    effective_status: JSON.stringify(["ACTIVE", "PAUSED", "IN_PROCESS", "WITH_ISSUES"]),
    limit: "100",
  });
  const rows = (r.data ?? []).map((c) => ({ id: c.id, name: c.name, status: c.effective_status ?? c.status ?? "" }));
  return [...rows.filter((c) => c.status === "ACTIVE"), ...rows.filter((c) => c.status !== "ACTIVE")];
}

/** Anzeigengruppen und mögliche Vorlagen (Anzeigen mit übernehmbarem Creative) einer Kampagne des Kontos. */
export async function kampagneLaden(
  meta: MetaApi,
  adAccountId: string,
  campaignId: string,
): Promise<{ kampagne: KampagneKurz; gruppen: GruppeKurz[]; vorlagen: VorlageKurz[]; bilder: BildKurz[] }> {
  const c = await meta.get<{ id: string; name: string; account_id?: string; effective_status?: string }>(campaignId, { fields: "id,name,account_id,effective_status" });
  if (ohneAct(c.account_id) !== ohneAct(adAccountId)) throw new Error("Kampagne gehört nicht zum Werbekonto des Kunden.");
  const [sets, ads] = await Promise.all([
    meta.get<{ data?: { id: string; name: string; effective_status?: string }[] }>(`${campaignId}/adsets`, { fields: "id,name,effective_status", limit: "100" }),
    meta.get<{ data?: MetaAnzeigeRoh[] }>(`${campaignId}/ads`, { fields: ANZEIGE_FELDER, limit: "100" }),
  ]);
  const gruppen = (sets.data ?? []).filter((g) => !["DELETED", "ARCHIVED"].includes(g.effective_status ?? "")).map((g) => ({ id: g.id, name: g.name, status: g.effective_status ?? "" }));
  const vorlagen: VorlageKurz[] = [];
  const bilder = new Map<string, BildKurz>();
  for (const roh of ads.data ?? []) {
    if (["DELETED", "ARCHIVED"].includes(roh.effective_status ?? "")) continue;
    const v = vorlageAusAnzeige(roh);
    if (!v.ok) continue;
    const t = nameTeile(v.vorlage.name);
    vorlagen.push({
      adId: v.vorlage.adId,
      name: v.vorlage.name,
      status: roh.effective_status ?? v.vorlage.status,
      adSetId: v.vorlage.adSetId,
      adSetName: v.vorlage.adSetName,
      thumbnail: v.vorlage.thumbnail,
      bild: v.vorlage.bild,
      text: v.vorlage.text,
      kurzname: t.kurzname,
      produkt: t.produkt,
    });
    if (v.vorlage.bild && !bilder.has(v.vorlage.bild)) bilder.set(v.vorlage.bild, { ref: v.vorlage.bild, thumbnail: v.vorlage.thumbnail, ausAnzeige: v.vorlage.name });
  }
  // Laufende Anzeigen zuerst: die erste ist die Standard-Vorlage
  vorlagen.sort((a, b) => Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE"));
  return { kampagne: { id: c.id, name: c.name, status: c.effective_status ?? "" }, gruppen, vorlagen, bilder: [...bilder.values()] };
}

export type BildDatei = { bytes: Buffer; type: string; name: string };
/** Bild öffentlich ablegen (R2), gibt die https-Adresse zurück. */
export type BildAblegen = (buffer: Buffer, contentType: string, key: string) => Promise<string>;

/**
 * Hochgeladenes Bild ins Werbekonto (POST /act_{id}/adimages mit bytes). Fehlt der App dafür die Berechtigung (Meta #3,
 * wie bei bildFuerAnzeige), wird das Bild im eigenen Speicher abgelegt und als Adresse (picture) verwendet.
 */
export async function bildHochladen(meta: MetaApi, adAccountId: string, d: BildDatei, ablegen: BildAblegen): Promise<BildRef> {
  try {
    const r = await meta.post<{ images?: Record<string, { hash: string }> }>(`${act(adAccountId)}/adimages`, { bytes: d.bytes.toString("base64"), name: d.name.slice(0, 100) });
    const hash = r.images ? Object.values(r.images)[0]?.hash : undefined;
    if (hash) return hash;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!/capability|\(#3\)|"code":3\b/.test(msg)) throw e;
  }
  const endung = d.type === "image/png" ? "png" : "jpg";
  const key = `creatives/anzeige-hinzufuegen/${ohneAct(adAccountId)}/${new Date().toISOString().slice(0, 10)}-${randomBytes(4).toString("hex")}.${endung}`;
  return `url:${await ablegen(d.bytes, d.type, key)}`;
}

/** Vorschau-Link: teilbarer Link von Meta, sonst die Adresse aus /previews, sonst null. */
export async function vorschauLink(meta: MetaApi, adId: string): Promise<string | null> {
  try {
    const r = await meta.get<{ preview_shareable_link?: string }>(adId, { fields: "preview_shareable_link" });
    if (r.preview_shareable_link) return r.preview_shareable_link;
  } catch {
    /* weiter mit /previews */
  }
  try {
    const r = await meta.get<{ data?: { body?: string }[] }>(`${adId}/previews`, { ad_format: "MOBILE_FEED_STANDARD" });
    return vorschauAusIframe(r.data?.[0]?.body);
  } catch {
    return null;
  }
}

export type AnlegenEingabe = {
  adAccountId: string;
  campaignId: string;
  vorlageAdId: string;
  /** leer: Anzeigengruppe der Vorlage */
  adSetId?: string;
  kurzname: string;
  texte: TextVariante[];
  /** vorhandene Bilder (Hash bzw. „url:…“ aus kampagneLaden) */
  bilder: BildRef[];
  dateien: BildDatei[];
  jetzt?: Date;
};

export type AngelegteAnzeige = { adId: string; name: string; variante: string; adSetId: string; creativeId: string; vorschau: string | null; manager: string };
export type AnlegenErgebnis = { angelegt: AngelegteAnzeige[]; vorlage: { adId: string; name: string } | null; error?: string };

const HASH = /^[0-9a-f]{16,64}$/i;
const bildRefOk = (r: string) => HASH.test(r) || /^url:https:\/\/\S+$/.test(r);

/**
 * Neue Anzeigen „wie Anzeige X“: Texte × Bilder, je ein Creative und eine Anzeige, alles PAUSED. Prüft vorher Konto,
 * Kampagne und Anzeigengruppe. Bricht beim ersten Fehler ab; schon Angelegtes kommt mit zurück (bleibt pausiert).
 */
export async function anzeigenAnlegen(meta: MetaApi, e: AnlegenEingabe, ablegen: BildAblegen): Promise<AnlegenErgebnis> {
  const angelegt: AngelegteAnzeige[] = [];
  let vorlageInfo: AnlegenErgebnis["vorlage"] = null;
  try {
    const roh = await meta.get<MetaAnzeigeRoh>(e.vorlageAdId, { fields: ANZEIGE_FELDER });
    const v = vorlageAusAnzeige(roh);
    if (!v.ok) return { angelegt, vorlage: null, error: v.error };
    const vorlage = v.vorlage;
    vorlageInfo = { adId: vorlage.adId, name: vorlage.name };
    if (ohneAct(vorlage.accountId) !== ohneAct(e.adAccountId)) return { angelegt, vorlage: vorlageInfo, error: "Vorlage gehört nicht zum Werbekonto des Kunden." };
    if (vorlage.campaignId !== e.campaignId) return { angelegt, vorlage: vorlageInfo, error: "Vorlage gehört nicht zur gewählten Kampagne." };

    const adSetId = e.adSetId?.trim() || vorlage.adSetId;
    if (adSetId !== vorlage.adSetId) {
      const g = await meta.get<{ id: string; campaign_id?: string; account_id?: string; effective_status?: string }>(adSetId, { fields: "id,campaign_id,account_id,effective_status" });
      if (g.campaign_id !== e.campaignId || ohneAct(g.account_id) !== ohneAct(e.adAccountId)) return { angelegt, vorlage: vorlageInfo, error: "Anzeigengruppe gehört nicht zur Kampagne." };
      if (["DELETED", "ARCHIVED"].includes(g.effective_status ?? "")) return { angelegt, vorlage: vorlageInfo, error: "Anzeigengruppe ist gelöscht bzw. archiviert." };
    }

    const falsch = e.bilder.find((b) => !bildRefOk(b));
    if (falsch) return { angelegt, vorlage: vorlageInfo, error: "Unbekanntes Bild gewählt." };
    // Erst prüfen (ohne Upload), dann hochladen: so entsteht bei falschen Eingaben nichts im Werbekonto
    const probe = variantenBilden(e.texte, [...e.bilder, ...e.dateien.map((_, i) => `datei-${i}`)]);
    if (!probe.ok) return { angelegt, vorlage: vorlageInfo, error: probe.error };
    // Eigene Bild-Adressen (z. B. KI-Creatives in R2) per Adresse ins Werbekonto, damit die Anzeige einen Bild-Hash hat;
    // ohne Berechtigung bleibt die Adresse (picture). Meta-Adressen aus Vorlagen bleiben unverändert.
    const vorhanden: BildRef[] = [];
    for (const b of e.bilder) vorhanden.push(b.startsWith("url:") && bildUrlErlaubt(b.slice(4), GESPERRTE_QUELLEN) ? await bildFuerAnzeige(meta, act(e.adAccountId), b.slice(4)) : b);
    const hochgeladen: BildRef[] = [];
    for (const d of e.dateien) hochgeladen.push(await bildHochladen(meta, e.adAccountId, d, ablegen));
    const r = variantenBilden(e.texte, [...vorhanden, ...hochgeladen]);
    if (!r.ok) return { angelegt, vorlage: vorlageInfo, error: r.error };

    const jetzt = e.jetzt ?? new Date();
    const produkt = nameTeile(vorlage.name).produkt ?? "Anzeige";
    const konto = act(e.adAccountId);
    for (const x of r.varianten) {
      const name = anzeigenName({ produkt, kurzname: e.kurzname || nameTeile(vorlage.name).kurzname || "neu", variante: x.variante, jetzt });
      const crBody = creativePayload(vorlage, x.text, x.bild, name);
      assertNotActive(crBody);
      const cr = await meta.post<{ id: string }>(`${konto}/adcreatives`, crBody);
      const adBody = anzeigePayload({ name, adSetId, creativeId: cr.id, trackingSpecs: vorlage.trackingSpecs });
      // Sicherheitsnetz der Kampagnen-Agenten: alles außer PAUSED bricht ab
      assertNotActive(adBody);
      const ad = await meta.post<{ id: string }>(`${konto}/ads`, adBody);
      angelegt.push({ adId: ad.id, name, variante: x.variante, adSetId, creativeId: cr.id, vorschau: await vorschauLink(meta, ad.id), manager: anzeigeImManager(e.adAccountId, ad.id) });
    }
    return { angelegt, vorlage: vorlageInfo };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { angelegt, vorlage: vorlageInfo, error: explainMetaError(msg, { adAccountId: ohneAct(e.adAccountId), pageId: null }) };
  }
}

/**
 * Eine pausierte Anzeige aktivieren (bewusster zweiter Klick). Nur die Anzeige selbst: Anzeigengruppe und Kampagne
 * bleiben, wie sie sind. Prüft Konto und Status vorher.
 */
export async function anzeigeAktivieren(meta: MetaApi, adAccountId: string, adId: string): Promise<{ name: string }> {
  const ad = await meta.get<{ id: string; name: string; account_id?: string; status?: string }>(adId, { fields: "id,name,account_id,status" });
  if (ohneAct(ad.account_id) !== ohneAct(adAccountId)) throw new Error("Anzeige gehört nicht zum Werbekonto des Kunden.");
  if (ad.status === "ACTIVE") throw new Error("Anzeige ist schon aktiv.");
  if (ad.status !== "PAUSED") throw new Error(`Anzeige ist nicht pausiert (${ad.status ?? "unbekannt"}).`);
  await meta.post(adId, { status: "ACTIVE" });
  return { name: ad.name };
}
