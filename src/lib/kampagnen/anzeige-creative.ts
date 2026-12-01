// Ops-Creatives für pausierte Meta-Anzeigen (Ole, 26.11.2026, CL Capital Living / Tierfairgleich: „Die KI-Bilder sind
// nicht gut“). Reine Teile ohne Server-Abhängigkeiten: Sicherheitsnetz, link_data-Aufbau, Textprüfung und die drei
// HTML-Vorlagen (1080 × 1080, Kfz 1080 × 1350) für echtes Foto plus Text-Overlay. Server-Teil: anzeige-creative-server.ts.

import { ohneGedankenstriche } from "@/lib/gedankenstriche";

export const LAYOUTS = ["frage", "balken", "leo", "ohne", "kfz-rechnung", "kfz-auto", "kfz-mix"] as const;
export type Layout = (typeof LAYOUTS)[number];

/** Eigene Kfz-Vorlagen (Ole, 01.12.2026: „baue eigene kfz-vorlagen für die bilder“): Auto statt Tier, ohne Pfote und Leo. */
export const KFZ_LAYOUTS = ["kfz-rechnung", "kfz-auto", "kfz-mix"] as const;
export type KfzLayout = (typeof KFZ_LAYOUTS)[number];
export const istKfzLayout = (l: string): l is KfzLayout => (KFZ_LAYOUTS as readonly string[]).includes(l);

/** Kfz-Kampagne? Erkennung am Produkt-Schlüssel bzw. Kampagnen- oder Anzeigennamen („PG | Kfz | …“, „Autoversicherung“). */
export function istKfz(...quellen: (string | null | undefined)[]): boolean {
  return quellen.some((q) => !!q && /kfz|\bauto(?!mat)|fahrzeug|\bpkw\b/i.test(q));
}

/**
 * Längen der Kfz-Vorlagen (Zeichen); längere Texte werden abgelehnt statt abgeschnitten. Gilt auch für „Mit KI füllen“.
 * Recherche 01.12.2026 (docs/recherche/2026-12-01-kfz-creatives.md): Aufhänger im Bild höchstens 6 Wörter, damit er auf
 * dem Handy in einem Blick lesbar ist; Unterzeile ein kurzer Satz, Knopf eine Handlung.
 */
export const KFZ_LIMITS: Record<KfzLayout, { titel: number; sprechblase?: number; badge?: number; blasen?: number }> = {
  "kfz-rechnung": { titel: 32, sprechblase: 60, badge: 22 },
  "kfz-auto": { titel: 32, sprechblase: 60, badge: 22 },
  "kfz-mix": { titel: 32, blasen: 26 },
};
/** Höchstens so viele Wörter im Aufhänger (Bindestrich-Wörter zählen als eins) */
export const KFZ_TITEL_WOERTER = 6;
export const woerter = (t: string) => t.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;
/** kfz-mix: genau so viele Schritte */
export const KFZ_PUNKTE = 3;

/** Kfz rendert im Hochformat 4:5 (Meta-Empfehlung für den Feed), Tier bleibt quadratisch. Wichtiges liegt im mittleren Quadrat. */
export const KFZ_FORMAT = { width: 1080, height: 1350 } as const;
export function creativeFormat(layout: Layout): { width: number; height: number } {
  return istKfzLayout(layout) ? { ...KFZ_FORMAT } : { width: 1080, height: 1080 };
}

/**
 * Kurzer Absender fürs Bild (Ole, 01.12.2026: „Allianz Versicherung Henrik Lohmann Generalvertretung“ wurde abgeschnitten).
 * Vorrang: Vermittler als Person („Henrik Lohmann“), sonst Kundenname ohne Versicherer- und Vertretungs-Zusätze, sonst
 * an der Wortgrenze gekürzt. Höchstens KFZ_MARKE_MAX Zeichen, nie ein Versicherer-Name allein.
 */
export const KFZ_MARKE_MAX = 22;
const ZUSATZ =
  /\b(allianz|ergo|axa|signal iduna|hdi|generali|zurich|r\+v|lvm|provinzial|devk|huk-coburg|huk(24)?|coburg|gothaer|barmenia|continentale|debeka|wwk|nürnberger|vgh|arag|helvetia|vhv|versicherung(en)?|versicherungsagentur|versicherungsbüro|kundendienstbüro|generalvertretung|hauptvertretung|generalagentur|vertretung|gmbh|ohg|kg|gbr|ug|e\.\s?k\.?|mbh|&\s*co\.?)(?![\p{L}\d])/giu;
export function markeKurz(name: string | null | undefined, vermittler?: string | null): string {
  const sauber = (s: string | null | undefined) =>
    (s ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^[^\p{L}\d]+|[^\p{L}\d.]+$/gu, "");
  const person = sauber(vermittler);
  // Person: 2 bis 3 Wörter, ohne Firmen- oder Versicherer-Zusatz
  if (person && /^\S+( \S+){1,2}$/.test(person) && !person.match(ZUSATZ) && person.length <= KFZ_MARKE_MAX) return person;
  const n = sauber(name);
  const ohne = sauber(
    n
      .replace(ZUSATZ, " ")
      .replace(/[,|·]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^(agentur|büro|buero)\s+(?=\S+\s+\S+)/i, ""),
  );
  const kandidat = ohne || n;
  if (kandidat.length <= KFZ_MARKE_MAX) return kandidat;
  // Zu lang: Vor- und Nachname, sonst nur der Nachname („Hans-Joachim Maximilian Lohmann-Schulte“ → „Lohmann-Schulte“)
  const teile = kandidat.split(" ");
  const erstes = teile[0];
  const letztes = teile[teile.length - 1];
  const vorUndNach = `${erstes} ${letztes}`;
  if (teile.length > 1 && vorUndNach.length <= KFZ_MARKE_MAX) return vorUndNach;
  return letztes.length <= KFZ_MARKE_MAX ? letztes : letztes.slice(0, KFZ_MARKE_MAX);
}

export type CreativeTexte = {
  /** Große Frage oben (Layout „frage“) bzw. Titel („leo“, z. B. „Das ist Leo.“) */
  titel?: string;
  /** Sprechblase unter der Frage (Layout „frage“) */
  sprechblase?: string;
  /** Runder Badge (Layout „frage“) */
  badge?: string;
  /** Nutzenleiste unten (Layout „frage“), 4 Punkte */
  nutzen?: string[];
  /** Balken unten (Layout „balken“) */
  balken?: string;
  /** Kleine Sprechblasen um das Tier (Layout „leo“), 3 bis 4 */
  blasen?: string[];
};

export const STANDARD_TEXTE: Record<Layout, CreativeTexte> = {
  frage: {
    titel: "2.500 € Tierarztkosten?",
    sprechblase: "Das geht schneller als man denkt, z. B. bei einer Zahnbehandlung.",
    badge: "Jetzt Schutz prüfen",
    nutzen: ["Umfassender Schutz", "Freie Tierarztwahl", "Persönliche Beratung", "Kostenfrei vergleichen"],
  },
  balken: { balken: "Schütze dich vor hohen Tierarztkosten!" },
  leo: { titel: "Das ist Leo.", blasen: ["Rundum gut abgesichert", "Kleiner Abenteurer", "Tarif vom Makler verglichen", "Jederzeit erreichbar"] },
  ohne: {},
  "kfz-rechnung": { titel: "Beitragserhöhung bekommen?", sprechblase: "Lassen Sie Ihren Kfz-Tarif prüfen.", badge: "Jetzt prüfen lassen" },
  "kfz-auto": { titel: "Kfz-Versicherung prüfen lassen?", sprechblase: "Persönlicher Vergleich, Termin per WhatsApp.", badge: "Termin wählen" },
  "kfz-mix": { titel: "Kfz-Check in 3 Schritten", blasen: ["Formular ausfüllen", "Termin per WhatsApp", "Tarif vergleichen lassen"] },
};

/**
 * Kfz-Fotos nur aus einer festen Liste (Ole, 01.12.2026: Tacho-Nahaufnahme, Riesenrad und Autobahn von oben passten nicht).
 * Menschen statt nur Auto (Gesichter halten den Blick), Alltag statt Hochglanz. „suche“ geht an Pexels/Unsplash, „brief“ an
 * das KI-Foto (Rückfall), beides auf das Layout zugeschnitten: kfz-rechnung braucht Platz rechts unten für den Brief,
 * kfz-auto ein Gesicht im mittleren Drittel, kfz-mix eine Person mit Handy.
 */
const BRIEF_ENDE = "candid and authentic, natural daylight, modern German everyday setting, no visible text, no logos, no brand names, no license plates, vertical 4:5 composition";
export const KFZ_FOTO_MOTIVE: Record<KfzLayout, readonly { suche: string; brief: string }[]> = {
  "kfz-rechnung": [
    { suche: "woman reading letter at home", brief: `Woman in her 30s sitting at a kitchen table at home, reading a printed letter with a slightly puzzled expression, face clearly visible in the left half of the frame, ${BRIEF_ENDE}` },
    { suche: "man reading document at kitchen table", brief: `Man in his 40s at a kitchen table reading a printed document, thoughtful expression, coffee cup next to him, face in the left half of the frame, ${BRIEF_ENDE}` },
    { suche: "couple reading bill at home", brief: `Couple in their 30s on a sofa at home looking at a printed letter together, calm and attentive, faces in the upper left part of the frame, ${BRIEF_ENDE}` },
  ],
  "kfz-auto": [
    { suche: "woman driving car smiling", brief: `Smiling woman in her 30s in the driver seat of a compact car, hands on the steering wheel, seen through the open side window, face in the middle third of the frame, ${BRIEF_ENDE}` },
    { suche: "man driving car smiling", brief: `Relaxed man in his 40s driving a family car, smiling, seen from the passenger seat, face in the middle third of the frame, ${BRIEF_ENDE}` },
    { suche: "man holding car keys", brief: `Man in his 30s standing next to his parked compact car in a residential street, holding the car key and smiling into the camera, face in the middle third of the frame, ${BRIEF_ENDE}` },
    { suche: "young woman sitting in car", brief: `Young woman sitting in the driver seat of a parked car with the door open, relaxed smile, face in the middle third of the frame, ${BRIEF_ENDE}` },
    { suche: "family car driveway", brief: `Family with a child loading a compact car in front of a house, happy and relaxed, faces visible in the middle third of the frame, ${BRIEF_ENDE}` },
  ],
  "kfz-mix": [
    { suche: "smiling man with smartphone", brief: `Man in his 30s on a sofa at home typing a message on his smartphone, slight smile, face and phone in the upper half of the frame, ${BRIEF_ENDE}` },
    { suche: "smiling woman with smartphone", brief: `Woman in her 30s at home holding a smartphone and typing a message, relaxed smile, face and phone in the upper half of the frame, ${BRIEF_ENDE}` },
    { suche: "person using smartphone in car", brief: `Person sitting in a parked car holding a smartphone and reading a message, smiling, face in the upper half of the frame, ${BRIEF_ENDE}` },
  ],
};
function kfzStandardFoto(l: KfzLayout): { suche: string; brief: string } {
  return { ...KFZ_FOTO_MOTIVE[l][0] };
}
/** Alle erlaubten Kfz-Suchbegriffe (Schema-enum für „Mit KI füllen“) */
export const KFZ_SUCHEN = [...new Set(Object.values(KFZ_FOTO_MOTIVE).flatMap((m) => m.map((x) => x.suche)))];
export const kfzMotiv = (layout: KfzLayout, suche: string) => KFZ_FOTO_MOTIVE[layout].find((m) => m.suche === suche) ?? null;

// Treffer der Fotosuche am Alternativtext prüfen: Mensch plus Motiv des Layouts, nichts Unpassendes
const FOTO_MENSCH = /\b(wo)?m[ae]n\b|\bperson|\bpeople\b|\bcouple\b|\bgirl\b|\bguy\b|\blady\b|\bfamily\b|\bdriver\b|\bfather\b|\bmother\b|\bhusband\b|\bwife\b|\bfriends?\b|\bhands?\b/i;
const FOTO_MOTIV: Record<KfzLayout, RegExp> = {
  "kfz-rechnung": /\b(letters?|documents?|papers?|mail|bills?|invoices?|envelopes?|paperwork|reading)\b/i,
  "kfz-auto": /\b(cars?|vehicles?|driv(e|es|ing|er)|steering|car keys?|keys?)\b/i,
  "kfz-mix": /\b(smartphones?|phones?|cellphones?|mobile|texting|messag(e|es|ing))\b/i,
};
const FOTO_FALSCH =
  /\b(ferris|amusement|carnival|funfair|clock|speedometer|dashboard close|toy|miniature|model car|lego|rac(e|ing)\b|aerial|drone|highway|motorway|traffic jam|parking lot|crash|accident|wreck|damage|police|ambulance|vintage|classic car|retro|convertible|cabrio|sports car|supercar|luxury|mercedes|bmw|audi|porsche|tesla|ferrari|lamborghini|volkswagen|toyota|ford|jeep|lexus|logo|night|silhouette|funeral|sad|crying|angry|hospital|book|novel|newspaper|magazine)/i;
/** Passt ein Foto (Alternativtext der Bildsuche) zum Kfz-Layout? Ohne Text: nein. */
export function kfzFotoPasst(layout: KfzLayout, alt: string | null | undefined): boolean {
  const t = (alt ?? "").trim();
  if (!t) return false;
  return FOTO_MENSCH.test(t) && FOTO_MOTIV[layout].test(t) && !FOTO_FALSCH.test(t);
}

/** Foto-Ideen je Layout (Suche bei Pexels/Unsplash bzw. Bild-Brief für die KI), angelehnt an Oles Beispiele. */
export const STANDARD_FOTO: Record<Layout, { suche: string; brief: string }> = {
  frage: {
    suche: "two kittens paper bag",
    brief: "Close-up photo of two cute kittens peeking out of a brown paper bag, looking straight into the camera, warm natural window light, cozy home, soft background",
  },
  balken: {
    suche: "maine coon cat grass",
    brief: "Majestic Maine Coon cat lying on a green summer meadow, looking into the camera, golden hour sunlight, shallow depth of field",
  },
  leo: {
    suche: "curious tabby cat",
    brief: "Curious young tabby cat looking up into the camera with big eyes, close-up portrait, bright natural daylight, light neutral home background",
  },
  ohne: {
    suche: "ginger white cat sunlight",
    brief: "Red and white cat sitting in warm sunlight by a window, looking into the camera, natural light, calm cozy mood",
  },
  "kfz-rechnung": kfzStandardFoto("kfz-rechnung"),
  "kfz-auto": kfzStandardFoto("kfz-auto"),
  "kfz-mix": kfzStandardFoto("kfz-mix"),
};

// Keine Zusagen, Prozente, Sterne, Siegel (Ole, 26.11.2026; AGENTS.md: nie „Garantie“, keine Versprechen)
const VERBOTEN: [RegExp, string][] = [
  [/garant/i, "„Garantie“"],
  [/zahlt\s+immer|immer\s+bezahlt|übernimmt\s+(immer|alles)|100\s*%/i, "Leistungszusage"],
  [/\d\s*%|prozent/i, "Prozentangabe"],
  [/[★☆⭐]|\bsterne?\b|testsieger|siegel|bewertung|\bnote\s+\d/i, "Bewertung/Siegel"],
];

/** Text bereinigen (Gedankenstriche) und auf verbotene Aussagen prüfen. */
export function pruefeText(t: string): { ok: true; text: string } | { ok: false; error: string } {
  const text = ohneGedankenstriche(t.replace(/\s+/g, " ").trim());
  for (const [re, was] of VERBOTEN) if (re.test(text)) return { ok: false, error: `Nicht erlaubt (${was}): ${text.slice(0, 80)}` };
  return { ok: true, text };
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);
const liste = (v: unknown, max: number, n: number) =>
  Array.isArray(v) ? v.map((x) => str(x, max)).filter((x): x is string => !!x).slice(0, n) : typeof v === "string" && v.trim() ? v.split("|").map((x) => x.trim().slice(0, max)).filter(Boolean).slice(0, n) : undefined;

/** Texte für ein Layout: Standard, überschrieben durch Eingaben; alles geprüft. */
export function texteFuer(layout: Layout, eingabe: Record<string, unknown> = {}): { ok: true; texte: CreativeTexte } | { ok: false; error: string } {
  if (istKfzLayout(layout)) return kfzTexteFuer(layout, eingabe);
  const basis = STANDARD_TEXTE[layout];
  const roh: CreativeTexte = {
    titel: str(eingabe.titel, 60) || basis.titel,
    sprechblase: str(eingabe.sprechblase, 110) || basis.sprechblase,
    badge: str(eingabe.badge, 30) || basis.badge,
    nutzen: liste(eingabe.nutzen, 28, 4) ?? basis.nutzen,
    balken: str(eingabe.balken, 70) || basis.balken,
    blasen: liste(eingabe.blasen, 32, 4) ?? basis.blasen,
  };
  const out: CreativeTexte = {};
  for (const k of ["titel", "sprechblase", "badge", "balken"] as const) {
    const v = roh[k];
    if (!v) continue;
    const r = pruefeText(v);
    if (!r.ok) return r;
    out[k] = r.text;
  }
  for (const k of ["nutzen", "blasen"] as const) {
    const v = roh[k];
    if (!v) continue;
    const geprueft: string[] = [];
    for (const x of v) {
      const r = pruefeText(x);
      if (!r.ok) return r;
      geprueft.push(r.text);
    }
    out[k] = geprueft;
  }
  return { ok: true, texte: out };
}

/** Kfz-Vorlagen: nur die Felder des Layouts, Längen geprüft (kein Abschneiden mitten im Wort). */
function kfzTexteFuer(layout: KfzLayout, eingabe: Record<string, unknown>): { ok: true; texte: CreativeTexte } | { ok: false; error: string } {
  const basis = STANDARD_TEXTE[layout];
  const limits = KFZ_LIMITS[layout];
  const out: CreativeTexte = {};
  for (const k of ["titel", "sprechblase", "badge"] as const) {
    const max = limits[k];
    if (!max) continue;
    const roh = typeof eingabe[k] === "string" && (eingabe[k] as string).trim() ? (eingabe[k] as string) : basis[k];
    if (!roh) continue;
    const r = pruefeText(roh);
    if (!r.ok) return r;
    if (r.text.length > max) return { ok: false, error: `${k}: ${r.text.length} Zeichen, höchstens ${max} (${layout}).` };
    if (k === "titel" && woerter(r.text) > KFZ_TITEL_WOERTER) return { ok: false, error: `titel: ${woerter(r.text)} Wörter, höchstens ${KFZ_TITEL_WOERTER} (${layout}).` };
    out[k] = r.text;
  }
  if (limits.blasen) {
    const max = limits.blasen;
    const roh = Array.isArray(eingabe.blasen) ? eingabe.blasen : typeof eingabe.blasen === "string" && eingabe.blasen.trim() ? eingabe.blasen.split("|") : null;
    const liste = roh ? roh.map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean) : (basis.blasen ?? []);
    if (liste.length !== KFZ_PUNKTE) return { ok: false, error: `blasen: genau ${KFZ_PUNKTE} Punkte nötig (${layout}).` };
    const geprueft: string[] = [];
    for (const x of liste) {
      const r = pruefeText(x);
      if (!r.ok) return r;
      if (r.text.length > max) return { ok: false, error: `blasen: „${r.text}“ ${r.text.length} Zeichen, höchstens ${max} (${layout}).` };
      geprueft.push(r.text);
    }
    out.blasen = geprueft;
  }
  return { ok: true, texte: out };
}

// ─── Sicherheitsnetz und Meta-Payload ────────────────────────────────

export type AnzeigeInfo = { account_id: string; status: string; name: string; creative?: { id: string } };

/** Nur pausierte Anzeigen im Werbekonto des Kunden, mit Creative. */
export function pruefeAnzeige(ad: AnzeigeInfo, act: string): { ok: true; creativeId: string } | { ok: false; error: string } {
  const konto = act.startsWith("act_") ? act : `act_${act}`;
  if (`act_${String(ad.account_id).replace(/^act_/, "")}` !== konto) return { ok: false, error: "Anzeige gehört nicht zum Werbekonto des Kunden." };
  if (ad.status !== "PAUSED") return { ok: false, error: `Anzeige ist nicht pausiert (${ad.status}).` };
  if (!ad.creative?.id) return { ok: false, error: "Anzeige ohne Creative." };
  return { ok: true, creativeId: ad.creative.id };
}

export type LinkDataAenderung = {
  /** Ergebnis von bildFuerAnzeige: Bild-Hash oder „url:…“ */
  bildRef?: string;
  message?: string;
  headline?: string;
  description?: string;
  formId?: string;
};

/**
 * Neues link_data, nur aus Feldern, die Meta beim Anlegen annimmt (Live-Fehler 1443051 „ObjectStorySpec“, 26.11.2026:
 * das GET liefert u. a. picture/image_url zusätzlich zum image_hash): image_hash bzw. picture, link, message, name,
 * description, call_to_action {type, value: {lead_gen_form_id}}. Geändertes wird ersetzt, der Rest bleibt.
 * altHash: image_hash des Creatives selbst, falls link_data keinen hat.
 */
export function neuesLinkData(alt: Record<string, unknown>, a: LinkDataAenderung, altHash?: string): Record<string, unknown> {
  const s = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
  const ld: Record<string, unknown> = {};
  const ref = a.bildRef ?? (s(alt.image_hash) ?? s(altHash) ?? (s(alt.picture) ? `url:${alt.picture as string}` : undefined));
  if (ref) {
    if (ref.startsWith("url:")) ld.picture = ref.slice(4);
    else ld.image_hash = ref;
  }
  for (const [k, v] of [["link", s(alt.link)], ["message", a.message || s(alt.message)], ["name", a.headline || s(alt.name)], ["description", a.description || s(alt.description)]] as const) {
    if (v) ld[k] = v;
  }
  const cta = (alt.call_to_action ?? {}) as { type?: string; value?: { lead_gen_form_id?: unknown } };
  const formId = a.formId || s(cta.value?.lead_gen_form_id);
  if (formId || cta.type) ld.call_to_action = { type: cta.type ?? "SIGN_UP", ...(formId ? { value: { lead_gen_form_id: formId } } : {}) };
  return ld;
}

/** Öffentliche Bild-Adresse: nur https, nie Meta (keine Bilder aus fremden Anzeigen). */
export function bildUrlErlaubt(raw: string, gesperrt: string[]): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  const host = u.hostname.toLowerCase();
  return !gesperrt.some((h) => host === h || host.endsWith(`.${h}`));
}

// ─── HTML-Vorlagen (1080 × 1080, Handy: große Schrift, starke Kontraste) ─────

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const ICONS = [
  // Schild mit Haken
  '<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5l8-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 12l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  // Stethoskop
  '<path d="M6 3v6a5 5 0 0010 0V3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M11 14v2a5 5 0 0010 0v-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="21" cy="12" r="2" fill="none" stroke="currentColor" stroke-width="2"/>',
  // Person mit Sprechblase
  '<circle cx="9" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 21c0-4 3.1-6.5 7-6.5s7 2.5 7 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15 3h7v5h-4l-3 2V3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  // Waage
  '<path d="M12 3v18M7 21h10M4 7h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4 7l-3 6a3 3 0 006 0L4 7zM20 7l-3 6a3 3 0 006 0l-3-6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
];
const HAKEN = '<svg viewBox="0 0 24 24" width="30" height="30"><circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M7 12.5l3.2 3L17 8.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PFOTE =
  '<svg viewBox="0 0 24 24" width="26" height="26"><g fill="currentColor"><ellipse cx="6" cy="9" rx="2.2" ry="2.8"/><ellipse cx="10" cy="5.5" rx="2.2" ry="2.8"/><ellipse cx="14.5" cy="5.5" rx="2.2" ry="2.8"/><ellipse cx="18.5" cy="9" rx="2.2" ry="2.8"/><path d="M12 11c-3.5 0-6.5 4-6.5 6.5 0 2 1.6 3 3.3 3 1.3 0 2-.6 3.2-.6s1.9.6 3.2.6c1.7 0 3.3-1 3.3-3C18.5 15 15.5 11 12 11z"/></g></svg>';

export type VorlageEingabe = {
  layout: Layout;
  /** data:-URL oder erlaubte https-Adresse des Fotos */
  fotoSrc: string;
  texte: CreativeTexte;
  /** Marke, dezent (z. B. „Tierfairgleich“) */
  marke?: string;
  /** Akzentfarbe (Hex) */
  farbe?: string;
  /** CSS object-position des Fotos, z. B. „50% 30%“ */
  fotoPosition?: string;
};

const farbeOk = (f?: string, standard = "#E8742A") => (f && /^#[0-9a-f]{6}$/i.test(f) ? f : standard);
/** Neutrales Blau für Kfz (keine Versicherer-Markenfarbe), über farbe änderbar */
export const KFZ_FARBE = "#0A4FA3";
const posOk = (p?: string) => (p && /^\d{1,3}% \d{1,3}%$/.test(p) ? p : "50% 40%");

/** HTML für das Creative (Playwright rendert 1080 × 1080). */
export function creativeHtml(e: VorlageEingabe): string {
  if (istKfzLayout(e.layout)) return kfzHtml({ ...e, layout: e.layout });
  const farbe = farbeOk(e.farbe);
  const t = e.texte;
  const marke = e.marke ? `<div class="marke">${PFOTE}<span>${esc(e.marke)}</span></div>` : "";
  let inhalt = "";
  if (e.layout === "frage") {
    const nutzen = (t.nutzen ?? []).map((n, i) => `<div class="n"><svg viewBox="0 0 24 24" width="54" height="54">${ICONS[i % ICONS.length]}</svg><span>${esc(n)}</span></div>`).join("");
    inhalt = `
      <div class="oben-verlauf"></div>
      <h1 class="frage">${esc(t.titel ?? "")}</h1>
      ${t.sprechblase ? `<div class="blase-gross">${esc(t.sprechblase)}</div>` : ""}
      ${t.badge ? `<div class="badge"><span>${esc(t.badge)}</span></div>` : ""}
      ${marke.replace('class="marke"', 'class="marke marke-ueber-leiste"')}
      ${nutzen ? `<div class="leiste">${nutzen}</div>` : ""}`;
  } else if (e.layout === "balken") {
    inhalt = `${marke.replace('class="marke"', 'class="marke marke-oben"')}<div class="balken"><span>${esc(t.balken ?? "")}</span></div>`;
  } else if (e.layout === "leo") {
    const plaetze = ["b1", "b2", "b3", "b4"];
    const blasen = (t.blasen ?? []).map((b, i) => `<div class="klein ${plaetze[i]}">${HAKEN}<span>${esc(b)}</span></div>`).join("");
    inhalt = `<div class="oben-verlauf"></div><h1 class="leo">${esc(t.titel ?? "")}</h1>${blasen}${marke.replace('class="marke"', 'class="marke marke-unten"')}`;
  } else {
    inhalt = marke.replace('class="marke"', 'class="marke marke-unten"');
  }
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@700;800;900&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1080px;overflow:hidden;background:#222}
body{font-family:Nunito,"Helvetica Neue",Arial,sans-serif;color:#1d2433;position:relative;--akzent:${farbe}}
.foto{position:absolute;inset:0;width:1080px;height:1080px;object-fit:cover;object-position:${posOk(e.fotoPosition)}}
.oben-verlauf{position:absolute;left:0;right:0;top:0;height:420px;background:linear-gradient(180deg,rgba(0,0,0,.55),rgba(0,0,0,0))}
.frage{position:absolute;left:56px;right:56px;top:50px;font-size:94px;line-height:1.02;font-weight:900;color:#fff;letter-spacing:-1.5px;text-shadow:0 3px 18px rgba(0,0,0,.45)}
.blase-gross{position:absolute;left:56px;top:270px;max-width:620px;background:#fff;border-radius:34px;padding:26px 34px;font-size:38px;line-height:1.22;font-weight:800;box-shadow:0 10px 30px rgba(0,0,0,.25)}
.blase-gross:after{content:"";position:absolute;left:70px;bottom:-30px;border-width:32px 26px 0 0;border-style:solid;border-color:#fff transparent transparent transparent}
.badge{position:absolute;right:52px;top:430px;width:250px;height:250px;border-radius:50%;background:var(--akzent);color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;transform:rotate(-9deg);box-shadow:0 12px 30px rgba(0,0,0,.3);border:6px solid #fff}
.badge span{font-size:42px;line-height:1.08;font-weight:900;padding:0 26px}
.leiste{position:absolute;left:0;right:0;bottom:0;height:190px;background:rgba(255,255,255,.96);display:flex;align-items:center;justify-content:space-around;padding:0 18px}
.n{display:flex;flex-direction:column;align-items:center;gap:10px;width:250px;text-align:center;color:var(--akzent)}
.n span{color:#1d2433;font-size:29px;line-height:1.1;font-weight:800}
.marke{position:absolute;display:flex;align-items:center;gap:10px;padding:10px 20px;border-radius:999px;background:rgba(255,255,255,.88);color:var(--akzent);font-weight:900;font-size:30px;letter-spacing:.2px}
.marke span{color:#1d2433}
.marke-ueber-leiste{right:36px;bottom:212px}
.marke-oben{right:36px;top:36px}
.marke-unten{right:36px;bottom:36px}
.balken{position:absolute;left:0;right:0;bottom:0;min-height:230px;background:var(--akzent);display:flex;align-items:center;justify-content:center;padding:34px 64px;text-align:center}
.balken span{color:#fff;font-size:70px;line-height:1.08;font-weight:900;letter-spacing:-.5px}
.leo{position:absolute;left:56px;top:48px;font-size:104px;font-weight:900;color:#fff;letter-spacing:-1.5px;text-shadow:0 3px 18px rgba(0,0,0,.45)}
.klein{position:absolute;display:flex;align-items:center;gap:12px;background:#fff;border-radius:26px;padding:16px 24px;font-size:33px;line-height:1.15;font-weight:800;max-width:430px;box-shadow:0 8px 24px rgba(0,0,0,.22);color:#1d2433}
.klein svg{flex:none;color:var(--akzent)}
.klein:after{content:"";position:absolute;bottom:-20px;border-style:solid}
.b1{left:44px;top:330px}.b1:after{right:60px;border-width:22px 0 0 22px;border-color:#fff transparent transparent transparent}
.b2{right:44px;top:470px}.b2:after{left:60px;border-width:22px 22px 0 0;border-color:#fff transparent transparent transparent}
.b3{left:44px;top:700px}.b3:after{right:60px;border-width:22px 0 0 22px;border-color:#fff transparent transparent transparent}
.b4{right:44px;top:850px}.b4:after{left:60px;border-width:22px 22px 0 0;border-color:#fff transparent transparent transparent}
.b4~.marke-unten{bottom:auto;top:44px}
</style></head><body><img class="foto" src="${esc(e.fotoSrc)}" alt="">${inhalt}</body></html>`;
}

// ─── Kfz-Vorlagen (Ole, 01.12.2026, zweite Fassung nach Recherche) ──────────
// 1080 × 1350 (4:5). Alles Wichtige (Absender, Aufhänger, Knopf) liegt im mittleren Quadrat (y 135 bis 1215), damit auch
// ein 1:1-Zuschnitt (Karussell, rechte Spalte) nichts abschneidet; oben rechts bleibt frei (Häkchen im Admin, Meta-Menü).
// Drei klar verschiedene Ideen statt drei Varianten (Meta Andromeda wertet ähnliche Bilder als eines):
// - kfz-rechnung: großer Frage-Aufhänger, darunter ein echt wirkendes Schreiben „Beitragsanpassung“ (ohne Beträge,
//   ohne Versicherer) mit Markierung, Foto einer Person mit Brief, Knopf unten.
// - kfz-auto: Alltagsfoto mit Mensch und Auto, Aufhänger als Text-Sticker wie in Instagram (native Optik), Knopf unten.
// - kfz-mix: „So einfach geht's“: Foto oben, 3 nummerierte Schritte, Handy mit Chat (Absender im Chat-Kopf).
// Keine Versicherer-Logos oder -Farben, Absender nur als kurzer Name (markeKurz), Schrift Inter.

const svg = (inhalt: string, size: number) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inhalt}</svg>`;
const KFZ_ICON = {
  schild: '<path d="M12 2.5l7.5 2.8v5.6c0 4.8-3.2 8.9-7.5 10.6-4.3-1.7-7.5-5.8-7.5-10.6V5.3L12 2.5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  kalender: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  chat: '<path d="M20 11.5a8 8 0 01-11.6 7.1L4 20l1.4-4.2A8 8 0 1120 11.5z"/>',
  pfeil: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  hoch: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  haken: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
} as const;

/** Symbol im Knopf: Chat bei WhatsApp/Nachricht, Kalender bei Termin, sonst Pfeil. */
const ctaIcon = (t: string) => (/whatsapp|nachricht|chat|schreib/i.test(t) ? KFZ_ICON.chat : /termin/i.test(t) ? KFZ_ICON.kalender : KFZ_ICON.pfeil);

/**
 * Schriftgröße nach Länge (Stufen: [bis Zeichen, px]); bei begrenzter Breite zusätzlich so, dass das längste Wort in eine
 * Zeile passt (Inter extrafett ≈ 0,62 em je Zeichen), damit z. B. „Beitragserhöhung“ nicht mitten im Wort umbricht.
 */
function groesse(t: string, stufen: [number, number][], breite = 0): number {
  const px = (stufen.find(([n]) => t.length <= n) ?? stufen[stufen.length - 1])[1];
  const laengstes = Math.max(1, ...t.split(/\s+/).map((w) => w.length));
  return breite ? Math.min(px, Math.floor(breite / (laengstes * 0.62))) : px;
}

/** Titel escapen; Wörter mit Bindestrich („Kfz-Versicherung“) brechen nicht am Bindestrich um. */
const escTitel = (t: string) => esc(t).replace(/\S*-\S*/g, (w) => `<span class="nw">${w}</span>`);

/** Zwei Buchstaben für den Chat-Kopf („Henrik Lohmann“ → „HL“) */
export const initialen = (n: string) =>
  n
    .split(/[\s-]+/)
    .filter((w) => /^\p{Lu}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join("") || n.slice(0, 1).toUpperCase();

/** Aufhänger auf 2 Zeilen verteilen (Sticker-Optik): Umbruch an der Wortgrenze, die die Zeilen am gleichmäßigsten teilt. */
export function zweiZeilen(t: string): string[] {
  const w = t.split(/\s+/).filter(Boolean);
  if (w.length < 2 || t.length <= 14) return [t];
  let best = 1;
  let diff = Infinity;
  for (let i = 1; i < w.length; i++) {
    const d = Math.abs(w.slice(0, i).join(" ").length - w.slice(i).join(" ").length);
    if (d < diff) [best, diff] = [i, d];
  }
  return [w.slice(0, best).join(" "), w.slice(best).join(" ")];
}

function kfzHtml(e: VorlageEingabe & { layout: KfzLayout }): string {
  const farbe = farbeOk(e.farbe, KFZ_FARBE);
  const t = e.texte;
  const titel = t.titel ?? "";
  const name = e.marke ? markeKurz(e.marke) : "";
  const marke = name ? `<div class="k-marke">${svg(KFZ_ICON.schild, 28)}<span>${esc(name)}</span></div>` : "";
  // WhatsApp-Grün nur, wenn der Lead-Weg WhatsApp ist (steht dann im Knopf, in der Unterzeile oder in den Schritten)
  const whatsapp = /whatsapp/i.test([t.badge, t.sprechblase, ...(t.blasen ?? [])].join(" "));
  const cta = (cls: string) => {
    if (!t.badge) return "";
    const icon = ctaIcon(t.badge);
    const inhalt = icon === KFZ_ICON.pfeil ? `<span>${esc(t.badge)}</span>${svg(icon, 40)}` : `${svg(icon, 40)}<span>${esc(t.badge)}</span>`;
    return `<div class="${cls}">${inhalt}</div>`;
  };
  const foto = `<img class="foto" src="${esc(e.fotoSrc)}" alt="">`;
  let inhalt = "";
  if (e.layout === "kfz-rechnung") {
    inhalt = `${foto}<div class="r-verlauf"></div>
      <div class="k-oben">${marke}<h1 class="k-titel" style="font-size:${groesse(titel, [[16, 124], [24, 108], [32, 96]], 952)}px">${escTitel(titel)}</h1>${t.sprechblase ? `<p class="k-sub">${esc(t.sprechblase)}</p>` : ""}</div>
      <div class="brief">
        <div class="b-absender"><span class="b-logo"></span><span class="b-zeilen"><i style="width:150px"></i><i style="width:96px"></i></span><span class="b-datum"><i></i></span></div>
        <div class="b-betreff">Beitragsanpassung</div>
        <div class="b-art">Kfz-Versicherung</div>
        <div class="b-text"><i style="width:94%"></i><i style="width:82%"></i><i style="width:88%"></i></div>
        <div class="b-zeile"><span class="b-mark">Neuer Beitrag ab 1. Januar</span></div>
        <div class="b-betrag"><span>Jahresbeitrag</span><span class="b-wert"><i></i><i></i><i></i><b></b><i></i><i></i></span><span class="b-hoch">${svg(KFZ_ICON.hoch, 30)}</span>
          <svg class="b-kreis" viewBox="0 0 500 130" preserveAspectRatio="none"><path d="M60 22C150 6 360 4 448 22c44 10 50 40 34 62-26 34-150 42-250 40C120 122 20 112 12 72 6 42 40 24 96 16" fill="none" stroke="#E0301E" stroke-width="6" stroke-linecap="round"/></svg>
        </div>
        <div class="b-text b-text-ende"><i style="width:70%"></i><i style="width:52%"></i></div>
      </div>
      ${cta("k-cta r-cta")}`;
  } else if (e.layout === "kfz-auto") {
    const zeilen = zweiZeilen(titel);
    const fs = groesse(titel, [[16, 104], [24, 92], [32, 84]], 900);
    inhalt = `${foto}<div class="a-verlauf"></div>
      <div class="k-oben">${marke}<h1 class="sticker" style="font-size:${fs}px">${zeilen.map((z) => `<span>${escTitel(z)}</span>`).join("")}</h1></div>
      <div class="a-unten">${t.sprechblase ? `<p class="k-sub">${esc(t.sprechblase)}</p>` : ""}${cta("k-cta a-cta")}</div>`;
  } else {
    const schritte = (t.blasen ?? []).map((b, i) => `<li><span class="m-nr">${i + 1}</span><span>${esc(b)}</span></li>`).join("");
    const kopf = name || "Ihr Berater";
    inhalt = `<div class="m-oben">${foto}<div class="m-verlauf"></div></div>
      <h1 class="m-titel" style="font-size:${groesse(titel, [[16, 100], [24, 88], [32, 78]], 580)}px">${escTitel(titel)}</h1>
      <ol class="m-schritte">${schritte}</ol>
      <div class="handy${whatsapp ? " wa" : ""}"><div class="h-schirm">
        <div class="h-kopf"><span class="h-av">${esc(initialen(kopf))}</span><span class="h-name"><b>${esc(kopf)}</b><small>online</small></span></div>
        <div class="h-chat">
          <div class="h-b ein">Hallo! Danke für Ihre Anfrage. Wann passt Ihnen ein kurzer Termin?</div>
          <div class="h-chips"><span>Di 18:00</span><span>Mi 9:30</span></div>
          <div class="h-b aus">Dienstag 18 Uhr passt gut.<em>${svg(KFZ_ICON.haken, 18)}${svg(KFZ_ICON.haken, 18)}</em></div>
          <div class="h-b ein">Prima, bis Dienstag!</div>
        </div>
        <div class="h-eingabe"><span></span><i>${svg(KFZ_ICON.pfeil, 22)}</i></div>
      </div></div>`;
  }
  const { width: W, height: H } = KFZ_FORMAT;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700;800;900&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#1b2330}
body{font-family:Inter,"Helvetica Neue",Arial,sans-serif;color:#0f1b2d;position:relative;--akzent:${farbe};-webkit-font-smoothing:antialiased}
.foto{position:absolute;inset:0;width:${W}px;height:${H}px;object-fit:cover;object-position:${posOk(e.fotoPosition)}}
.nw{white-space:nowrap}
.k-oben{position:absolute;left:64px;right:64px;top:150px;display:flex;flex-direction:column;align-items:flex-start;gap:22px}
.k-marke{display:inline-flex;align-items:center;gap:10px;max-width:520px;padding:10px 22px 10px 14px;border-radius:999px;background:rgba(255,255,255,.94);color:var(--akzent);font-size:27px;font-weight:800;box-shadow:0 4px 16px rgba(0,0,0,.16)}
.k-marke svg{flex:none}
.k-marke span{color:#0f1b2d;white-space:nowrap}
.k-titel{color:#fff;font-weight:900;line-height:1.0;letter-spacing:-.03em;text-shadow:0 2px 30px rgba(0,0,0,.35);text-wrap:balance}
.k-sub{color:#fff;font-size:40px;line-height:1.22;font-weight:700;max-width:900px;text-shadow:0 2px 18px rgba(0,0,0,.4)}
.k-cta{position:absolute;display:inline-flex;align-items:center;gap:16px;height:104px;padding:0 44px;border-radius:999px;font-size:40px;font-weight:800;white-space:nowrap;box-shadow:0 14px 34px rgba(0,0,0,.28)}
.k-cta svg{flex:none}
.r-verlauf{position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,14,28,.86) 0%,rgba(6,14,28,.66) 30%,rgba(6,14,28,.12) 55%,rgba(6,14,28,0) 70%,rgba(6,14,28,.55) 100%)}
.brief{position:absolute;right:54px;top:560px;width:600px;background:#fffefb;border-radius:10px;padding:34px 38px 30px;box-shadow:0 30px 70px rgba(0,0,0,.45),0 2px 0 rgba(0,0,0,.05);transform:rotate(-4deg);transform-origin:70% 30%}
.brief:before{content:"";position:absolute;left:0;right:0;top:0;height:8px;border-radius:10px 10px 0 0;background:var(--akzent);opacity:.85}
.b-absender{display:flex;align-items:center;gap:14px;margin-bottom:26px}
.b-logo{width:46px;height:46px;border-radius:10px;background:#dfe5ee;flex:none}
.b-zeilen{display:flex;flex-direction:column;gap:9px;flex:1}
.b-zeilen i,.b-datum i,.b-text i{display:block;height:11px;border-radius:6px;background:#e3e8ef}
.b-datum i{width:90px}
.b-betreff{font-size:40px;font-weight:900;letter-spacing:-.02em;color:#0f1b2d}
.b-art{font-size:26px;font-weight:600;color:#5b6676;margin:2px 0 20px}
.b-text{display:flex;flex-direction:column;gap:12px;margin-bottom:20px}
.b-text-ende{margin:22px 0 0}
.b-zeile{margin-bottom:16px}
.b-mark{font-size:29px;font-weight:800;color:#0f1b2d;background:linear-gradient(180deg,transparent 18%,#ffe45c 18%,#ffe45c 88%,transparent 88%);padding:0 6px}
.b-betrag{position:relative;display:flex;align-items:center;gap:16px;padding:20px 26px 20px 30px;margin:0 -6px}
.b-betrag>span:first-child{font-size:28px;font-weight:700;color:#334155}
.b-wert{display:flex;align-items:flex-end;gap:5px;margin-left:auto;filter:blur(1.5px)}
.b-wert i{display:block;width:20px;height:32px;border-radius:5px;background:#9aa6b5}
.b-wert b{display:block;width:7px;height:7px;border-radius:50%;background:#9aa6b5}
.b-hoch{width:50px;height:50px;border-radius:50%;background:#E0301E;color:#fff;display:flex;align-items:center;justify-content:center;flex:none}
.b-kreis{position:absolute;left:-8px;top:-8px;width:calc(100% + 16px);height:calc(100% + 16px);pointer-events:none}
.r-cta{left:64px;bottom:150px;background:var(--akzent);color:#fff;border:4px solid #fff}
.a-verlauf{position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,14,28,.38) 0%,rgba(6,14,28,0) 34%,rgba(6,14,28,0) 52%,rgba(6,14,28,.78) 86%,rgba(6,14,28,.86) 100%)}
.sticker{display:flex;flex-direction:column;align-items:flex-start;gap:12px;font-weight:900;letter-spacing:-.025em;line-height:1.08}
.sticker span{background:#fff;color:#0f1b2d;padding:10px 26px 14px;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.22)}
.sticker span:nth-child(2){background:var(--akzent);color:#fff;transform:rotate(-1.5deg);margin-left:10px}
.a-unten{position:absolute;left:64px;right:64px;bottom:150px;display:flex;flex-direction:column;align-items:flex-start;gap:28px}
.a-unten .k-sub{font-size:42px}
.a-cta{position:static;background:#fff;color:var(--akzent)}
body:has(.m-oben){background:#fff}
.m-oben{position:absolute;left:0;right:0;top:0;height:720px;overflow:hidden}
.m-oben .foto{height:720px}
.m-verlauf{position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,14,28,.82) 0%,rgba(6,14,28,.55) 32%,rgba(6,14,28,.05) 70%,rgba(6,14,28,0) 100%)}
.m-titel{position:absolute;left:64px;top:150px;width:580px;color:#fff;font-weight:900;line-height:1.0;letter-spacing:-.03em;text-shadow:0 2px 28px rgba(0,0,0,.35);text-wrap:balance}
.m-schritte{position:absolute;left:64px;top:790px;width:560px;list-style:none;display:flex;flex-direction:column;gap:46px}
.m-schritte li{display:flex;align-items:center;gap:24px;font-size:40px;line-height:1.12;font-weight:800;color:#0f1b2d;letter-spacing:-.01em}
.m-nr{width:78px;height:78px;border-radius:50%;background:var(--akzent);color:#fff;font-size:40px;font-weight:900;display:flex;align-items:center;justify-content:center;flex:none}
.handy{position:absolute;right:58px;top:300px;width:384px;height:780px;border-radius:58px;background:#0d0f14;padding:14px;box-shadow:0 34px 80px rgba(6,14,28,.45);transform:rotate(3deg)}
.h-schirm{width:100%;height:100%;border-radius:46px;overflow:hidden;background:#eef1f5;display:flex;flex-direction:column}
.handy.wa .h-schirm{background:#efe7de}
.h-kopf{display:flex;align-items:center;gap:14px;padding:48px 20px 18px;background:var(--akzent);color:#fff}
.handy.wa .h-kopf{background:#0b6b5f}
.h-av{width:54px;height:54px;border-radius:50%;background:rgba(255,255,255,.22);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:22px;flex:none}
.h-name{display:flex;flex-direction:column;min-width:0}
.h-name b{font-size:24px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.h-name small{font-size:17px;opacity:.85;font-weight:600}
.h-chat{display:flex;flex-direction:column;gap:14px;padding:22px 16px;flex:1}
.h-eingabe{display:flex;align-items:center;gap:10px;padding:12px 14px 30px}
.h-eingabe span{flex:1;height:50px;border-radius:25px;background:#fff}
.h-eingabe i{width:50px;height:50px;border-radius:50%;background:var(--akzent);color:#fff;display:flex;align-items:center;justify-content:center}
.handy.wa .h-eingabe i{background:#0b6b5f}
.h-b{width:fit-content;max-width:96%;padding:14px 18px;border-radius:20px;font-size:22px;line-height:1.3;font-weight:600;color:#111b21;box-shadow:0 1px 1px rgba(0,0,0,.08)}
.h-b.ein{background:#fff;border-top-left-radius:6px;align-self:flex-start}
.h-b.aus{background:#dbe8ff;border-top-right-radius:6px;align-self:flex-end}
.handy.wa .h-b.aus{background:#d9fdd3}
.h-b em{display:inline-flex;margin-left:6px;vertical-align:middle;color:#53bdeb}
.h-b em svg+svg{margin-left:-11px}
.h-chips{display:flex;gap:10px;align-self:flex-start}
.h-chips span{padding:10px 16px;border-radius:14px;background:#fff;color:var(--akzent);font-weight:800;font-size:21px;border:2px solid color-mix(in srgb,var(--akzent) 30%,#fff)}
.handy.wa .h-chips span{color:#0b6b5f;border-color:#bfe3d9}
</style></head><body>${inhalt}</body></html>`;
}
