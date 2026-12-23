// Meta-Leadformular als Pay-per-Lead-Quelle (Ole, 01.12.2026: Katzenleads aus dem eigenen Werbekonto, Formular auf der
// Seite „Pfotenschutz“). Ist an der Formular-Zuordnung LeadSource.pplPool gesetzt, geht der Lead nicht an den Kunden der
// Zuordnung, sondern in den PPL-Pool (lib/ppl/engine.ts ingestPoolLead): Dublette, Telefonprüfung, Filter (z. B. Tieralter),
// Tagesdeckel, Verteilung, Lieferung. Die Einwilligung des Formulars (Wortlaut, Fassung, Zeitpunkt) geht als Nachweis mit;
// die Kanäle stehen nur drin, wenn der Text sie nennt (ohne „WhatsApp“ kein WhatsApp-Anschreiben beim Käufer).

import { prisma } from "@/lib/prisma";
import { consentStateOf, istKnopfFassung } from "@/lib/einwilligung-leadformular";
import type { PoolEinwilligung } from "@/lib/ppl/einwilligung-nachweis";
import { mergeAd } from "@/lib/anzeige";
import type { IncomingLead } from "@/lib/lead-intake";

/** Kontaktfelder, die der PPL-Eingang am Schlüssel erkennt (bleiben unübersetzt). */
const KONTAKT = new Set(["full_name", "name", "first_name", "last_name", "vorname", "nachname", "phone_number", "phone", "whatsapp_number", "telefonnummer", "telefon", "handynummer", "email", "e-mail", "e_mail", "emailadresse"]);

/** Kanäle, die der Einwilligungstext ausdrücklich nennt. */
export function kanaeleAusText(text: string): string[] {
  const t = text.toLowerCase();
  return [/\btelefon|anruf|\banrufen/.test(t) && "Telefon", /e-?mail/.test(t) && "E-Mail", /whats\s?app/.test(t) && "WhatsApp", /\bsms\b/.test(t) && "SMS"].filter(Boolean) as string[];
}

type Quelle = { id: string; formId: string; productKey: string; questionLabels: unknown; consentVersion: string | null; consentText: string | null };

/** Einwilligungsnachweis aus dem Formular; null = nicht nachgewiesen. "fehlt" = Häkchen nicht gesetzt. */
export function formularEinwilligung(inc: Pick<IncomingLead, "disclaimer" | "createdAt" | "formId">, src: Pick<Quelle, "consentVersion" | "consentText">, now = new Date()): PoolEinwilligung | "fehlt" | null {
  const responses = inc.disclaimer ?? null;
  const knopf = !responses && istKnopfFassung(src.consentVersion);
  const state = knopf ? "ja" : consentStateOf(responses);
  if (state === "nein") return "fehlt";
  if (state !== "ja" || !src.consentText?.trim()) return null;
  const at = new Date(inc.createdAt);
  return {
    at: (Number.isNaN(at.getTime()) || at > now ? now : at).toISOString(),
    funnel: `meta:${inc.formId ?? ""}`.slice(0, 60),
    version: src.consentVersion ?? "meta-formular",
    text: src.consentText.trim(),
    kanaele: kanaeleAusText(src.consentText),
    knopf: knopf ? "Senden" : "Häkchen im Formular",
  };
}

/** Feldnamen über die Fragen-Beschriftungen der Zuordnung lesbar machen (Kontaktfelder bleiben). */
export function poolFelder(fields: Record<string, string>, labels: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) {
    const val = String(v ?? "").replace(/_/g, " ").trim();
    if (!val) continue;
    out[KONTAKT.has(k.toLowerCase()) ? k : (labels[k] ?? k)] = val;
  }
  return out;
}

export async function ingestPplFormular(inc: IncomingLead, src: Quelle, via: "meta" | "zapier"): Promise<{ status: "ppl"; leadId?: string; result: string }> {
  const { ingestPoolLead } = await import("@/lib/ppl/engine");
  const fields = poolFelder(inc.fields, (src.questionLabels ?? {}) as Record<string, string>);
  // Formular ohne Häkchen und ohne bekannte Fassung (z. B. Pfotenschutz nach Umstellung auf Einwilligung per „Senden“,
  // Ole 23.12.2026): einmal den Text bei Meta lesen und als Knopf-Fassung an der Zuordnung speichern.
  if (!inc.disclaimer && !src.consentVersion && inc.formId) {
    const { knopfEinwilligungNachtragen } = await import("@/lib/einwilligung-knopf-server");
    if (await knopfEinwilligungNachtragen(inc.formId, { ohneLeads: true })) {
      const neu = await prisma.leadSource.findUnique({ where: { id: src.id }, select: { consentVersion: true, consentText: true } });
      if (neu) Object.assign(src, neu);
    }
  }
  const einw = formularEinwilligung(inc, src);
  await prisma.leadSource.update({ where: { id: src.id }, data: { lastLeadAt: new Date(), lastConsentState: einw === "fehlt" ? "nein" : einw ? "ja" : "ohne" } }).catch(() => {});
  const externalId = inc.externalId ? `meta:${inc.externalId}` : null;
  if (einw === "fehlt") {
    // Ohne Einwilligung nicht weitergeben: als ungültig im Pool sichtbar, Kontaktdaten löscht die Aufräumfrist
    if (externalId && (await prisma.poolLead.findUnique({ where: { externalId }, select: { id: true } }))) return { status: "ppl", result: "duplicate" };
    await prisma.poolLead.create({ data: { externalId, productKey: src.productKey, via: `${via}-formular`, status: "invalid", reason: "Einwilligung im Formular fehlt" } });
    return { status: "ppl", result: "invalid" };
  }
  const r = await ingestPoolLead({
    externalId,
    productKey: src.productKey,
    via: `${via}-formular`,
    fields,
    ad: mergeAd(inc.ad, { adFormId: inc.formId, adCampaignName: inc.campaignName, adName: inc.adName }),
    consent: einw,
  });
  return { status: "ppl", ...(r.leadId ? { leadId: r.leadId } : {}), result: r.status };
}
