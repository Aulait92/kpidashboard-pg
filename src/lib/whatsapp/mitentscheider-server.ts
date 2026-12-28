// Mitentscheider beim Termin (Ole, 28.12.2026): Wer laut Funnel bzw. Chat mitentscheidet, bekommt im ersten
// Terminvorschlag, in der Bestätigung, nach „Ja, ich bin da“, am Vortag und 1 Stunde vorher einen Satz, dass der Partner
// bzw. die Partnerin (oder wer sonst mitentscheidet) beim Termin dabei sein soll. Ohne neue Meta-Vorlage: der Satz steht
// im Freitext bzw. in den freien Platzhaltern der bestehenden Vorlagen (reminder v6 {{4}}, reminder_soon v6 {{4}},
// booking_confirmation bis v7 {{4}}). Splittest mitentscheider_hinweis (lib/experimente.ts), Texte gespraech.ts.

import type { Ansprache } from "@/lib/ansprache";
import type { Variante } from "@/lib/experimente";
import { mitentscheiderBekannt, mitentscheiderSatz, mitentscheiderVorschlagSatz, type Mitentscheider } from "@/lib/whatsapp/gespraech";

type Eingabe = { an: Ansprache; formular: { label: string; value: string }[]; angaben?: unknown; leadId?: string | null };

/** Wer mitentscheidet und welche Fassung der Lead sieht; null = niemand bzw. unbekannt (kein Satz, keine Zuteilung). */
export async function mitentscheiderStand(o: Eingabe): Promise<{ wer: Mitentscheider; v: Variante } | null> {
  const wer = mitentscheiderBekannt(o.formular, o.angaben);
  if (!wer) return null;
  const v: Variante = o.leadId ? await import("@/lib/experimente").then((m) => m.variante("mitentscheider_hinweis", o.leadId)).catch(() => "a" as const) : "a";
  return { wer, v };
}

/** Satz für Bestätigung und Erinnerungen; null = kein Mitentscheider bekannt. Fehler: null (die Nachricht geht ohne Satz). */
export async function mitentscheiderHinweis(o: Eingabe): Promise<string | null> {
  const s = await mitentscheiderStand(o).catch(() => null);
  return s ? mitentscheiderSatz(o.an, s.wer, s.v) : null;
}

/** Satz am Ende des ersten Terminvorschlags; null = kein Mitentscheider bekannt. */
export async function mitentscheiderVorschlagHinweis(o: Eingabe): Promise<string | null> {
  const s = await mitentscheiderStand(o).catch(() => null);
  return s ? mitentscheiderVorschlagSatz(o.an, s.wer, s.v) : null;
}

/**
 * Wie mitentscheiderHinweis, aber Formular (Lead.formData) und Chat-Angaben (Conversation.qualificationData) werden hier
 * geladen, z. B. für die Bestätigung direkt nach der Buchung. Ohne Lead: null.
 */
export async function mitentscheiderHinweisFuerLead(o: { customerId: string; leadId: string | null | undefined; phone?: string | null; an: Ansprache }): Promise<string | null> {
  if (!o.leadId) return null;
  try {
    const { prisma } = await import("@/lib/prisma");
    const { splitHealthAnswers } = await import("@/lib/gesundheitsdaten");
    const [lead, conv] = await Promise.all([
      prisma.lead.findUnique({ where: { id: o.leadId }, select: { formData: true } }),
      o.phone ? prisma.conversation.findUnique({ where: { customerId_contactPhone: { customerId: o.customerId, contactPhone: o.phone } }, select: { qualificationData: true } }) : null,
    ]);
    const roh = Array.isArray(lead?.formData) ? (lead.formData as unknown[]) : [];
    const formular = splitHealthAnswers(
      roh.flatMap((x) => (x && typeof x === "object" && typeof (x as { label?: unknown }).label === "string" && typeof (x as { value?: unknown }).value === "string" ? [{ label: (x as { label: string }).label, value: (x as { value: string }).value }] : [])),
    ).normal;
    return await mitentscheiderHinweis({ an: o.an, formular, angaben: conv?.qualificationData, leadId: o.leadId });
  } catch {
    return null;
  }
}
