// Anzeige hinzufügen (Ole, 01.12.2026): neue Anzeigen in eine BESTEHENDE Anzeigengruppe einer laufenden Kampagne,
// „wie Anzeige X“: Formular, Knopf, Seite, Link und Tracking kommen aus einer vorhandenen Anzeige, geändert werden nur
// Haupttext, Überschrift, Beschreibung und Bild. Reine Logik (ohne Meta, ohne Datenbank), vollständig testbar.
// Neue Anzeigen sind IMMER pausiert. Anzeigengruppe (Budget, Zielgruppe) und Kampagne werden nie geändert, damit
// die Lernphase der laufenden Gruppe nicht durch uns neu startet; erst das bewusste Aktivieren einer Anzeige zählt.
// Ohne Server-Abhängigkeiten, damit das Formular Namen und Anzahl gleich berechnen kann wie der Server.

import { neuesLinkData } from "@/lib/kampagnen/anzeige-creative";
import { campaignName } from "@/lib/kampagnen/types";

export const MAX_TEXTE = 4;
export const MAX_BILDER = 3;
export const MAX_ANZEIGEN = MAX_TEXTE * MAX_BILDER;

export type TextVariante = { haupttext: string; ueberschrift: string; beschreibung: string };

/** Bild einer neuen Anzeige: Hash aus dem Werbekonto bzw. „url:…“ (Ergebnis von bildFuerAnzeige). */
export type BildRef = string;

type LinkData = Record<string, unknown>;

/** Anzeige, wie sie GET /{ad_id} bzw. /{campaign_id}/ads mit ANZEIGE_FELDER liefert. */
export type MetaAnzeigeRoh = {
  id: string;
  name: string;
  adset_id?: string;
  campaign_id?: string;
  account_id?: string;
  status?: string;
  effective_status?: string;
  tracking_specs?: unknown;
  adset?: { id?: string; name?: string };
  creative?: {
    id?: string;
    name?: string;
    image_hash?: string;
    thumbnail_url?: string;
    url_tags?: string;
    object_story_spec?: { page_id?: string; instagram_user_id?: string; instagram_actor_id?: string; link_data?: LinkData };
    asset_feed_spec?: {
      bodies?: { text?: string }[];
      titles?: { text?: string }[];
      descriptions?: { text?: string }[];
      images?: { hash?: string }[];
      link_urls?: { website_url?: string }[];
      call_to_action_types?: string[];
      call_to_actions?: { type?: string; value?: { lead_gen_form_id?: string } }[];
    };
  };
};

export const ANZEIGE_FELDER =
  "id,name,adset_id,campaign_id,account_id,status,effective_status,tracking_specs,adset{id,name},creative{id,name,image_hash,thumbnail_url,url_tags,object_story_spec,asset_feed_spec}";

/** Alles, was eine neue Anzeige von der Vorlage übernimmt. */
export type Vorlage = {
  adId: string;
  name: string;
  status: string;
  adSetId: string;
  adSetName: string | null;
  campaignId: string | null;
  accountId: string | null;
  pageId: string;
  instagramUserId: string | null;
  /** link_data der Vorlage (Link, Knopf mit Formular, Bild, Texte) */
  linkData: LinkData;
  bild: BildRef | null;
  thumbnail: string | null;
  formId: string | null;
  urlTags: string | null;
  trackingSpecs: unknown;
  text: TextVariante;
};

const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/**
 * Vorlage aus einer bestehenden Anzeige. Bildanzeigen mit link_data werden direkt übernommen; bei dynamischen Creatives
 * (asset_feed_spec) gilt jeweils das erste Element. Ohne Seite oder ohne Formular und Link ist nichts zu übernehmen.
 */
export function vorlageAusAnzeige(ad: MetaAnzeigeRoh): { ok: true; vorlage: Vorlage } | { ok: false; error: string } {
  const cr = ad.creative;
  if (!cr) return { ok: false, error: `Anzeige „${ad.name}“ hat kein Creative.` };
  const story = cr.object_story_spec;
  const pageId = s(story?.page_id);
  if (!pageId) return { ok: false, error: `Anzeige „${ad.name}“: Creative ohne Facebook-Seite.` };
  if (!ad.adset_id) return { ok: false, error: `Anzeige „${ad.name}“ ohne Anzeigengruppe.` };
  let linkData: LinkData | null = story?.link_data && typeof story.link_data === "object" ? story.link_data : null;
  const feed = cr.asset_feed_spec;
  if (!linkData && feed) {
    const cta = feed.call_to_actions?.[0];
    const typ = s(cta?.type) ?? s(feed.call_to_action_types?.[0]);
    const form = s(cta?.value?.lead_gen_form_id);
    linkData = {
      link: s(feed.link_urls?.[0]?.website_url) ?? "http://fb.me/",
      message: s(feed.bodies?.[0]?.text),
      name: s(feed.titles?.[0]?.text),
      description: s(feed.descriptions?.[0]?.text),
      image_hash: s(feed.images?.[0]?.hash),
      ...(typ || form ? { call_to_action: { type: typ ?? "SIGN_UP", ...(form ? { value: { lead_gen_form_id: form } } : {}) } } : {}),
    };
  }
  if (!linkData) return { ok: false, error: `Anzeige „${ad.name}“: Creative ohne Bildanzeige (link_data), bitte eine andere Vorlage wählen.` };
  const cta = (linkData.call_to_action ?? {}) as { value?: { lead_gen_form_id?: unknown } };
  const formId = s(cta.value?.lead_gen_form_id) ?? null;
  if (!formId && !s(linkData.link)) return { ok: false, error: `Anzeige „${ad.name}“ hat weder Formular noch Link.` };
  const hash = s(linkData.image_hash) ?? s(cr.image_hash);
  const pic = s(linkData.picture);
  return {
    ok: true,
    vorlage: {
      adId: ad.id,
      name: ad.name,
      status: ad.status ?? ad.effective_status ?? "",
      adSetId: ad.adset_id,
      adSetName: s(ad.adset?.name) ?? null,
      campaignId: s(ad.campaign_id) ?? null,
      accountId: s(ad.account_id)?.replace(/^act_/, "") ?? null,
      pageId,
      instagramUserId: s(story?.instagram_user_id) ?? s(story?.instagram_actor_id) ?? null,
      linkData,
      bild: hash ?? (pic ? `url:${pic}` : null),
      thumbnail: s(cr.thumbnail_url) ?? null,
      formId,
      urlTags: s(cr.url_tags) ?? null,
      trackingSpecs: Array.isArray(ad.tracking_specs) && ad.tracking_specs.length ? ad.tracking_specs : null,
      text: { haupttext: s(linkData.message) ?? "", ueberschrift: s(linkData.name) ?? "", beschreibung: s(linkData.description) ?? "" },
    },
  };
}

/** Teile eines Anzeigennamens nach dem Schema „PG | Produkt | Datum | Kurzname | Variante“. */
export function nameTeile(name: string): { produkt: string | null; kurzname: string | null; variante: string | null } {
  const t = name.split("|").map((x) => x.trim());
  if (t[0] !== "PG" || t.length < 3) return { produkt: null, kurzname: null, variante: null };
  // Ältere Namen mit Kunde: „PG | Kunde | Produkt | Datum | …“, das Datum steht dann an Stelle 3
  const datumAn = t.findIndex((x, i) => i > 0 && /^\d{4}-\d{2}-\d{2}$/.test(x));
  const produkt = datumAn > 1 ? t[datumAn - 1] : t[1];
  const rest = datumAn > 0 ? t.slice(datumAn + 1) : t.slice(2);
  return { produkt: produkt || null, kurzname: rest[0] || null, variante: rest[1] || null };
}

/** Kurzname für den Anzeigennamen: klein, ohne Umlaute, Wörter mit Bindestrich. */
export function kurznameSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "anzeige"
  );
}

/** „PG | <Produkt> | <YYYY-MM-DD> | <kurzname> | <variante>“ wie die bestehenden Anzeigen. */
export function anzeigenName(e: { produkt: string; kurzname: string; variante: string; jetzt: Date }): string {
  return `${campaignName(e.produkt.trim() || "Anzeige", e.jetzt)} | ${kurznameSlug(e.kurzname)} | ${kurznameSlug(e.variante)}`.slice(0, 200);
}

export type Variante = { text: TextVariante; bild: BildRef; textNr: number; bildNr: number; variante: string };

/** Leere Textvarianten entfernen, Texte kürzen und säubern. */
export function texteBereinigen(texte: TextVariante[]): TextVariante[] {
  return texte
    .map((t) => ({ haupttext: (t.haupttext ?? "").trim().slice(0, 2000), ueberschrift: (t.ueberschrift ?? "").trim().slice(0, 255), beschreibung: (t.beschreibung ?? "").trim().slice(0, 255) }))
    .filter((t) => t.haupttext || t.ueberschrift);
}

/** Jede Textvariante mit jedem Bild (Texte × Bilder), Variante „t1-b2“; Bilder doppelt nur einmal. */
export function variantenBilden(texte: TextVariante[], bilder: BildRef[]): { ok: true; varianten: Variante[] } | { ok: false; error: string } {
  const t = texteBereinigen(texte);
  const b = [...new Set(bilder.filter(Boolean))];
  if (!t.length) return { ok: false, error: "Bitte mindestens einen Text eingeben." };
  if (!b.length) return { ok: false, error: "Bitte mindestens ein Bild wählen." };
  if (t.length > MAX_TEXTE) return { ok: false, error: `Höchstens ${MAX_TEXTE} Texte.` };
  if (b.length > MAX_BILDER) return { ok: false, error: `Höchstens ${MAX_BILDER} Bilder.` };
  const varianten: Variante[] = [];
  t.forEach((text, i) => b.forEach((bild, j) => varianten.push({ text, bild, textNr: i + 1, bildNr: j + 1, variante: `t${i + 1}-b${j + 1}` })));
  return { ok: true, varianten };
}

/** Anzahl der Anzeigen für die Vorschau im Formular (leere Texte zählen nicht). */
export const anzahlAnzeigen = (texte: TextVariante[], bilder: number) => texteBereinigen(texte).length * Math.min(bilder, MAX_BILDER);

/**
 * POST /act_{id}/adcreatives: link_data der Vorlage (Link, Knopf, Formular), nur Bild und Texte neu. Leere Beschreibung
 * bzw. Überschrift übernimmt die der Vorlage. url_tags (Tracking-Parameter) wie bei der Vorlage.
 */
export function creativePayload(v: Vorlage, text: TextVariante, bild: BildRef, name: string): Record<string, unknown> {
  const link_data = neuesLinkData(v.linkData, { bildRef: bild, message: text.haupttext || undefined, headline: text.ueberschrift || undefined, description: text.beschreibung || undefined, formId: v.formId ?? undefined });
  const story: Record<string, unknown> = { page_id: v.pageId, link_data };
  if (v.instagramUserId) story.instagram_user_id = v.instagramUserId;
  return { name: name.slice(0, 200), object_story_spec: story, ...(v.urlTags ? { url_tags: v.urlTags } : {}) };
}

/** POST /act_{id}/ads: immer PAUSED, in der Anzeigengruppe, Tracking wie bei der Vorlage. */
export function anzeigePayload(e: { name: string; adSetId: string; creativeId: string; trackingSpecs?: unknown }): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: e.name.slice(0, 200),
    adset_id: e.adSetId,
    creative: { creative_id: e.creativeId },
    status: "PAUSED",
    ...(e.trackingSpecs ? { tracking_specs: e.trackingSpecs } : {}),
  };
  return body;
}

/** Werbeanzeigenmanager, genau diese Anzeige ausgewählt. */
export const anzeigeImManager = (adAccountId: string, adId: string) =>
  `https://adsmanager.facebook.com/adsmanager/manage/ads?act=${adAccountId.replace(/^act_/, "")}&selected_ad_ids=${adId}`;

/** Adresse aus dem iframe der Graph-Antwort /{ad_id}/previews (body enthält &lt;iframe src="…"&gt;). */
export function vorschauAusIframe(body: string | undefined): string | null {
  const m = /src=["']([^"']+)["']/.exec(body ?? "");
  if (!m) return null;
  const url = m[1].replace(/&amp;/g, "&");
  return /^https:\/\//.test(url) ? url : null;
}

/** Datei für den Upload: nur JPG/PNG, höchstens 8 MB. */
export function bildDateiPruefen(f: { type: string; size: number; name?: string }): string | null {
  if (!/^image\/(jpeg|png)$/.test(f.type)) return `${f.name ?? "Datei"}: bitte JPG oder PNG.`;
  if (f.size > 8 * 1024 * 1024) return `${f.name ?? "Datei"}: höchstens 8 MB.`;
  if (f.size === 0) return `${f.name ?? "Datei"} ist leer.`;
  return null;
}
