// Zusage und Erinnerungen mit Angebot, Datenbank-Teil (Ole, 20.12.2026). Texte und Regeln: lib/termin-zusage.ts.
//   - angabenVollstaendig / angebotFuerErinnerung: Nennen Vortag und 1 Stunde vorher das Angebot? Nur bei vollständigen
//     Angaben (gleiche Fragen-Engine wie die Erfolgsseite, termin-strecke.ts seitenStand) und Fassung a des Splittests
//     erinnerung_angebot (b = bisherige Texte). WhatsApp, E-Mail und SMS-Ersatz fragen hier, damit alle gleich sprechen.
//   - zusageGezeigt / zusageSpeichern / zusageOrtSpeichern: Schritt „Zusage“ der Erfolgsseite (Messung über die Merker der
//     Strecke, wie die übrigen Schritte; lib/vorab-auswertung.ts ZUSAGE_MERKER).

import { prisma } from "@/lib/prisma";
import { istZusageOrt, type AngebotErinnerung, type ZusageOrt } from "@/lib/termin-zusage";
import { ZUSAGE_MERKER } from "@/lib/vorab-auswertung";

/** Hat der Lead für diesen Termin alle Fragen zur Angebotsberechnung beantwortet (bzw. lagen alle Angaben schon vor)? */
export async function angabenVollstaendig(conversationId: string, appointmentId: string, now = new Date()): Promise<boolean> {
  const { seitenStand } = await import("@/lib/whatsapp/termin-strecke");
  const st = await seitenStand(conversationId, appointmentId, now).catch(() => null);
  return !!st && !st.rest && st.fragen.length === 0;
}

/** Gibt es für das Produkt des Termins Fragen zur Angebotsberechnung (Angebot üblich)? */
export async function angebotUeblich(conversationId: string, appointmentId: string, now = new Date()): Promise<boolean> {
  const { seitenStand } = await import("@/lib/whatsapp/termin-strecke");
  return !!(await seitenStand(conversationId, appointmentId, now).catch(() => null));
}

/**
 * Sollen die Erinnerungen dieses Termins das Angebot nennen? null = bisherige Texte (Angaben unvollständig bzw. Fassung b
 * des Splittests erinnerung_angebot). Zuteilung je Lead (ohne Lead: Standard a ohne Zuteilung).
 */
export async function angebotFuerErinnerung(
  t: { id: string; conversationId: string | null; leadId: string | null; zugesagtAt?: Date | null; preparedAt?: Date | null },
  now = new Date(),
): Promise<AngebotErinnerung | null> {
  try {
    if (!(await angabenVollstaendig(t.conversationId ?? "", t.id, now))) return null;
    if (t.leadId) {
      const { variante } = await import("@/lib/experimente");
      if ((await variante("erinnerung_angebot", t.leadId)) === "b") return null;
    }
    return { zugesagt: !!t.zugesagtAt, vorbereitet: !!t.preparedAt };
  } catch (err) {
    console.error("[erinnerung angebot]", err instanceof Error ? err.message.slice(0, 160) : err);
    return null;
  }
}

type ZusageTermin = { id: string; conversationId: string | null; leadId: string | null; customerId: string };

async function terminZuToken(token: string): Promise<(ZusageTermin & { zugesagtAt: Date | null }) | null> {
  if (!token || !/^[A-Za-z0-9_-]{10,200}$/.test(token)) return null;
  return prisma.appointment.findFirst({
    where: { manageToken: token, status: "booked", startsAt: { gt: new Date() } },
    select: { id: true, conversationId: true, leadId: true, customerId: true, zugesagtAt: true },
  });
}

async function merker(t: ZusageTermin, kind: string, daten: Record<string, unknown> = {}, einmal = true): Promise<void> {
  if (!t.conversationId && !t.leadId) return;
  const m = await import("@/lib/whatsapp/termin-strecke");
  if (einmal && (await m.schrittErledigt(t.conversationId ?? "", t.id, [kind]))) return;
  await m.merke(t.conversationId ?? "", kind, { appointmentId: t.id, ...daten });
}

/** Schritt „Zusage“ gezeigt (Messung, einmal je Termin). */
export async function zusageGezeigt(token: string): Promise<void> {
  const t = await terminZuToken(token);
  if (t) await merker(t, ZUSAGE_MERKER.gezeigt);
}

/** [Ich bin dabei]: Zusage am Termin (einmal), Merker und Vermerk im Verlauf des Leads. */
export async function zusageSpeichern(token: string, now = new Date()): Promise<boolean> {
  const t = await terminZuToken(token);
  if (!t) return false;
  if (!t.zugesagtAt) {
    const r = await prisma.appointment.updateMany({ where: { id: t.id, zugesagtAt: null }, data: { zugesagtAt: now } });
    if (r.count && t.leadId) {
      const { logLeadHistory } = await import("@/lib/lead-history");
      await logLeadHistory(t.leadId, "notiz", "Termin zugesagt (Buchungsseite: „Ich bin dabei“)", { customerId: t.customerId, userId: null }).catch(() => null);
    }
  }
  await merker(t, ZUSAGE_MERKER.ja).catch(() => null);
  return true;
}

/** „Wo sind Sie zum Termin?“: Ort am Termin (letzte Wahl gilt), Merker mit der Antwort. */
export async function zusageOrtSpeichern(token: string, ort: ZusageOrt): Promise<boolean> {
  if (!istZusageOrt(ort)) return false;
  const t = await terminZuToken(token);
  if (!t) return false;
  await prisma.appointment.update({ where: { id: t.id }, data: { zusageOrt: ort } });
  await merker(t, ZUSAGE_MERKER.ort, { art: ort }).catch(() => null);
  return true;
}
