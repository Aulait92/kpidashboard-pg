"use server";

import { revalidatePath } from "next/cache";
import { getCurrentSession } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { graphApi } from "@/lib/kampagnen/builder";
import { bildDateiPruefen, MAX_BILDER, type TextVariante } from "@/lib/kampagnen/anzeige-hinzufuegen";
import { anzeigeAktivieren, anzeigenAnlegen, type AngelegteAnzeige, type BildDatei } from "@/lib/kampagnen/anzeige-hinzufuegen-server";
import { kanalBeschreibung, type KiBild } from "@/lib/kampagnen/anzeige-ki";
import { anzeigeKiVorschlag, type KiKundenKontext } from "@/lib/kampagnen/anzeige-ki-server";

// Anzeige hinzufügen (Kundenakte › Leads › Anzeige hinzufügen, Ole 01.12.2026). Nur Admins. Anlegen immer pausiert,
// Aktivieren je Anzeige als eigener, bestätigter Klick. Beides im Änderungsprotokoll.

async function requireAdmin() {
  const s = await getCurrentSession();
  if (!s || s.role !== "ADMIN") throw new Error("Nur Admins.");
  return s;
}

const pfad = (customerId: string) => `/admin/neu/kunden/${customerId}/anzeige`;

async function werbekonto(customerId: string): Promise<string> {
  const c = await prisma.customer.findUnique({ where: { id: customerId }, select: { metaAdAccountId: true } });
  const konto = (c?.metaAdAccountId ?? "").trim().replace(/^act_/, "");
  if (!/^\d+$/.test(konto)) throw new Error("Für diesen Kunden ist kein Meta-Werbekonto hinterlegt.");
  return konto;
}

export type AnlegenState = { angelegt?: AngelegteAnzeige[]; error?: string };

export async function anzeigenAnlegenAction(_prev: AnlegenState, fd: FormData): Promise<AnlegenState> {
  try {
    const s = await requireAdmin();
    const customerId = String(fd.get("customerId") ?? "");
    const adAccountId = await werbekonto(customerId);
    let texte: TextVariante[] = [];
    try {
      const raw = JSON.parse(String(fd.get("texte") ?? "[]")) as unknown;
      texte = Array.isArray(raw) ? raw.map((t) => ({ haupttext: String(t?.haupttext ?? ""), ueberschrift: String(t?.ueberschrift ?? ""), beschreibung: String(t?.beschreibung ?? "") })) : [];
    } catch {
      return { error: "Texte nicht lesbar, bitte Seite neu laden." };
    }
    const dateien: BildDatei[] = [];
    for (const f of fd.getAll("dateien")) {
      if (!(f instanceof File) || f.size === 0) continue;
      const fehler = bildDateiPruefen(f);
      if (fehler) return { error: fehler };
      dateien.push({ bytes: Buffer.from(await f.arrayBuffer()), type: f.type, name: f.name });
    }
    const bilder = fd.getAll("bild").map(String).filter(Boolean);
    if (bilder.length + dateien.length > MAX_BILDER) return { error: `Höchstens ${MAX_BILDER} Bilder.` };

    const r = await anzeigenAnlegen(
      graphApi,
      {
        adAccountId,
        campaignId: String(fd.get("campaignId") ?? ""),
        vorlageAdId: String(fd.get("vorlageAdId") ?? ""),
        adSetId: String(fd.get("adSetId") ?? ""),
        kurzname: String(fd.get("kurzname") ?? ""),
        texte,
        bilder,
        dateien,
      },
      async (buffer, contentType, key) => (await import("@/lib/r2")).uploadImageToR2({ buffer, key, contentType }),
    );
    const actor = { id: s.userId, email: s.email, role: s.role };
    for (const a of r.angelegt) {
      await audit("meta.anzeige_hinzugefuegt", {
        entity: "MetaAd",
        entityId: a.adId,
        customerId,
        actor,
        details: { name: a.name, variante: a.variante, adSetId: a.adSetId, creativeId: a.creativeId, campaignId: String(fd.get("campaignId") ?? ""), vorlage: r.vorlage, vorschau: a.vorschau, manager: a.manager, status: "PAUSED" },
      });
    }
    revalidatePath(pfad(customerId));
    return { angelegt: r.angelegt, error: r.error };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Anlegen fehlgeschlagen." };
  }
}

export type AktivierenState = { ok?: boolean; error?: string };

/** Eine hier angelegte Anzeige aktivieren. Andere Anzeigen des Kontos werden hier nie aktiviert. */
export async function anzeigeAktivierenAction(customerId: string, adId: string): Promise<AktivierenState> {
  try {
    const s = await requireAdmin();
    const adAccountId = await werbekonto(customerId);
    const hier = await prisma.auditLog.findFirst({ where: { action: "meta.anzeige_hinzugefuegt", customerId, entityId: adId }, select: { id: true } });
    if (!hier) return { error: "Nur hier angelegte Anzeigen lassen sich hier aktivieren." };
    const r = await anzeigeAktivieren(graphApi, adAccountId, adId);
    await audit("meta.anzeige_aktiviert", { entity: "MetaAd", entityId: adId, customerId, actor: { id: s.userId, email: s.email, role: s.role }, details: { name: r.name } });
    revalidatePath(pfad(customerId));
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Aktivieren fehlgeschlagen." };
  }
}

export type KiState = { texte?: TextVariante[]; bilder?: KiBild[]; thema?: string; hinweis?: string; error?: string };

/** Kundenangaben für den Texter aus dem Kampagnen-Kontext (ohne Vorlagen); ohne Kontext nur der Name. */
async function kiKundenKontext(customerId: string, produkt: string): Promise<KiKundenKontext> {
  try {
    const { loadCampaignContext } = await import("@/lib/kampagnen/context");
    const c = await loadCampaignContext(customerId, produkt, { vorlagen: false });
    return {
      kunde: c.customerName,
      vermittler: c.advisorName,
      vermittlerTyp: c.vermittlerTyp,
      versicherer: c.insurer,
      ort: [c.zip, c.city].filter(Boolean).join(" ") || c.region,
      kanal: kanalBeschreibung(c),
      besonderheiten: c.special,
    };
  } catch {
    const c = await prisma.customer.findUnique({ where: { id: customerId }, select: { name: true } });
    return { kunde: c?.name ?? "", vermittler: c?.name ?? "", vermittlerTyp: "vertreter", versicherer: null, ort: null, kanal: null, besonderheiten: null };
  }
}

/**
 * „Mit KI füllen“: 4 Texte und 3 Creatives für die gewählte Vorlage vorschlagen. Legt bei Meta nichts an; das Formular
 * wird gefüllt, angelegt wird erst mit „N Anzeigen pausiert anlegen“. Protokoll mit Anzahl und Kosten, ohne Texte.
 */
export async function anzeigeKiFuellenAction(e: { customerId: string; campaignId: string; vorlageAdId: string; kurzname: string; thema: string }): Promise<KiState> {
  try {
    const s = await requireAdmin();
    const adAccountId = await werbekonto(e.customerId);
    const [{ claudeCall }, { creativeErzeugen }] = await Promise.all([import("@/lib/kampagnen/llm"), import("@/lib/kampagnen/anzeige-creative-server")]);
    const r = await anzeigeKiVorschlag(
      graphApi,
      { customerId: e.customerId, adAccountId, campaignId: e.campaignId, vorlageAdId: e.vorlageAdId, kurzname: e.kurzname, thema: e.thema },
      { llm: claudeCall, creative: creativeErzeugen, kontext: kiKundenKontext },
    );
    await audit("meta.anzeige_ki_vorschlag", {
      entity: "MetaAd",
      entityId: e.vorlageAdId,
      customerId: e.customerId,
      actor: { id: s.userId, email: s.email, role: s.role },
      details: {
        campaignId: e.campaignId,
        vorlage: e.vorlageAdId,
        thema: r.thema,
        texte: r.texte.length,
        bilder: r.bilder.length,
        bildFehler: r.fehler.length,
        fotoQuellen: r.fotos.map((f) => f.quelle),
        tokensIn: r.usage.tokensIn,
        tokensOut: r.usage.tokensOut,
        costCents: r.usage.costCents,
      },
    });
    const hinweis = r.fehler.length ? `${r.bilder.length} von 3 Bildern erstellt. ${r.fehler[0]}` : undefined;
    return { texte: r.texte, bilder: r.bilder, thema: r.thema, hinweis };
  } catch (err) {
    // Ungültige KI-Antwort nach 2 Versuchen: Kosten trotzdem protokollieren
    const usage = (err as { usage?: { tokensIn: number; tokensOut: number; costCents: number } })?.usage;
    if (usage) await audit("meta.anzeige_ki_vorschlag", { entity: "MetaAd", entityId: e.vorlageAdId, customerId: e.customerId, details: { campaignId: e.campaignId, texte: 0, bilder: 0, fehlgeschlagen: true, ...usage } });
    return { error: err instanceof Error ? err.message : "KI-Vorschlag fehlgeschlagen." };
  }
}
