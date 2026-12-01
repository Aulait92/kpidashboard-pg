// Ops-Creatives (Ole, 26.11.2026): Sicherheitsnetz (nur pausiert, nur Werbekonto des Kunden), link_data-Aufbau (Bild,
// Texte, Formular), Textprüfung (keine Zusagen, Prozente, Sterne, Gedankenstriche) und Vorlagen.
import { describe, expect, it, vi } from "vitest";
import {
  bildUrlErlaubt,
  creativeFormat,
  creativeHtml,
  istKfz,
  KFZ_FOTO_MOTIVE,
  KFZ_LAYOUTS,
  KFZ_MARKE_MAX,
  KFZ_SUCHEN,
  KFZ_TITEL_WOERTER,
  kfzFotoPasst,
  kfzMotiv,
  markeKurz,
  neuesLinkData,
  pruefeAnzeige,
  pruefeText,
  STANDARD_FOTO,
  texteFuer,
  woerter,
} from "@/lib/kampagnen/anzeige-creative";
import type { MetaApi } from "@/lib/kampagnen/builder";
import { GESPERRTE_QUELLEN } from "@/lib/html-to-png";
import { anzeigeCreativeSetzen } from "@/lib/kampagnen/anzeige-creative-server";

const ALT = {
  link: "https://fb.me/",
  message: "Alter Text",
  name: "Alte Überschrift",
  image_hash: "alt123",
  picture: "https://scontent.xx.fbcdn.net/alt.jpg",
  image_url: "https://scontent.xx.fbcdn.net/alt.jpg",
  image_crops: { "100x100": [[0, 0], [10, 10]] },
  call_to_action: { type: "SIGN_UP", value: { lead_gen_form_id: "111", link: "https://fb.me/" } },
};

describe("pruefeAnzeige", () => {
  const ad = { account_id: "2711724662596278", status: "PAUSED", name: "A", creative: { id: "c1" } };
  it("erlaubt pausierte Anzeige im eigenen Konto", () => {
    expect(pruefeAnzeige(ad, "act_2711724662596278")).toEqual({ ok: true, creativeId: "c1" });
    expect(pruefeAnzeige(ad, "2711724662596278").ok).toBe(true);
  });
  it("lehnt fremdes Konto, aktive Anzeige und fehlendes Creative ab", () => {
    expect(pruefeAnzeige(ad, "act_999").ok).toBe(false);
    expect(pruefeAnzeige({ ...ad, status: "ACTIVE" }, "act_2711724662596278")).toEqual({ ok: false, error: "Anzeige ist nicht pausiert (ACTIVE)." });
    expect(pruefeAnzeige({ ...ad, creative: undefined }, "act_2711724662596278").ok).toBe(false);
  });
});

describe("neuesLinkData", () => {
  it("nur erlaubte Felder (Meta 1443051): Hash, Link, Texte, Knopf mit Formular", () => {
    expect(neuesLinkData(ALT, {})).toEqual({
      image_hash: "alt123",
      link: "https://fb.me/",
      message: "Alter Text",
      name: "Alte Überschrift",
      call_to_action: { type: "SIGN_UP", value: { lead_gen_form_id: "111" } },
    });
  });
  it("tauscht Bild (Hash), Texte und Formular", () => {
    const ld = neuesLinkData(ALT, { bildRef: "neu456", message: "Neu", headline: "Kopf", description: "Beschr", formId: "222" });
    expect(ld).toEqual({ image_hash: "neu456", link: "https://fb.me/", message: "Neu", name: "Kopf", description: "Beschr", call_to_action: { type: "SIGN_UP", value: { lead_gen_form_id: "222" } } });
    expect(ALT.call_to_action.value.lead_gen_form_id).toBe("111");
  });
  it("Bild per Adresse (picture) ohne Hash; Hash des Creatives als Ersatz", () => {
    const ld = neuesLinkData(ALT, { bildRef: "url:https://r2.example/x.jpg" });
    expect(ld.picture).toBe("https://r2.example/x.jpg");
    expect(ld.image_hash).toBeUndefined();
    expect(neuesLinkData({ link: "x", picture: "https://p" }, {}, "ch1")).toEqual({ image_hash: "ch1", link: "x" });
  });
  it("Formular ohne bisherigen Knopf", () => {
    expect(neuesLinkData({ link: "x" }, { formId: "9" }).call_to_action).toEqual({ type: "SIGN_UP", value: { lead_gen_form_id: "9" } });
  });
});

describe("Texte", () => {
  it("blockt Zusagen, Prozente, Sterne, Garantie", () => {
    for (const t of ["Wir zahlen garantiert", "Zahlt immer", "Bis zu 100 % erstattet", "30% günstiger", "★★★★★", "Testsieger 2026"]) expect(pruefeText(t).ok).toBe(false);
  });
  it("ersetzt Gedankenstriche, Standardtexte gültig", () => {
    expect(pruefeText("Schutz – jetzt prüfen")).toEqual({ ok: true, text: "Schutz, jetzt prüfen" });
    for (const l of ["frage", "balken", "leo", "ohne"] as const) expect(texteFuer(l).ok).toBe(true);
    const t = texteFuer("leo", { titel: "Das ist Mia.", blasen: "Eins|Zwei|Drei" });
    expect(t.ok && t.texte).toMatchObject({ titel: "Das ist Mia.", blasen: ["Eins", "Zwei", "Drei"] });
    expect(texteFuer("frage", { badge: "100 % Schutz" }).ok).toBe(false);
  });
});

describe("Bild-Adressen und Vorlage", () => {
  it("nur https, nie Meta", () => {
    expect(bildUrlErlaubt("https://images.pexels.com/a.jpg", GESPERRTE_QUELLEN)).toBe(true);
    expect(bildUrlErlaubt("http://x.de/a.jpg", GESPERRTE_QUELLEN)).toBe(false);
    expect(bildUrlErlaubt("https://scontent.xx.fbcdn.net/a.jpg", GESPERRTE_QUELLEN)).toBe(false);
  });
  it("escaped Texte, setzt Marke und Farbe", () => {
    const t = texteFuer("balken", { balken: "<b>Hallo</b>" });
    const html = creativeHtml({ layout: "balken", fotoSrc: "data:image/png;base64,AA", texte: t.ok ? t.texte : {}, marke: "Tierfairgleich", farbe: "#123456" });
    expect(html).toContain("&lt;b&gt;Hallo&lt;/b&gt;");
    expect(html).toContain("Tierfairgleich");
    expect(html).toContain("--akzent:#123456");
    expect(creativeHtml({ layout: "ohne", fotoSrc: "x", texte: {}, farbe: "red;}" })).toContain("--akzent:#E8742A");
  });
});

describe("Kfz-Vorlagen (Ole, 01.12.2026)", () => {
  it("erkennt Kfz an Produkt, Kampagnen- und Anzeigennamen", () => {
    expect(istKfz("Kfz")).toBe(true);
    expect(istKfz(null, "PG | Kfz | 2026-11-21 | beitrag-gestiegen")).toBe(true);
    expect(istKfz("Autoversicherung")).toBe(true);
    expect(istKfz("", "Lohmann Fahrzeugversicherung")).toBe(true);
    expect(istKfz("PKW Wechsel")).toBe(true);
    expect(istKfz("Tier", "PG | Tier | 2026-11-21 | tierarztkosten", "")).toBe(false);
    expect(istKfz("Hausrat", "automatisch erstellt")).toBe(false);
    expect(istKfz(null, undefined)).toBe(false);
  });

  it("Standardtexte gültig, Längen und Wortzahl werden geprüft statt abgeschnitten", () => {
    for (const l of KFZ_LAYOUTS) {
      const t = texteFuer(l);
      expect(t.ok).toBe(true);
      if (t.ok) expect(woerter(t.texte.titel ?? "")).toBeLessThanOrEqual(KFZ_TITEL_WOERTER);
    }
    const t = texteFuer("kfz-auto", { titel: "Kfz-Beitrag gestiegen?", sprechblase: "Wir vergleichen – persönlich.", badge: "Termin per WhatsApp", blasen: ["x"], balken: "y" });
    expect(t.ok && t.texte).toEqual({ titel: "Kfz-Beitrag gestiegen?", sprechblase: "Wir vergleichen, persönlich.", badge: "Termin per WhatsApp" });
    expect(texteFuer("kfz-rechnung", { titel: "x".repeat(33) })).toEqual({ ok: false, error: "titel: 33 Zeichen, höchstens 32 (kfz-rechnung)." });
    // Aufhänger höchstens 6 Wörter (Bindestrich-Wörter zählen als eins)
    expect(texteFuer("kfz-auto", { titel: "Ja, ist das so ok für Sie?" })).toEqual({ ok: false, error: "titel: 7 Wörter, höchstens 6 (kfz-auto)." });
    expect(texteFuer("kfz-auto", { titel: "Kfz-Beitrag mal prüfen lassen?" }).ok).toBe(true);
    expect(texteFuer("kfz-auto", { badge: "Jetzt Termin per WhatsApp" }).ok).toBe(false);
    expect(texteFuer("kfz-auto", { sprechblase: "a".repeat(61) }).ok).toBe(false);
    expect(texteFuer("kfz-mix", { blasen: "Eins|Zwei|Drei" }).ok).toBe(true);
    expect(texteFuer("kfz-mix", { blasen: ["Eins", "Zwei"] }).ok).toBe(false);
    expect(texteFuer("kfz-mix", { blasen: ["Eins", "Zwei", "x".repeat(27)] }).ok).toBe(false);
    expect(texteFuer("kfz-mix", { titel: "Mit Garantie günstig" }).ok).toBe(false);
    expect(texteFuer("kfz-rechnung", { badge: "30% sparen" }).ok).toBe(false);
  });

  it("Format: Kfz im Hochformat 4:5, Tier bleibt quadratisch", () => {
    for (const l of KFZ_LAYOUTS) expect(creativeFormat(l)).toEqual({ width: 1080, height: 1350 });
    for (const l of ["frage", "balken", "leo", "ohne"] as const) expect(creativeFormat(l)).toEqual({ width: 1080, height: 1080 });
    const t = texteFuer("kfz-auto");
    expect(creativeHtml({ layout: "kfz-auto", fotoSrc: "x", texte: t.ok ? t.texte : {} })).toContain("height:1350px");
    expect(creativeHtml({ layout: "frage", fotoSrc: "x", texte: {} })).toContain("height:1080px");
  });

  it("kurzer Absender: nie der lange Kundenname, höchstens 22 Zeichen", () => {
    const lang = "Allianz Versicherung Henrik Lohmann Generalvertretung";
    expect(markeKurz(lang)).toBe("Henrik Lohmann");
    expect(markeKurz(lang, "Henrik Lohmann")).toBe("Henrik Lohmann");
    expect(markeKurz("Allianz Generalvertretung Meier GmbH")).toBe("Meier");
    expect(markeKurz("Versicherungsbüro Sonnberg")).toBe("Sonnberg");
    expect(markeKurz("Agentur Susanne Meier")).toBe("Susanne Meier");
    expect(markeKurz("Kannapinn Versicherungen", "Allianz Agentur")).toBe("Kannapinn");
    expect(markeKurz("Tierfairgleich")).toBe("Tierfairgleich");
    expect(markeKurz("Allianz Versicherung Hans-Joachim Maximilian Lohmann-Schulte Hauptvertretung").length).toBeLessThanOrEqual(KFZ_MARKE_MAX);
    for (const n of [lang, "ERGO Hauptvertretung Dr. Friedrich-Wilhelm von Hohenstein", "HUK-COBURG Kundendienstbüro Ali Yilmaz"]) {
      const k = markeKurz(n);
      expect(k.length).toBeGreaterThan(1);
      expect(k.length).toBeLessThanOrEqual(KFZ_MARKE_MAX);
      expect(k).not.toMatch(/allianz|ergo\b|versicherung|vertretung/i);
    }
    // Im Bild wird immer gekürzt, auch wenn der lange Name ankommt (z. B. Ops-Aktion mit Kundenname)
    const t = texteFuer("kfz-auto");
    const html = creativeHtml({ layout: "kfz-auto", fotoSrc: "x", texte: t.ok ? t.texte : {}, marke: lang });
    expect(html).toContain("<span>Henrik Lohmann</span>");
    expect(html).not.toMatch(/Generalvertretung|Allianz/);
  });

  it("Absender nie oben rechts, Wichtiges im mittleren Quadrat (Sicherheitszone für 1:1)", () => {
    for (const layout of KFZ_LAYOUTS) {
      const t = texteFuer(layout);
      const html = creativeHtml({ layout, fotoSrc: "x", texte: t.ok ? t.texte : {}, marke: "Henrik Lohmann" });
      // Kopfbereich beginnt unterhalb von 135 px (1350 − 1080) / 2, Knopf endet oberhalb von 1215 px
      expect(html).toMatch(/\.k-oben\{position:absolute;left:64px;right:64px;top:150px/);
      expect(html).not.toMatch(/\.k-marke\{[^}]*right:/);
      expect(html).toMatch(/bottom:150px/);
    }
  });

  it("drei verschiedene Ideen: Schreiben, Text-Sticker auf Foto, Schritte mit Handy-Chat", () => {
    const html = (layout: (typeof KFZ_LAYOUTS)[number], texte?: Record<string, unknown>) => {
      const t = texteFuer(layout, texte);
      return creativeHtml({ layout, fotoSrc: "data:image/png;base64,AA", texte: t.ok ? t.texte : {}, marke: "Meier <i>Söhne" });
    };
    const rechnung = html("kfz-rechnung");
    expect(rechnung).toContain("Beitragsanpassung");
    expect(rechnung).toContain("Neuer Beitrag ab 1. Januar");
    expect(rechnung).toContain("Jetzt prüfen lassen");
    expect(rechnung).not.toMatch(/\d\s*€|€\s*\d|EUR|Ihr neuer Beitrag/);
    const auto = html("kfz-auto", { titel: "Kfz-Versicherung prüfen lassen?" });
    expect(auto).toContain('class="sticker"');
    // Bindestrich-Wörter brechen nicht um
    expect(auto).toContain('<span class="nw">Kfz-Versicherung</span>');
    const mix = html("kfz-mix");
    expect(mix).toContain('class="handy wa"'); // WhatsApp im Schritt: grüner Chat
    expect(mix).toContain("<b>Meier &lt;i&gt;Söhne</b>"); // Absender im Chat-Kopf
    expect(mix.match(/class="m-nr"/g)).toHaveLength(3);
    expect(html("kfz-mix", { blasen: ["Formular ausfüllen", "Rückruf erhalten", "Tarif vergleichen"] })).toContain('class="handy"');
    for (const h of [rechnung, auto, mix]) {
      expect(h).toContain("Meier &lt;i&gt;Söhne");
      expect(h).toContain("--akzent:#0A4FA3");
      expect(h).not.toMatch(/ellipse|Leo|leo|Tierarzt|Nunito/);
      expect(h).not.toContain('d="M6 3v6a5 5 0 0010 0V3"'); // Stethoskop
      expect(h).not.toMatch(/allianz/i);
    }
    const t = texteFuer("kfz-auto");
    expect(creativeHtml({ layout: "kfz-auto", fotoSrc: "x", texte: t.ok ? t.texte : {}, farbe: "#123456" })).toContain("--akzent:#123456");
    expect(creativeHtml({ layout: "kfz-auto", fotoSrc: "x", texte: t.ok ? t.texte : {} })).not.toContain('class="k-marke"'); // ohne Marke keine Plakette
    // Tier-Vorlagen unverändert: Pfote und Orange bleiben
    expect(creativeHtml({ layout: "balken", fotoSrc: "x", texte: {}, marke: "Tierfairgleich" })).toMatch(/ellipse[\s\S]*--akzent:#E8742A|--akzent:#E8742A[\s\S]*ellipse/);
    expect(creativeHtml({ layout: "frage", fotoSrc: "x", texte: {}, marke: "Tierfairgleich" })).toContain("Tierfairgleich");
  });

  it("Fotos: feste Motive je Layout mit Mensch, Treffer werden am Alternativtext geprüft", () => {
    for (const l of KFZ_LAYOUTS) {
      expect(KFZ_FOTO_MOTIVE[l].length).toBeGreaterThanOrEqual(3);
      expect(STANDARD_FOTO[l]).toEqual(KFZ_FOTO_MOTIVE[l][0]);
      for (const m of KFZ_FOTO_MOTIVE[l]) {
        expect(m.brief).toMatch(/no logos/);
        expect(m.brief).toMatch(/woman|man|person|couple|family/i);
        expect(kfzMotiv(l, m.suche)).toEqual(m);
      }
    }
    expect(KFZ_SUCHEN).toContain("woman driving car smiling");
    expect(kfzMotiv("kfz-auto", "woman reading letter at home")).toBeNull(); // Motiv eines anderen Layouts
    expect(kfzMotiv("kfz-auto", "car highway")).toBeNull();
    // Passende Treffer
    expect(kfzFotoPasst("kfz-auto", "Woman Driving a Car")).toBe(true);
    expect(kfzFotoPasst("kfz-auto", "Shallow Focus Car Key held by a Man")).toBe(true);
    expect(kfzFotoPasst("kfz-rechnung", "Woman sitting and checking letters")).toBe(true);
    expect(kfzFotoPasst("kfz-mix", "Photo Of Man Using Smartphone")).toBe(true);
    // Fehlgriffe aus dem ersten Lauf (Ole, 01.12.2026) und andere Ausreißer
    expect(kfzFotoPasst("kfz-auto", "Ferris wheel next to a parking lot with cars")).toBe(false);
    expect(kfzFotoPasst("kfz-auto", "Close-up of a car dashboard clock")).toBe(false);
    expect(kfzFotoPasst("kfz-auto", "Aerial view of a highway with cars")).toBe(false);
    expect(kfzFotoPasst("kfz-auto", "Red sports car on the road")).toBe(false); // ohne Mensch
    expect(kfzFotoPasst("kfz-auto", "Woman driving a vintage convertible")).toBe(false);
    expect(kfzFotoPasst("kfz-auto", "Man standing next to crashed car after accident")).toBe(false);
    expect(kfzFotoPasst("kfz-rechnung", "Woman reading a book on the sofa")).toBe(false);
    expect(kfzFotoPasst("kfz-mix", "Woman driving a car")).toBe(false); // falsches Motiv fürs Layout
    expect(kfzFotoPasst("kfz-auto", "")).toBe(false);
    expect(kfzFotoPasst("kfz-auto", null)).toBe(false);
  });
});

describe("anzeigeCreativeSetzen", () => {
  function fakeApi(status = "PAUSED", konto = "2711724662596278") {
    const post = vi.fn(async (path: string, _body: Record<string, unknown>) => (void _body, path.endsWith("/adimages") ? { images: { x: { hash: "h1" } } } : { id: "neu1" }));
    const api: MetaApi = {
      get: vi.fn(async (path: string) => {
        if (path === "ad1") return { account_id: konto, status, name: "Anzeige 1", creative: { id: "c1" } };
        if (path === "c1") return { name: "Creative", object_story_spec: { page_id: "p1", link_data: ALT } };
        if (path === "p1") return { access_token: "pt" };
        if (path === "f1") return { id: "f1", status: "ACTIVE", page: { id: "p1" } };
        if (path === "f2") return { id: "f2", status: "ACTIVE", page: { id: "andere" } };
        throw new Error(path);
      }) as MetaApi["get"],
      post: post as MetaApi["post"],
      del: vi.fn(),
    };
    return { api, post };
  }
  it("lädt Bild hoch, legt Creative an und verknüpft die Anzeige, ohne Status", async () => {
    const { api, post } = fakeApi();
    const r = await anzeigeCreativeSetzen({ act: "act_2711724662596278", adId: "ad1", imageUrl: "https://r2.example/a.jpg", formId: "f1", headline: "Kopf" }, api);
    expect(r).toEqual({ adName: "Anzeige 1", creativeId: "neu1", geaendert: ["Bild", "Überschrift", "Formular"] });
    expect(post.mock.calls[0]).toEqual(["act_2711724662596278/adimages", { url: "https://r2.example/a.jpg" }]);
    const creative = post.mock.calls[1][1] as unknown as { object_story_spec: { link_data: Record<string, unknown> } };
    expect(creative.object_story_spec.link_data).toEqual({ image_hash: "h1", link: "https://fb.me/", message: "Alter Text", name: "Kopf", call_to_action: { type: "SIGN_UP", value: { lead_gen_form_id: "f1" } } });
    expect(post.mock.calls[2]).toEqual(["ad1", { creative: { creative_id: "neu1" } }]);
    for (const [, body] of post.mock.calls) expect(body).not.toHaveProperty("status");
  });
  it("bricht bei aktiver Anzeige, fremdem Konto und fremdem Formular ab, ohne etwas anzulegen", async () => {
    for (const [status, konto, formId] of [["ACTIVE", "2711724662596278", undefined], ["PAUSED", "1", undefined], ["PAUSED", "2711724662596278", "f2"]] as const) {
      const { api, post } = fakeApi(status, konto);
      await expect(anzeigeCreativeSetzen({ act: "act_2711724662596278", adId: "ad1", imageUrl: "https://r2.example/a.jpg", formId }, api)).rejects.toThrow();
      expect(post).not.toHaveBeenCalled();
    }
  });
});
