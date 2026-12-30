// Neuer Versuch nach vorübergehendem Kontofehler (Ole, 30.12.2026, Fall Valtureon). Regeln: lib/whatsapp/konto-retry.ts.
//   Vormerken: runOutreach (Fehler beim Senden), markLeadOutreachFailed (Zustellfehler aus dem Webhook),
//              sendBookingConfirmation bzw. handleFailedStatus (Terminbestätigung), Migration (Abgleich beim Deploy).
//   Versuch:   runKontoRetry im WhatsApp-Cron, je Lead höchstens alle 2 Stunden, Mo bis Sa 8 bis 20 Uhr, bis Eingang + 72 h.
//              Erstanschreiben über runOutreach (alle bisherigen Prüfungen: Einwilligung, STOPP, kein WhatsApp, Vorlage,
//              Erstinformation), mit gebuchtem Termin stattdessen die Terminbestätigung. Ist die Nachricht angekommen, hat
//              der Lead geantwortet oder ist er nicht mehr neu, endet die Vormerkung.

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { reportError } from "@/lib/monitoring";
import { imVersandfenster } from "@/lib/versandruhe";
import { KONTO_RETRY_ABSTAND_MS, KONTO_RETRY_STUNDEN, kontoRetryCode, retryAktion, retryBis, type RetryLage } from "@/lib/whatsapp/konto-retry";

/**
 * Lead für einen neuen Versuch vormerken, wenn der Fehler ein vorübergehender Kontofehler ist und die 72 Stunden ab Eingang
 * noch laufen. Rückgabe: vorgemerkt (true) bzw. nicht (kein solcher Fehler, Frist vorbei, Lead gelöscht).
 */
export async function kontoRetryVormerken(leadId: string, fehler: number | string | null | undefined, now = new Date()): Promise<boolean> {
  if (kontoRetryCode(fehler) == null) return false;
  const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { createdAt: true, erasedAt: true, waRetryAt: true } });
  if (!lead || lead.erasedAt) return false;
  const bis = retryBis(lead.createdAt);
  if (bis.getTime() <= now.getTime()) return false;
  // Erster Fehler: nächster Versuch frühestens in 2 Stunden (waRetryAt); bei späteren gilt der Zeitpunkt des Versuchs
  await prisma.lead.update({ where: { id: leadId }, data: { waRetryUntil: bis, ...(lead.waRetryAt ? {} : { waRetryAt: now }) } });
  return true;
}

/** Ist dieser Lead schon für einen neuen Versuch vorgemerkt (Frist offen)? */
export async function kontoRetryVorgemerkt(leadId: string, now = new Date()): Promise<boolean> {
  const l = await prisma.lead.findUnique({ where: { id: leadId }, select: { waRetryUntil: true } }).catch(() => null);
  return !!l?.waRetryUntil && l.waRetryUntil.getTime() > now.getTime();
}

/** Ausgehende Nachricht ohne Zustellfehler (Status „failed“ bzw. Meta-Code). */
const ZUGESTELLT: Prisma.MessageWhereInput = { direction: "outbound", errorCode: null, OR: [{ status: null }, { status: { not: "failed" } }] };

/** Stand des Leads für die Entscheidung (retryAktion). */
async function lageVon(lead: { id: string; customerId: string; phone: string | null; status: string | null }, now: Date) {
  const convs = await prisma.conversation.findMany({
    where: { customerId: lead.customerId, OR: [{ leadId: lead.id }, ...(lead.phone ? [{ contactPhone: lead.phone }] : [])] },
    select: { id: true },
  });
  const ids = convs.map((c) => c.id);
  const termin = await prisma.appointment.findFirst({
    where: { status: "booked", startsAt: { gt: now }, OR: [{ leadId: lead.id }, ...(ids.length ? [{ conversationId: { in: ids } }] : [])] },
    orderBy: { startsAt: "asc" },
    select: { id: true, createdAt: true, startsAt: true, mode: true, meetUrl: true, ort: true, conversationId: true },
  });
  const [antwort, erstOk, bestaetigungOk] = ids.length
    ? await Promise.all([
        prisma.message.count({ where: { conversationId: { in: ids }, direction: "inbound" } }),
        prisma.message.count({ where: { conversationId: { in: ids }, ...ZUGESTELLT, purpose: { startsWith: "outreach" } } }),
        termin
          ? prisma.message.count({ where: { conversationId: { in: ids }, ...ZUGESTELLT, purpose: { in: ["booking_confirmation", "reschedule"] }, createdAt: { gte: termin.createdAt } } })
          : Promise.resolve(0),
      ])
    : [0, 0, 0];
  const lage: RetryLage = { status: lead.status, antwort: antwort > 0, termin: !!termin, erstOk: erstOk > 0, bestaetigungOk: bestaetigungOk > 0 };
  return { lage, termin };
}

export type RetryErgebnis = { leadId: string; ergebnis: "erstanschreiben" | "termin" | "fertig" | "fehler"; grund?: string };

/**
 * Einen Lead jetzt neu versuchen (ohne Zeitfenster und Abstand; der Cron prüft beides vorher, die Ops-Aktion nicht).
 * Erstanschreiben bzw. mit Termin die Terminbestätigung; sonst endet die Vormerkung.
 */
export async function kontoRetryLead(leadId: string, now = new Date()): Promise<RetryErgebnis> {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: { id: true, customerId: true, name: true, phone: true, status: true, erasedAt: true, waUnavailableAt: true, outreachAt: true, outreachStatus: true, nachrichtenPausiertAt: true },
  });
  if (!lead || lead.erasedAt || !lead.phone || lead.waUnavailableAt || lead.nachrichtenPausiertAt) {
    if (lead) await prisma.lead.update({ where: { id: lead.id }, data: { waRetryUntil: null } });
    return { leadId, ergebnis: "fertig", grund: !lead ? "kein_lead" : lead.nachrichtenPausiertAt ? "pausiert" : "kein_kontakt" };
  }
  const { lage, termin } = await lageVon(lead, now);
  const a = retryAktion(lage);
  if (a.aktion === "fertig") {
    await prisma.lead.update({ where: { id: lead.id }, data: { waRetryUntil: null } });
    return { leadId, ergebnis: "fertig", grund: a.grund };
  }
  if (a.aktion === "termin" && termin) {
    const to = (termin.conversationId ? (await prisma.conversation.findUnique({ where: { id: termin.conversationId }, select: { contactPhone: true } }))?.contactPhone : null) ?? lead.phone;
    try {
      const { sendBookingConfirmation } = await import("@/lib/whatsapp/reminders");
      await sendBookingConfirmation({ customerId: lead.customerId, to, name: lead.name, leadId: lead.id, startsAt: termin.startsAt, mode: termin.mode, meetUrl: termin.meetUrl, ort: termin.ort, appointmentId: termin.id });
      return { leadId, ergebnis: "termin" };
    } catch (err) {
      // Wieder ein Kontofehler: bleibt vorgemerkt (sendBookingConfirmation merkt vor); sonst endet die Vormerkung
      const msg = err instanceof Error ? err.message : String(err);
      if (kontoRetryCode(msg) == null) await prisma.lead.update({ where: { id: lead.id }, data: { waRetryUntil: null } });
      return { leadId, ergebnis: "fehler", grund: msg.replace(/\d{6,}/g, (m) => (kontoRetryCode(m) ? m : "#")).slice(0, 160) };
    }
  }
  // Erstanschreiben über den normalen Ablauf (runOutreach, nur dieser Lead): dafür das bisherige Ergebnis freigeben
  const vorher = { outreachAt: lead.outreachAt, outreachStatus: lead.outreachStatus };
  await prisma.lead.update({ where: { id: lead.id }, data: { outreachAt: null } });
  const { runOutreach } = await import("@/lib/whatsapp/outreach");
  const r = await runOutreach(lead.customerId, { leadIds: [lead.id] });
  if (r.sent > 0) return { leadId, ergebnis: "erstanschreiben" };
  // Nichts versucht (z. B. Assistent bzw. Erstanschreiben aus, Konto nicht verbunden): bisheriges Ergebnis zurück
  await prisma.lead.updateMany({ where: { id: lead.id, outreachAt: null, outreachStatus: vorher.outreachStatus }, data: { outreachAt: vorher.outreachAt ?? now } });
  return { leadId, ergebnis: "fehler", grund: (r.errors[0] ?? (r.customers ? "uebersprungen" : "erstanschreiben_aus")).replace(/\d{6,}/g, (m) => (kontoRetryCode(m) ? m : "#")).slice(0, 160) };
}

/**
 * WhatsApp-Cron: vorgemerkte Leads neu versuchen (Mo bis Sa 8 bis 20 Uhr, je Lead höchstens alle 2 Stunden, bis Eingang +
 * 72 h). Atomar je Lead beansprucht (waRetryAt), damit überlappende Läufe nicht doppelt senden.
 */
export async function runKontoRetry(now = new Date()): Promise<RetryErgebnis[]> {
  if (!imVersandfenster(now, KONTO_RETRY_STUNDEN)) return [];
  const faellig = { waRetryUntil: { gt: now }, erasedAt: null, OR: [{ waRetryAt: null }, { waRetryAt: { lte: new Date(now.getTime() - KONTO_RETRY_ABSTAND_MS) } }] };
  const leads = await prisma.lead.findMany({ where: faellig, select: { id: true }, orderBy: { createdAt: "asc" }, take: 20 });
  const out: RetryErgebnis[] = [];
  for (const l of leads) {
    const claim = await prisma.lead.updateMany({ where: { id: l.id, ...faellig }, data: { waRetryAt: now } });
    if (!claim.count) continue;
    const r = await kontoRetryLead(l.id, now).catch((err: unknown) => {
      reportError(err, "konto-retry", { lead: l.id });
      return { leadId: l.id, ergebnis: "fehler" as const, grund: "ausnahme" };
    });
    console.info(`[konto-retry] lead=${l.id} ergebnis=${r.ergebnis}${r.grund ? ` grund=${r.grund}` : ""}`);
    out.push(r);
  }
  return out;
}
