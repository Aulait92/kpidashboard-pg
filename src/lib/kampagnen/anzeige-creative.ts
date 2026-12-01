// Ops-Creatives für pausierte Meta-Anzeigen (Ole, 26.11.2026, CL Capital Living / Tierfairgleich: „Die KI-Bilder sind
// nicht gut“). Reine Teile ohne Server-Abhängigkeiten: Sicherheitsnetz, link_data-Aufbau, Textprüfung und die drei
// HTML-Vorlagen (1080 × 1080) für echtes Foto plus Text-Overlay. Server-Teil: anzeige-creative-server.ts.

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

/** Längen der Kfz-Vorlagen (Zeichen); längere Texte werden abgelehnt statt abgeschnitten. Gilt auch für „Mit KI füllen“. */
export const KFZ_LIMITS: Record<KfzLayout, { titel: number; sprechblase?: number; badge?: number; blasen?: number }> = {
  "kfz-rechnung": { titel: 40, sprechblase: 90, badge: 24 },
  "kfz-auto": { titel: 40, sprechblase: 90, badge: 24 },
  "kfz-mix": { titel: 40, blasen: 28 },
};
/** kfz-mix: genau so viele Häkchen-Punkte */
export const KFZ_PUNKTE = 3;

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
  "kfz-rechnung": { titel: "Neue Kfz-Rechnung bekommen?", sprechblase: "Wir prüfen Ihren Beitrag kostenlos und persönlich.", badge: "Jetzt vergleichen" },
  "kfz-auto": { titel: "Kfz-Beitrag gestiegen?", sprechblase: "Wir vergleichen Ihren Tarif, ganz unkompliziert.", badge: "Termin per WhatsApp" },
  "kfz-mix": { titel: "Ihr Auto, gut versichert", blasen: ["Beitrag geprüft", "Persönlich beraten", "Termin online buchen"] },
};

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
  "kfz-rechnung": {
    suche: "modern car parking",
    brief: "Modern compact car parked in front of a family house, soft evening light, no visible license plate, no logos",
  },
  "kfz-auto": {
    suche: "car highway",
    brief: "Modern car driving on an open highway at golden hour, motion feeling, no visible license plate, no logos",
  },
  "kfz-mix": {
    suche: "car road sunset",
    brief: "Side view of a modern car on a quiet country road at sunset, calm mood, no visible license plate, no logos",
  },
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

// ─── Kfz-Vorlagen (Ole, 01.12.2026) ─────────────────────────────────
// Auto-Foto statt Tier, neutrales Schild statt Pfote, keine Versicherer-Logos oder -Farben: nur der Name der Agentur
// als Text. Schrift Inter (sachlich), Titelgröße nach Textlänge, damit auch 40 Zeichen ohne Abschneiden passen.

const svg = (inhalt: string, size: number) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inhalt}</svg>`;
const KFZ_ICON = {
  schild: '<path d="M12 2.5l7.5 2.8v5.6c0 4.8-3.2 8.9-7.5 10.6-4.3-1.7-7.5-5.8-7.5-10.6V5.3L12 2.5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  auto: '<path d="M5 11l1.6-4.2A2 2 0 018.5 5.5h7a2 2 0 011.9 1.3L19 11"/><path d="M3.5 17.5v-4.5a2 2 0 012-2h13a2 2 0 012 2v4.5h-17z"/><path d="M6 17.5v1.5M18 17.5v1.5"/><circle cx="7.5" cy="14.2" r=".6"/><circle cx="16.5" cy="14.2" r=".6"/>',
  uhr: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  dokument: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  kalender: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  chat: '<path d="M20 11.5a8 8 0 01-11.6 7.1L4 20l1.4-4.2A8 8 0 1120 11.5z"/>',
  pfeil: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  hoch: '<path d="M12 19V5M6 11l6-6 6 6"/>',
} as const;

/** Passendes Symbol für einen Vorteil, sonst Auto, Schild, Uhr der Reihe nach. */
function kfzIcon(text: string, i: number): string {
  if (/termin|zeit|schnell|minute|sofort|heute|online/i.test(text)) return KFZ_ICON.uhr;
  if (/beitrag|rechnung|tarif|vertrag|unterlage|kündig|wechsel/i.test(text)) return KFZ_ICON.dokument;
  if (/schutz|sicher|versichert|absicher/i.test(text)) return KFZ_ICON.schild;
  return [KFZ_ICON.auto, KFZ_ICON.schild, KFZ_ICON.uhr][i % 3];
}

/** Symbol im Knopf: Chat bei WhatsApp/Nachricht, Kalender bei Termin, sonst Pfeil. */
const ctaIcon = (t: string) => (/whatsapp|nachricht|chat|schreib/i.test(t) ? KFZ_ICON.chat : /termin/i.test(t) ? KFZ_ICON.kalender : KFZ_ICON.pfeil);

/**
 * Schriftgröße nach Länge (Stufen: [bis Zeichen, px]); bei schmaler Fläche zusätzlich so, dass das längste Wort in eine
 * Zeile passt (Inter fett ≈ 0,58 em je Zeichen), damit z. B. „Kfz-Versicherung“ nicht umbricht.
 */
function groesse(t: string, stufen: [number, number][], breite = 0): number {
  const px = (stufen.find(([n]) => t.length <= n) ?? stufen[stufen.length - 1])[1];
  const laengstes = Math.max(1, ...t.split(/\s+/).map((w) => w.length));
  return breite ? Math.min(px, Math.floor(breite / (laengstes * 0.58))) : px;
}

function kfzHtml(e: VorlageEingabe & { layout: KfzLayout }): string {
  const farbe = farbeOk(e.farbe, KFZ_FARBE);
  const t = e.texte;
  const titel = t.titel ?? "";
  const marke = e.marke ? `<div class="k-marke">${svg(KFZ_ICON.schild, 34)}<span>${esc(e.marke)}</span></div>` : "";
  const cta = (cls: string) => {
    if (!t.badge) return "";
    const icon = ctaIcon(t.badge);
    // Chat und Kalender vor den Text, Pfeil dahinter
    const fs = `style="font-size:${groesse(t.badge, [[16, 36], [20, 33], [24, 30]])}px"`;
    return icon === KFZ_ICON.pfeil ? `<div class="${cls}" ${fs}><span>${esc(t.badge)}</span>${svg(icon, 38)}</div>` : `<div class="${cls}" ${fs}>${svg(icon, 38)}<span>${esc(t.badge)}</span></div>`;
  };
  const foto = `<img class="foto" src="${esc(e.fotoSrc)}" alt="">`;
  let inhalt = "";
  if (e.layout === "kfz-rechnung") {
    inhalt = `${foto}<div class="r-schleier"></div>
      <div class="k-kopf">${marke}<h1 class="k-titel" style="font-size:${groesse(titel, [[20, 92], [30, 82], [40, 72]])}px">${esc(titel)}</h1>${t.sprechblase ? `<p class="k-sub">${esc(t.sprechblase)}</p>` : ""}</div>
      <div class="rechnung">
        <div class="r-kopf"><span class="r-doc">${svg(KFZ_ICON.dokument, 40)}</span><div><b>Beitragsrechnung</b><small>Kfz-Versicherung</small></div></div>
        <div class="r-zeilen"><i style="width:78%"></i><i style="width:56%"></i><i style="width:66%"></i></div>
        <div class="r-beitrag"><span>Ihr neuer Beitrag</span><span class="r-hoch">${svg(KFZ_ICON.hoch, 34)}</span><span class="r-wert"><i></i><i></i><i></i></span></div>
        ${cta("r-cta")}
      </div>`;
  } else if (e.layout === "kfz-auto") {
    // Foto nach oben versetzt: das Auto (meist Bildmitte) bleibt über dem Band sichtbar
    inhalt = `${foto.replace('class="foto"', 'class="foto a-foto"')}<div class="a-schleier"></div><div class="k-kopf">${marke}</div>
      <div class="band"><h1 class="k-titel" style="font-size:${groesse(titel, [[20, 88], [30, 78], [40, 70]])}px">${esc(titel)}</h1>${t.sprechblase ? `<p class="k-sub">${esc(t.sprechblase)}</p>` : ""}${cta("a-cta")}</div>`;
  } else {
    const punkte = (t.blasen ?? []).map((b, i) => `<li><span class="m-icon">${svg(kfzIcon(b, i), 40)}</span><span>${esc(b)}</span></li>`).join("");
    inhalt = `<div class="m-foto">${foto}</div>
      <div class="m-panel">${marke}<div class="m-inhalt"><h1 class="m-titel" style="font-size:${groesse(titel, [[16, 72], [26, 62], [40, 56]], 430)}px">${esc(titel)}</h1><ul>${punkte}</ul></div></div>`;
  }
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700;800;900&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1080px;overflow:hidden;background:#1b2330}
body{font-family:Inter,"Helvetica Neue",Arial,sans-serif;color:#0f1b2d;position:relative;--akzent:${farbe};-webkit-font-smoothing:antialiased}
.foto{position:absolute;inset:0;width:1080px;height:1080px;object-fit:cover;object-position:${posOk(e.fotoPosition)}}
.k-kopf{position:absolute;left:64px;right:64px;top:56px;display:flex;flex-direction:column;align-items:flex-start;gap:26px}
.k-marke{display:inline-flex;align-items:center;gap:12px;max-width:100%;padding:12px 26px 12px 18px;border-radius:999px;background:#fff;color:var(--akzent);font-size:30px;font-weight:800;box-shadow:0 6px 20px rgba(0,0,0,.18)}
.k-marke svg{flex:none}
.k-marke span{color:#0f1b2d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.k-titel{color:#fff;font-weight:900;line-height:1.04;letter-spacing:-.025em;text-shadow:0 2px 24px rgba(0,0,0,.35)}
.k-sub{color:rgba(255,255,255,.94);font-size:38px;line-height:1.25;font-weight:600;max-width:900px;text-shadow:0 2px 16px rgba(0,0,0,.35)}
.r-schleier{position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,16,30,.82) 0%,rgba(8,16,30,.55) 38%,rgba(8,16,30,.05) 70%,rgba(8,16,30,.25) 100%)}
.rechnung{position:absolute;right:64px;bottom:64px;width:560px;background:#fff;border-radius:28px;padding:34px 36px 36px;box-shadow:0 24px 60px rgba(0,0,0,.35);transform:rotate(-2.5deg);transform-origin:100% 100%}
.r-kopf{display:flex;align-items:center;gap:18px;padding-bottom:22px;border-bottom:2px solid #e8edf4}
.r-doc{width:68px;height:68px;border-radius:18px;background:color-mix(in srgb,var(--akzent) 12%,#fff);color:var(--akzent);display:flex;align-items:center;justify-content:center;flex:none}
.r-kopf b{display:block;font-size:34px;font-weight:800;letter-spacing:-.01em}
.r-kopf small{display:block;font-size:24px;font-weight:600;color:#6b7686;margin-top:2px}
.r-zeilen{display:flex;flex-direction:column;gap:14px;padding:24px 0}
.r-zeilen i{display:block;height:14px;border-radius:7px;background:#e8edf4}
.r-beitrag{display:flex;align-items:center;gap:14px;padding:20px 22px;border-radius:18px;background:#fff4ef;border:2px solid #ffd9c9}
.r-beitrag>span:first-child{font-size:29px;font-weight:800;flex:1}
.r-hoch{width:52px;height:52px;border-radius:50%;background:#d9480f;color:#fff;display:flex;align-items:center;justify-content:center;flex:none}
.r-wert{display:flex;gap:6px;flex:none}
.r-wert i{display:block;width:22px;height:30px;border-radius:6px;background:#f3c7b5}
.r-cta,.a-cta{display:flex;align-items:center;justify-content:center;gap:14px;font-weight:800;border-radius:999px;white-space:nowrap}
.r-cta{margin-top:24px;height:88px;padding:0 24px;background:var(--akzent);color:#fff}
.r-cta svg,.a-cta svg{flex:none}
.a-schleier{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,30,.35),rgba(8,16,30,0))}
.a-foto{top:-170px}
.band{position:absolute;left:0;right:0;bottom:0;background:var(--akzent);padding:96px 64px 60px;clip-path:polygon(0 48px,100% 0,100% 100%,0 100%);display:flex;flex-direction:column;align-items:flex-start;gap:18px}
.band .k-titel{text-shadow:none}
.band .k-sub{text-shadow:none;color:rgba(255,255,255,.9);font-size:35px}
.a-cta{margin-top:10px;height:84px;padding:0 40px 0 34px;background:#fff;color:var(--akzent);box-shadow:0 10px 26px rgba(0,0,0,.18)}
.m-foto{position:absolute;top:0;right:0;bottom:0;width:560px;clip-path:polygon(90px 0,100% 0,100% 100%,0 100%)}
.m-foto .foto{width:560px;height:1080px}
body:has(.m-panel){background:#fff}
.m-panel{position:absolute;left:0;top:0;bottom:0;width:520px;padding:64px 20px 64px 64px;display:flex;flex-direction:column;align-items:flex-start}
.m-panel .k-marke{background:color-mix(in srgb,var(--akzent) 9%,#fff);box-shadow:none;font-size:28px;border-radius:28px}
.m-panel .k-marke span{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.2}
.m-inhalt{margin:auto 0;display:flex;flex-direction:column;gap:52px;width:100%}
.m-titel{font-weight:900;line-height:1.06;letter-spacing:-.025em;color:#0f1b2d}
.m-panel ul{list-style:none;display:flex;flex-direction:column;gap:30px;width:100%}
.m-panel li{display:flex;align-items:center;gap:22px;font-size:34px;line-height:1.18;font-weight:700;color:#0f1b2d}
.m-icon{width:80px;height:80px;border-radius:22px;background:var(--akzent);color:#fff;display:flex;align-items:center;justify-content:center;flex:none}
</style></head><body>${inhalt}</body></html>`;
}
