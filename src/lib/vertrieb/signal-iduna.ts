// Signal-Iduna-Agenturen (Ole, 24.11.2026): „Bei Signal-Iduna-Agenturen stehen Nummern fast immer auf deren
// Webseite.“ Jede Vertretung hat eine Agenturseite unter signal-iduna-agentur.de/<vorname.nachname>/ (mit
// Impressum unter …/impressum/?advnr=…), ältere Links zeigen auf www.signal-iduna.de/<vorname.nachname>/.
//
// Warum ein eigener Leser? Das Agentur-Impressum nennt neben der Agentur auch den Versicherer mit Vorstand und
// Aufsichtsrat (Joseph-Scherer-Straße 3, 44139 Dortmund bzw. Neue Rabenstraße 15–19, 20354 Hamburg). Die
// allgemeine Anreicherung hielt die Seite deshalb für ein Konzern-Impressum und verwarf Adresse und Telefon ganz.
// Hier lesen wir gezielt die Agenturwerte (tel:-Links, WhatsApp-Links, schema.org, „Telefon:“/„Mobil:“) und
// überspringen nur die bekannten Konzernwerte.
// Reine Funktionen (ohne Netz und Datenbank), Abruf und Speichern in signal-iduna-server.ts.

import { htmlToText, normalizeUrl } from "@/lib/impressum";
import { extractAddress } from "@/lib/vertrieb/address-enrich";
import { phoneE164 } from "@/lib/vertrieb/dubletten";

const SI_HOST = /(^|\.)signal-iduna(-agentur)?\.de$/i;
const SLUG = /^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)+$/;

/** Gehört der Kontakt zu einer Signal-Iduna-Vertretung? Versicherer, Konzern-E-Mail oder Agenturseite. */
export function isSignalIdunaContact(c: { insurer?: string | null; email?: string | null; url?: string | null }): boolean {
  if (/iduna/i.test(c.insurer ?? "")) return true;
  if (/@signal-iduna\.(net|de)$/i.test(c.email?.trim() ?? "")) return true;
  const u = c.url?.trim() ? normalizeUrl(c.url) : null;
  return !!u && SI_HOST.test(u.hostname);
}

/** Kennung der Agenturseite („vorname.nachname“): aus der gespeicherten Website, sonst aus der Konzern-E-Mail. */
export function signalIdunaSlug(c: { email?: string | null; url?: string | null }): string | null {
  const u = c.url?.trim() ? normalizeUrl(c.url) : null;
  if (u && SI_HOST.test(u.hostname)) {
    const first = decodeURIComponent(u.pathname.split("/").filter(Boolean)[0] ?? "").toLowerCase();
    if (SLUG.test(first)) return first;
  }
  const [local, domain] = (c.email?.trim().toLowerCase() ?? "").split("@");
  if (local && /^signal-iduna\.(net|de)$/.test(domain ?? "") && SLUG.test(local)) return local;
  return null;
}

/** Seiten in der Abrufreihenfolge: Agenturseite (Start, Impressum), dann die ältere Adresse auf signal-iduna.de. */
export function signalIdunaPages(slug: string): { home: string; impressum: string }[] {
  return [
    { home: `https://signal-iduna-agentur.de/${slug}/`, impressum: `https://signal-iduna-agentur.de/${slug}/impressum/` },
    { home: `https://www.signal-iduna.de/${slug}/`, impressum: `https://www.signal-iduna.de/${slug}/impressum/` },
  ];
}

/** Impressum-Link der Agentur auf ihrer Startseite (oft mit ?advnr=…), sonst null. */
export function findImpressumLink(html: string, homeUrl: string): string | null {
  const base = new URL(homeUrl);
  const basePath = base.pathname.replace(/\/+$/, "");
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    if (!/impressum/i.test(m[1]) && !/impressum/i.test(m[2].replace(/<[^>]+>/g, " "))) continue;
    try {
      const u = new URL(m[1].replace(/&amp;/g, "&"), homeUrl);
      if (u.hostname === base.hostname && u.pathname.startsWith(`${basePath}/`)) return u.toString();
    } catch {
      /* ungültiger Link */
    }
  }
  return null;
}

// ─── Konzernwerte (nie als Agenturwerte übernehmen) ─────────────────────────

/** Sitz des Versicherers (Dortmund, Hamburg); ohne Straße auch die Konzern-PLZ allein. */
export function isSignalIdunaHq(a: { street?: string | null; zip?: string | null }): boolean {
  if (a.street && /joseph[\s-]*scherer|neue\s*rabenstr|kapstadtring/i.test(a.street)) return true;
  return !a.street && (a.zip === "44139" || a.zip === "20354");
}

/** Zentrale, Kundenservice, Sonderrufnummern. */
export function isCorporatePhone(raw: string): boolean {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0049")) d = `0${d.slice(4)}`;
  else if (d.startsWith("49")) d = `0${d.slice(2)}`;
  return /^(0231135|04041240?|0404124|02284108|030590091|03064490|0800|0180|0900|0137|0138|116)/.test(d) || d.length < 7;
}

// ─── Lesen ─────────────────────────────────────────────────────────────────

export type AgencyPhone = { raw: string; e164: string; label: "Telefon" | "Mobil" | "WhatsApp" };
export type AgencyContact = { phones: AgencyPhone[]; street: string | null; zip: string | null; city: string | null };

const NOT_AGENCY_LINE = /register|\bihk\b|kammer|ombuds|schlichtung|aufsicht|bafin|zentrale|hauptsitz|kundenservice|service-?hotline|servicenummer|vorstand|schadenhotline/i;
const PHONE_LABEL = /(?:^|[^A-Za-zÄÖÜäöü])(Telefon|Tel\.?|Fon|Festnetz|Büro|Mobil(?:funk|telefon|nummer)?|Handy|WhatsApp)\s*(?:\([^)]{0,20}\))?\s*[:.]?\s*(\+?\(?\d[\d\s/()\-–.]{5,24}\d)/gi;

const labelOf = (word: string): AgencyPhone["label"] => (/whatsapp/i.test(word) ? "WhatsApp" : /mobil|handy/i.test(word) ? "Mobil" : "Telefon");
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#43;|&plus;/g, "+").replace(/&nbsp;|&#160;/g, " ").replace(/%20/g, " ").replace(/%2B/gi, "+");

/** schema.org (JSON-LD): telephone und address der Agentur. */
function fromJsonLd(html: string): { phones: string[]; address: { street: string | null; zip: string | null; city: string | null } | null } {
  const phones: string[] = [];
  let address: { street: string | null; zip: string | null; city: string | null } | null = null;
  const walk = (v: unknown, depth: number) => {
    if (!v || typeof v !== "object" || depth > 6) return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    const o = v as Record<string, unknown>;
    for (const t of [o.telephone].flat()) if (typeof t === "string") phones.push(t);
    const a = o.address as Record<string, unknown> | undefined;
    if (!address && a && typeof a === "object" && typeof a.postalCode === "string") {
      const cand = {
        street: typeof a.streetAddress === "string" ? a.streetAddress.trim() || null : null,
        zip: a.postalCode.trim().match(/\d{5}/)?.[0] ?? null,
        city: typeof a.addressLocality === "string" ? a.addressLocality.trim() || null : null,
      };
      if (cand.zip && cand.city && !isSignalIdunaHq(cand)) address = cand;
    }
    for (const x of Object.values(o)) if (x && typeof x === "object") walk(x, depth + 1);
  };
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1].trim()), 0);
    } catch {
      /* kaputtes JSON-LD */
    }
  }
  return { phones, address };
}

/**
 * Telefonnummern (Telefon, Mobil, WhatsApp) und Anschrift einer Agenturseite aus dem HTML lesen.
 * Konzernnummern, Faxnummern und Sonderrufnummern werden übersprungen; Doppelte (andere Schreibweise) nur einmal.
 */
export function extractAgencyContact(html: string): AgencyContact {
  const phones: AgencyPhone[] = [];
  const add = (raw: string, label: AgencyPhone["label"]) => {
    const clean = decode(raw).replace(/^(tel|callto):/i, "").replace(/\s+/g, " ").trim();
    if (!clean || isCorporatePhone(clean)) return;
    const e164 = phoneE164(clean);
    if (!e164) return;
    const known = phones.find((p) => p.e164 === e164);
    if (known) {
      if (label === "WhatsApp" || (label === "Mobil" && known.label === "Telefon")) known.label = label;
      return;
    }
    phones.push({ raw: clean, e164, label: label === "Telefon" && /^\+49(15|16|17)/.test(e164) ? "Mobil" : label });
  };

  const ld = fromJsonLd(html);
  for (const t of ld.phones) add(t, "Telefon");

  // WhatsApp-Links (wa.me/49…, api.whatsapp.com/send?phone=49…)
  for (const m of html.matchAll(/(?:wa\.me\/|whatsapp\.com\/send\/?\?(?:[^"'\s]*?&(?:amp;)?)?phone=|whatsapp:\/\/send\?phone=)\+?(\d{8,15})/gi)) add(`+${m[1]}`, "WhatsApp");

  // tel:-Links; Beschriftung aus Linktext bzw. den Zeichen davor (z. B. „Mobil:“), Fax überspringen
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["'](?:tel|callto):([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const before = htmlToText(html.slice(Math.max(0, (m.index ?? 0) - 160), m.index)).slice(-60);
    const inner = htmlToText(m[2]);
    const ctx = `${before} ${inner}`;
    if (/fax/i.test(inner) || /fax\S*\s*[:.]?\s*$/i.test(before) || /zentrale|kundenservice|service-?hotline|schadenhotline/i.test(ctx)) continue;
    add(m[1], /whatsapp/i.test(ctx) ? "WhatsApp" : /mobil|handy/i.test(ctx.slice(-40)) ? "Mobil" : "Telefon");
  }

  // Beschriftete Nummern im Text
  const text = htmlToText(html);
  for (const line of text.split(/\n/)) {
    if (!/\d{3}/.test(line)) continue;
    for (const m of line.matchAll(PHONE_LABEL)) {
      if (NOT_AGENCY_LINE.test(line)) continue;
      add(m[2], labelOf(m[1]));
    }
  }

  const addr = ld.address ?? extractAddress(text, { skipAddress: isSignalIdunaHq, skipPhone: isCorporatePhone });
  const ok = addr.zip && addr.city && !isSignalIdunaHq(addr);
  return { phones: phones.slice(0, 6), street: ok ? addr.street : null, zip: ok ? addr.zip : null, city: ok ? addr.city : null };
}

/** Mehrere Seiten zusammenführen: Nummern vereinigen (Reihenfolge der Seiten), Anschrift von der ersten Seite mit PLZ und Ort. */
export function mergeAgencyContacts(list: AgencyContact[]): AgencyContact {
  const out: AgencyContact = { phones: [], street: null, zip: null, city: null };
  for (const c of list) {
    for (const p of c.phones) {
      const known = out.phones.find((x) => x.e164 === p.e164);
      if (!known) out.phones.push({ ...p });
      else if (p.label === "WhatsApp" || (p.label === "Mobil" && known.label === "Telefon")) known.label = p.label;
    }
    if (!out.zip && c.zip && c.city) Object.assign(out, { street: c.street, zip: c.zip, city: c.city });
    else if (out.zip && !out.street && c.street && c.zip === out.zip) out.street = c.street;
  }
  out.phones = out.phones.slice(0, 6);
  return out;
}
