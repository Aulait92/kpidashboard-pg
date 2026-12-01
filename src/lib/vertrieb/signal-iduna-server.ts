// Signal-Iduna-Agenturseiten abrufen und Nummern bzw. Adresse am Vertriebskontakt nachtragen (Ole, 24.11.2026).
// Läuft nur auf dem Server (Produktion erreicht die Seiten, die Entwicklungsumgebung nicht). Regeln:
// - nacheinander abrufen, kurze Pause zwischen den Seiten, Zeitlimit je Seite, Fehler überspringen;
// - Nummern über addContactPhone (Herkunft „von der Agentur-Webseite“): fehlt die Hauptnummer, wird die erste Haupt,
//   sonst weitere Nummer; schon bekannte oder von Hand entfernte Nummern nicht;
// - Adresse nur in leere Felder, nie überschreiben, nie mit einer anderen PLZ mischen; Verlaufseintrag.

import { prisma } from "@/lib/prisma";
import { fetchHtml } from "@/lib/impressum";
import { phoneKey } from "@/lib/vertrieb/dubletten";
import { addContactPhone, detectedDataOf, loadOwnContext, type AddResult } from "@/lib/vertrieb/kontaktdaten-server";
import {
  extractAgencyContact,
  findImpressumLink,
  isSignalIdunaContact,
  mergeAgencyContacts,
  signalIdunaPages,
  signalIdunaSlug,
  type AgencyContact,
} from "@/lib/vertrieb/signal-iduna";
import type { Prisma } from "@/generated/prisma/client";

export type HtmlFetcher = (url: string, timeoutMs: number) => Promise<string | null>;
const sleep = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

export type SiFindings = { found: AgencyContact; sourceUrl: string | null; pages: string[] };

/**
 * Agenturseite einer Vertretung lesen: erst signal-iduna-agentur.de (Start, Impressum laut Link), nur wenn dort
 * nichts steht die ältere Adresse auf signal-iduna.de. Wirft nicht; ohne Treffer leere Werte.
 */
export async function fetchSignalIdunaFindings(
  slug: string,
  opts: { fetch?: HtmlFetcher; delayMs?: number; timeoutMs?: number } = {},
): Promise<SiFindings> {
  const get = opts.fetch ?? fetchHtml;
  const timeoutMs = opts.timeoutMs ?? 8000;
  const delayMs = opts.delayMs ?? 400;
  const pages: string[] = [];
  const results: AgencyContact[] = [];
  let sourceUrl: string | null = null;
  let first = true;
  const load = async (url: string) => {
    if (!first) await sleep(delayMs);
    first = false;
    pages.push(url);
    return get(url, timeoutMs).catch(() => null);
  };
  for (const site of signalIdunaPages(slug)) {
    const home = await load(site.home);
    const impressumUrl = (home && findImpressumLink(home, site.home)) || site.impressum;
    const impressum = await load(impressumUrl);
    for (const [html, url] of [[home, site.home], [impressum, impressumUrl]] as const) {
      if (!html) continue;
      const c = extractAgencyContact(html);
      if (c.phones.length || c.zip) {
        results.push(c);
        sourceUrl ??= url;
      }
    }
    const merged = mergeAgencyContacts(results);
    if (merged.phones.length && merged.zip) break; // Agenturseite reicht
  }
  return { found: mergeAgencyContacts(results), sourceUrl, pages };
}

type ContactRow = {
  id: string;
  name: string;
  street: string | null;
  zip: string | null;
  city: string | null;
  phone: string | null;
  detectedData: Prisma.JsonValue;
  phones: { phone: string }[];
};

export type ApplyResult = { phones: { raw: string; label: string; result: AddResult }[]; addressFields: string[] };

const empty = (v: string | null | undefined) => !v?.trim();
const FIELD_LABEL: Record<string, string> = { street: "Straße", zip: "PLZ", city: "Ort" };

/** Welche Adressfelder würden gefüllt? Nur leere, und nicht mit einer anderen PLZ mischen. */
export function addressFill(c: Pick<ContactRow, "street" | "zip" | "city">, f: Pick<AgencyContact, "street" | "zip" | "city">) {
  const data: { street?: string; zip?: string; city?: string } = {};
  if (!f.zip || !f.city) return data;
  if (!empty(c.zip) && c.zip!.trim() !== f.zip) return data;
  if (empty(c.zip)) data.zip = f.zip;
  if (empty(c.city)) data.city = f.city.slice(0, 200);
  if (empty(c.street) && f.street) data.street = f.street.slice(0, 200);
  return data;
}

/** Funde am Kontakt eintragen (oder im Probelauf nur ausrechnen, was passieren würde). */
export async function applySignalIdunaFindings(c: ContactRow, f: SiFindings, opts: { dryRun: boolean }): Promise<ApplyResult> {
  const out: ApplyResult = { phones: [], addressFields: [] };
  const addr = addressFill(c, f.found);
  out.addressFields = Object.keys(addr);
  if (opts.dryRun) {
    const known = new Set([phoneKey(c.phone), ...c.phones.map((p) => phoneKey(p.phone)), ...(detectedDataOf(c.detectedData).removed ?? []).map((r) => phoneKey(r))].filter(Boolean));
    let hasMain = !empty(c.phone);
    for (const p of f.found.phones) {
      const k = phoneKey(p.e164);
      const result: AddResult = !k ? "skipped" : known.has(k) ? "known" : hasMain ? "added" : "main";
      if (k) known.add(k);
      if (result === "main") hasMain = true;
      out.phones.push({ raw: p.raw, label: p.label, result });
    }
    return out;
  }
  if (out.addressFields.length) {
    const where: Prisma.SalesContactWhereInput = { id: c.id };
    await prisma.$transaction([
      prisma.salesContact.updateMany({ where, data: { ...addr, addressEnrichedAt: new Date() } }),
      prisma.salesActivity.create({
        data: { contactId: c.id, type: "NOTIZ", note: `Adresse von der Agentur-Webseite ergänzt (${out.addressFields.map((k) => FIELD_LABEL[k]).join(", ")}). Quelle: ${f.sourceUrl ?? "Agenturseite"}` },
      }),
    ]);
  }
  const own = await loadOwnContext();
  for (const p of f.found.phones) {
    const result = await addContactPhone(c.id, p.raw, { source: "WEBSEITE", own, label: p.label === "Telefon" ? null : p.label });
    out.phones.push({ raw: p.raw, label: p.label, result });
  }
  return out;
}

export type SiRunResult = {
  total: number;
  geprueft: number;
  ohneAgenturseite: number;
  seiteOhneTreffer: number;
  mitNummer: number;
  neueNummern: number;
  alsHauptnummer: number;
  adressenErgaenzt: number;
  fehler: number;
  weiterAb: string | null;
  beispiele: { id: string; name: string; seite: string | null; nummern: string[]; adresse: string | null; ergebnis: string }[];
};

export function signalIdunaWhere(): Prisma.SalesContactWhereInput {
  return {
    OR: [
      { insurer: { contains: "iduna", mode: "insensitive" } },
      { email: { endsWith: "@signal-iduna.net", mode: "insensitive" } },
      { email: { endsWith: "@signal-iduna.de", mode: "insensitive" } },
      { url: { contains: "signal-iduna", mode: "insensitive" } },
    ],
  };
}

/**
 * Alle Signal-Iduna-Vertretungen (oder ein Kontakt): Agenturseite lesen, Nummern und leere Adressfelder nachtragen.
 * In Blöcken (limit, weiter mit afterId = weiterAb), damit eine Anfrage nicht zu lange läuft.
 */
export async function signalIdunaNummern(opts: {
  dryRun: boolean;
  contactId?: string;
  limit?: number;
  afterId?: string;
  budgetMs?: number;
  delayMs?: number;
  fetch?: HtmlFetcher;
}): Promise<SiRunResult> {
  const limit = Math.min(Math.max(opts.limit ?? 40, 1), 200);
  const deadline = Date.now() + (opts.budgetMs ?? 240_000);
  const base = signalIdunaWhere();
  const where: Prisma.SalesContactWhereInput = opts.contactId
    ? { id: opts.contactId }
    : { AND: [base, ...(opts.afterId ? [{ id: { gt: opts.afterId } }] : [])] };
  const select = { id: true, name: true, email: true, url: true, insurer: true, street: true, zip: true, city: true, phone: true, detectedData: true, phones: { select: { phone: true } } } as const;
  const [total, rows] = await Promise.all([
    opts.contactId ? Promise.resolve(1) : prisma.salesContact.count({ where: base }),
    prisma.salesContact.findMany({ where, orderBy: { id: "asc" }, take: limit + 1, select }),
  ]);
  const r: SiRunResult = { total, geprueft: 0, ohneAgenturseite: 0, seiteOhneTreffer: 0, mitNummer: 0, neueNummern: 0, alsHauptnummer: 0, adressenErgaenzt: 0, fehler: 0, weiterAb: null, beispiele: [] };
  const batch = rows.slice(0, limit);
  let lastId: string | null = null;
  let stoppedEarly = false;
  for (const c of batch) {
    if (Date.now() > deadline) {
      stoppedEarly = true;
      break;
    }
    lastId = c.id;
    r.geprueft++;
    if (opts.contactId && !isSignalIdunaContact(c)) {
      r.beispiele.push({ id: c.id, name: c.name, seite: null, nummern: [], adresse: null, ergebnis: "kein Signal-Iduna-Kontakt" });
      continue;
    }
    const slug = signalIdunaSlug(c);
    if (!slug) {
      r.ohneAgenturseite++;
      continue;
    }
    try {
      const f = await fetchSignalIdunaFindings(slug, { fetch: opts.fetch, delayMs: opts.delayMs });
      if (!f.found.phones.length && !f.found.zip) {
        r.seiteOhneTreffer++;
        if (r.beispiele.length < 15) r.beispiele.push({ id: c.id, name: c.name, seite: f.pages[0] ?? null, nummern: [], adresse: null, ergebnis: "nichts gefunden" });
        continue;
      }
      if (f.found.phones.length) r.mitNummer++;
      const a = await applySignalIdunaFindings(c, f, { dryRun: opts.dryRun });
      const neu = a.phones.filter((p) => p.result === "main" || p.result === "added");
      r.neueNummern += neu.length;
      r.alsHauptnummer += a.phones.filter((p) => p.result === "main").length;
      if (a.addressFields.length) r.adressenErgaenzt++;
      if (r.beispiele.length < 15 && (neu.length || a.addressFields.length || opts.contactId)) {
        r.beispiele.push({
          id: c.id,
          name: c.name,
          seite: f.sourceUrl,
          nummern: a.phones.map((p) => `${p.raw} (${p.label}: ${p.result === "main" ? "Hauptnummer" : p.result === "added" ? "weitere Nummer" : "schon da"})`),
          adresse: f.found.zip ? [f.found.street, `${f.found.zip} ${f.found.city}`].filter(Boolean).join(", ") : null,
          ergebnis: a.addressFields.length ? `Adresse: ${a.addressFields.map((k) => FIELD_LABEL[k]).join(", ")}` : "Adresse unverändert",
        });
      }
    } catch (err) {
      r.fehler++;
      if (r.beispiele.length < 15) r.beispiele.push({ id: c.id, name: c.name, seite: null, nummern: [], adresse: null, ergebnis: `Fehler: ${err instanceof Error ? err.message.slice(0, 120) : "unbekannt"}` });
    }
  }
  if (!opts.contactId && lastId && (stoppedEarly || rows.length > limit)) r.weiterAb = lastId;
  return r;
}
