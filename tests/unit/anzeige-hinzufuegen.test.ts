// Anzeige hinzufügen (Ole, 01.12.2026): Varianten, Namen, Payloads (immer PAUSED), Übernahme aus einer Anzeige und
// der Ablauf gegen eine nachgebildete Graph-API (kein Netz).
import { describe, expect, it } from "vitest";
import type { MetaApi } from "@/lib/kampagnen/builder";
import {
  anzahlAnzeigen,
  anzeigeImManager,
  anzeigePayload,
  anzeigenName,
  bildDateiPruefen,
  creativePayload,
  kurznameSlug,
  nameTeile,
  variantenBilden,
  vorlageAusAnzeige,
  vorschauAusIframe,
  type MetaAnzeigeRoh,
} from "@/lib/kampagnen/anzeige-hinzufuegen";
import { anzeigeAktivieren, anzeigenAnlegen, bildHochladen, kampagneLaden } from "@/lib/kampagnen/anzeige-hinzufuegen-server";

const KONTO = "837321052753778";
const KAMPAGNE = "52586477531009";
const JETZT = new Date("2026-12-01T10:00:00Z");

const vorlageRoh = (over: Partial<MetaAnzeigeRoh> = {}): MetaAnzeigeRoh => ({
  id: "ad1",
  name: "PG | Kfz | 2026-11-21 | beitrag-gestiegen | whatsapp",
  adset_id: "set1",
  campaign_id: KAMPAGNE,
  account_id: KONTO,
  status: "ACTIVE",
  effective_status: "ACTIVE",
  tracking_specs: [{ "action.type": ["offsite_conversion"], fb_pixel: ["123"] }],
  adset: { id: "set1", name: "Gruppe 1" },
  creative: {
    id: "cr1",
    image_hash: "abcdef0123456789abcdef0123456789",
    thumbnail_url: "https://scontent.example/t.jpg",
    url_tags: "utm_source=facebook&utm_campaign=kfz",
    object_story_spec: {
      page_id: "page1",
      instagram_user_id: "ig1",
      link_data: {
        link: "http://fb.me/",
        message: "Ihr Kfz-Beitrag ist gestiegen?",
        name: "Jetzt vergleichen",
        description: "Kostenlos",
        image_hash: "abcdef0123456789abcdef0123456789",
        picture: "https://scontent.example/p.jpg",
        call_to_action: { type: "SIGN_UP", value: { lead_gen_form_id: "form1" } },
      },
    },
  },
  ...over,
});

const vorlage = () => {
  const v = vorlageAusAnzeige(vorlageRoh());
  if (!v.ok) throw new Error(v.error);
  return v.vorlage;
};

describe("Übernahme aus einer bestehenden Anzeige", () => {
  it("übernimmt Seite, Instagram, Formular, Knopf, Link, Bild, Tracking und Texte", () => {
    const v = vorlage();
    expect(v).toMatchObject({
      adId: "ad1",
      adSetId: "set1",
      campaignId: KAMPAGNE,
      accountId: KONTO,
      pageId: "page1",
      instagramUserId: "ig1",
      formId: "form1",
      bild: "abcdef0123456789abcdef0123456789",
      urlTags: "utm_source=facebook&utm_campaign=kfz",
      text: { haupttext: "Ihr Kfz-Beitrag ist gestiegen?", ueberschrift: "Jetzt vergleichen", beschreibung: "Kostenlos" },
    });
    expect(v.trackingSpecs).toEqual([{ "action.type": ["offsite_conversion"], fb_pixel: ["123"] }]);
  });

  it("dynamisches Creative (asset_feed_spec): jeweils das erste Element", () => {
    const r = vorlageAusAnzeige(
      vorlageRoh({
        creative: {
          object_story_spec: { page_id: "page1" },
          asset_feed_spec: {
            bodies: [{ text: "Text A" }],
            titles: [{ text: "Titel A" }],
            images: [{ hash: "1234567890abcdef1234567890abcdef" }],
            call_to_actions: [{ type: "APPLY_NOW", value: { lead_gen_form_id: "form9" } }],
          },
        },
      }),
    );
    expect(r.ok && r.vorlage.formId).toBe("form9");
    expect(r.ok && r.vorlage.bild).toBe("1234567890abcdef1234567890abcdef");
    expect(r.ok && r.vorlage.text.haupttext).toBe("Text A");
  });

  it("lehnt Anzeigen ohne Seite, ohne Creative oder ohne Formular und Link ab", () => {
    expect(vorlageAusAnzeige(vorlageRoh({ creative: undefined })).ok).toBe(false);
    expect(vorlageAusAnzeige(vorlageRoh({ creative: { object_story_spec: { link_data: { link: "x" } } } })).ok).toBe(false);
    expect(vorlageAusAnzeige(vorlageRoh({ creative: { object_story_spec: { page_id: "p", link_data: { message: "m" } } } })).ok).toBe(false);
  });
});

describe("Namen", () => {
  it("liest das bestehende Schema, auch ältere Namen mit Kunde", () => {
    expect(nameTeile("PG | Kfz | 2026-11-21 | beitrag-gestiegen | whatsapp")).toEqual({ produkt: "Kfz", kurzname: "beitrag-gestiegen", variante: "whatsapp" });
    expect(nameTeile("PG | Lohmann | Kfz | 2026-11-21 | x")).toEqual({ produkt: "Kfz", kurzname: "x", variante: null });
    expect(nameTeile("Irgendeine Anzeige")).toEqual({ produkt: null, kurzname: null, variante: null });
  });

  it("baut „PG | Produkt | Datum | kurzname | variante“", () => {
    expect(anzeigenName({ produkt: "Kfz", kurzname: "Beitrag gestiegen!", variante: "t2-b3", jetzt: JETZT })).toBe("PG | Kfz | 2026-12-01 | beitrag-gestiegen | t2-b3");
    expect(kurznameSlug("Größer & Schöner")).toBe("groesser-schoener");
    expect(kurznameSlug("   ")).toBe("anzeige");
  });
});

describe("Varianten", () => {
  const t = (n: number) => Array.from({ length: n }, (_, i) => ({ haupttext: `Text ${i + 1}`, ueberschrift: `Ü ${i + 1}`, beschreibung: "" }));

  it("4 Texte mal 3 Bilder ergeben 12 Anzeigen, Reihenfolge t1-b1 … t4-b3", () => {
    const r = variantenBilden(t(4), ["h1", "h2", "h3"]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.varianten).toHaveLength(12);
    expect(r.varianten[0]).toMatchObject({ variante: "t1-b1", bild: "h1" });
    expect(r.varianten[11]).toMatchObject({ variante: "t4-b3", bild: "h3", text: { haupttext: "Text 4" } });
  });

  it("leere Texte zählen nicht, doppelte Bilder nur einmal, Grenzen", () => {
    expect(anzahlAnzeigen([...t(2), { haupttext: " ", ueberschrift: "", beschreibung: "x" }], 3)).toBe(6);
    const r = variantenBilden(t(1), ["h1", "h1"]);
    expect(r.ok && r.varianten.length).toBe(1);
    expect(variantenBilden(t(5), ["h1"]).ok).toBe(false);
    expect(variantenBilden(t(1), ["a", "b", "c", "d"]).ok).toBe(false);
    expect(variantenBilden([], ["h1"]).ok).toBe(false);
    expect(variantenBilden(t(1), []).ok).toBe(false);
  });
});

describe("Payloads", () => {
  it("Creative: link_data der Vorlage, neue Texte und Bild, nur erlaubte Felder", () => {
    const p = creativePayload(vorlage(), { haupttext: "Neu", ueberschrift: "Neue Überschrift", beschreibung: "" }, "url:https://bilder.example/a.jpg", "PG | Kfz | x");
    expect(p).toEqual({
      name: "PG | Kfz | x",
      url_tags: "utm_source=facebook&utm_campaign=kfz",
      object_story_spec: {
        page_id: "page1",
        instagram_user_id: "ig1",
        link_data: {
          picture: "https://bilder.example/a.jpg",
          link: "http://fb.me/",
          message: "Neu",
          name: "Neue Überschrift",
          description: "Kostenlos",
          call_to_action: { type: "SIGN_UP", value: { lead_gen_form_id: "form1" } },
        },
      },
    });
  });

  it("Anzeige: immer PAUSED, Tracking der Vorlage, kein Budget und keine Zielgruppe", () => {
    const p = anzeigePayload({ name: "n", adSetId: "set1", creativeId: "cr9", trackingSpecs: [{ a: 1 }] });
    expect(p).toEqual({ name: "n", adset_id: "set1", creative: { creative_id: "cr9" }, status: "PAUSED", tracking_specs: [{ a: 1 }] });
    expect(Object.keys(anzeigePayload({ name: "n", adSetId: "s", creativeId: "c" }))).not.toContain("tracking_specs");
  });

  it("Vorschau-Adresse aus dem iframe, Link in den Werbeanzeigenmanager, Dateiprüfung", () => {
    expect(vorschauAusIframe('<iframe src="https://www.facebook.com/ads/api/preview_iframe.php?d=1&amp;t=2" width="1"></iframe>')).toBe("https://www.facebook.com/ads/api/preview_iframe.php?d=1&t=2");
    expect(vorschauAusIframe("kein iframe")).toBeNull();
    expect(anzeigeImManager(`act_${KONTO}`, "ad7")).toBe(`https://adsmanager.facebook.com/adsmanager/manage/ads?act=${KONTO}&selected_ad_ids=ad7`);
    expect(bildDateiPruefen({ type: "image/gif", size: 10 })).toMatch(/JPG oder PNG/);
    expect(bildDateiPruefen({ type: "image/png", size: 9 * 1024 * 1024 })).toMatch(/8 MB/);
    expect(bildDateiPruefen({ type: "image/jpeg", size: 1000 })).toBeNull();
  });
});

// ─── Ablauf gegen eine nachgebildete Graph-API ─────────────────────────

type Aufruf = { path: string; body?: Record<string, unknown>; params?: Record<string, string> };

function fakeMeta(over: { adimagesFehler?: string; adStatus?: string; adSetCampaign?: string } = {}) {
  const gets: Aufruf[] = [];
  const posts: Aufruf[] = [];
  let n = 0;
  const meta: MetaApi = {
    async get<T>(path: string, params: Record<string, string> = {}) {
      gets.push({ path, params });
      if (path === "ad1") return vorlageRoh() as T;
      if (path === KAMPAGNE) return { id: KAMPAGNE, name: "PG | Kfz | 2026-11-21", account_id: KONTO, effective_status: "ACTIVE" } as T;
      if (path === `${KAMPAGNE}/adsets`) return { data: [{ id: "set1", name: "Gruppe 1", effective_status: "ACTIVE" }, { id: "set2", name: "Gruppe 2", effective_status: "PAUSED" }] } as T;
      if (path === `${KAMPAGNE}/ads`) return { data: [vorlageRoh({ effective_status: "PAUSED" }), vorlageRoh({ id: "ad2", effective_status: "ACTIVE" }), vorlageRoh({ id: "ad3", effective_status: "DELETED" })] } as T;
      if (path === "set2") return { id: "set2", campaign_id: over.adSetCampaign ?? KAMPAGNE, account_id: KONTO, effective_status: "PAUSED" } as T;
      if (path.endsWith("/previews")) return { data: [{ body: '<iframe src="https://www.facebook.com/ads/api/preview_iframe.php?x=1"></iframe>' }] } as T;
      if (params.fields === "preview_shareable_link") return {} as T;
      if (params.fields === "id,name,account_id,status") return { id: path, name: "Neue Anzeige", account_id: KONTO, status: over.adStatus ?? "PAUSED" } as T;
      throw new Error(`unerwartetes GET ${path}`);
    },
    async post<T>(path: string, body: Record<string, unknown>) {
      posts.push({ path, body });
      if (path.endsWith("/adimages")) {
        if (over.adimagesFehler) throw new Error(over.adimagesFehler);
        return { images: { x: { hash: "fedcba9876543210fedcba9876543210" } } } as T;
      }
      n += 1;
      return { id: `${path.endsWith("/adcreatives") ? "cr" : "ad"}${n}` } as T;
    },
    async del() {
      throw new Error("Löschen ist hier nie erlaubt");
    },
  };
  return { meta, gets, posts };
}

const ablegen = async (_b: Buffer, _t: string, key: string) => `https://r2.example/${key}`;
const texte = [
  { haupttext: "Text 1", ueberschrift: "Ü 1", beschreibung: "" },
  { haupttext: "Text 2", ueberschrift: "Ü 2", beschreibung: "" },
];

describe("Anlegen gegen Meta (nachgebildet)", () => {
  it("Kampagne laden: Vorlagen ohne gelöschte, laufende zuerst; Bilder einmal", async () => {
    const { meta } = fakeMeta();
    const r = await kampagneLaden(meta, KONTO, KAMPAGNE);
    expect(r.vorlagen.map((v) => v.adId)).toEqual(["ad2", "ad1"]);
    expect(r.vorlagen[0]).toMatchObject({ produkt: "Kfz", kurzname: "beitrag-gestiegen" });
    expect(r.gruppen.map((g) => g.id)).toEqual(["set1", "set2"]);
    expect(r.bilder).toHaveLength(1);
    await expect(kampagneLaden(meta, "999", KAMPAGNE)).rejects.toThrow(/Werbekonto/);
  });

  it("2 Texte mal (1 vorhandenes + 1 hochgeladenes Bild) = 4 Anzeigen, alle PAUSED, nur adimages/adcreatives/ads", async () => {
    const { meta, posts } = fakeMeta();
    const r = await anzeigenAnlegen(
      meta,
      { adAccountId: KONTO, campaignId: KAMPAGNE, vorlageAdId: "ad1", kurzname: "beitrag-gestiegen", texte, bilder: ["abcdef0123456789abcdef0123456789"], dateien: [{ bytes: Buffer.from("bild"), type: "image/jpeg", name: "a.jpg" }], jetzt: JETZT },
      ablegen,
    );
    expect(r.error).toBeUndefined();
    expect(r.angelegt.map((a) => a.name)).toEqual([
      "PG | Kfz | 2026-12-01 | beitrag-gestiegen | t1-b1",
      "PG | Kfz | 2026-12-01 | beitrag-gestiegen | t1-b2",
      "PG | Kfz | 2026-12-01 | beitrag-gestiegen | t2-b1",
      "PG | Kfz | 2026-12-01 | beitrag-gestiegen | t2-b2",
    ]);
    expect(r.angelegt.every((a) => a.adSetId === "set1" && a.vorschau?.startsWith("https://www.facebook.com/ads/api/preview_iframe.php"))).toBe(true);
    const ziele = new Set(posts.map((p) => p.path));
    expect([...ziele].sort()).toEqual([`act_${KONTO}/adcreatives`, `act_${KONTO}/adimages`, `act_${KONTO}/ads`]);
    const ads = posts.filter((p) => p.path.endsWith("/ads"));
    expect(ads).toHaveLength(4);
    expect(ads.every((p) => p.body?.status === "PAUSED" && p.body?.adset_id === "set1")).toBe(true);
    // Lernphase: nichts an Anzeigengruppe oder Kampagne (kein Budget, keine Zielgruppe)
    expect(posts.some((p) => ["set1", "set2", KAMPAGNE].includes(p.path) || p.body?.daily_budget != null || p.body?.targeting != null)).toBe(false);
    const hochgeladen = posts.filter((p) => p.path.endsWith("/adcreatives")).map((p) => (p.body?.object_story_spec as { link_data: { image_hash?: string } }).link_data.image_hash);
    expect(hochgeladen).toContain("fedcba9876543210fedcba9876543210");
  });

  it("ohne adimages-Berechtigung: Bild über den eigenen Speicher als Adresse", async () => {
    const { meta } = fakeMeta({ adimagesFehler: 'Meta POST 400: {"error":{"code":3,"message":"Application does not have the capability"}}' });
    const ref = await bildHochladen(meta, KONTO, { bytes: Buffer.from("x"), type: "image/png", name: "b.png" }, ablegen);
    expect(ref).toMatch(/^url:https:\/\/r2\.example\/creatives\/anzeige-hinzufuegen\/837321052753778\/.+\.png$/);
    const anderer = fakeMeta({ adimagesFehler: "Meta POST 500: kaputt" });
    await expect(bildHochladen(anderer.meta, KONTO, { bytes: Buffer.from("x"), type: "image/png", name: "b.png" }, ablegen)).rejects.toThrow(/kaputt/);
  });

  it("andere Anzeigengruppe nur aus derselben Kampagne; falsche Eingaben legen nichts an", async () => {
    const ok = fakeMeta();
    const r = await anzeigenAnlegen(ok.meta, { adAccountId: KONTO, campaignId: KAMPAGNE, vorlageAdId: "ad1", adSetId: "set2", kurzname: "x", texte: texte.slice(0, 1), bilder: ["abcdef0123456789abcdef0123456789"], dateien: [], jetzt: JETZT }, ablegen);
    expect(r.angelegt.map((a) => a.adSetId)).toEqual(["set2"]);

    const fremd = fakeMeta({ adSetCampaign: "andere" });
    const r2 = await anzeigenAnlegen(fremd.meta, { adAccountId: KONTO, campaignId: KAMPAGNE, vorlageAdId: "ad1", adSetId: "set2", kurzname: "x", texte, bilder: ["abcdef0123456789abcdef0123456789"], dateien: [] }, ablegen);
    expect(r2.error).toMatch(/Anzeigengruppe/);
    expect(fremd.posts).toEqual([]);

    const zuViel = fakeMeta();
    const r3 = await anzeigenAnlegen(zuViel.meta, { adAccountId: KONTO, campaignId: KAMPAGNE, vorlageAdId: "ad1", kurzname: "x", texte, bilder: ["aaaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbb", "cccccccccccccccc"], dateien: [{ bytes: Buffer.from("x"), type: "image/jpeg", name: "d.jpg" }] }, ablegen);
    expect(r3.error).toMatch(/Höchstens 3 Bilder/);
    expect(zuViel.posts).toEqual([]);

    const falscheKampagne = fakeMeta();
    const r4 = await anzeigenAnlegen(falscheKampagne.meta, { adAccountId: KONTO, campaignId: "123", vorlageAdId: "ad1", kurzname: "x", texte, bilder: ["abcdef0123456789abcdef0123456789"], dateien: [] }, ablegen);
    expect(r4.error).toMatch(/Kampagne/);
    expect(falscheKampagne.posts).toEqual([]);

    const unbekanntesBild = fakeMeta();
    const r5 = await anzeigenAnlegen(unbekanntesBild.meta, { adAccountId: KONTO, campaignId: KAMPAGNE, vorlageAdId: "ad1", kurzname: "x", texte, bilder: ["url:javascript:alert(1)"], dateien: [] }, ablegen);
    expect(r5.error).toMatch(/Bild/);
    expect(unbekanntesBild.posts).toEqual([]);
  });

  it("Aktivieren: nur die Anzeige, nur wenn pausiert", async () => {
    const { meta, posts } = fakeMeta();
    await expect(anzeigeAktivieren(meta, KONTO, "ad55")).resolves.toEqual({ name: "Neue Anzeige" });
    expect(posts).toEqual([{ path: "ad55", body: { status: "ACTIVE" } }]);
    await expect(anzeigeAktivieren(fakeMeta({ adStatus: "ACTIVE" }).meta, KONTO, "ad55")).rejects.toThrow(/schon aktiv/);
    await expect(anzeigeAktivieren(fakeMeta().meta, "999", "ad55")).rejects.toThrow(/Werbekonto/);
  });
});
