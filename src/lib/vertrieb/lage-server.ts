// Daten für „Lage erkennen“ (Ole, 24.11.2026) laden: nur Zeitpunkte, Status, Titel und Betreffzeilen, keine Mailtexte
// (der Mailtext wird nur hier auf „enthält ein Video“ geprüft und verlässt den Server nicht). Regeln und Texte:
// lib/vertrieb/lage.ts. Wirft nicht: bei Fehlern gilt die Lage „allgemein“ (dann der bisherige Text).

import { prisma } from "@/lib/prisma";
import { reportError } from "@/lib/monitoring";
import { SUPPORT_CUSTOMER_ID } from "@/lib/whatsapp/support-inbox";
import { mitVideo } from "@/lib/vertrieb/instantly-eigene-antwort";
import { NE_MAIL_AKTIVITAET, NE_WA_AKTIVITAET } from "@/lib/vertrieb/nicht-erreicht";
import { erkenneLage, type Lage, type LageFakten } from "@/lib/vertrieb/lage";

const ALLGEMEIN: Lage = { art: "allgemein", hinweis: "Kein besonderer Anlass, allgemeine Nachricht" };
const FENSTER_TAGE = 90;

/** Fakten für erkenneLage aus der Datenbank (letzte 90 Tage, Termine und Angebote unabhängig davon). */
export async function ladeLageFakten(contactId: string, now = new Date()): Promise<LageFakten | null> {
  const ab = new Date(now.getTime() - FENSTER_TAGE * 86_400_000);
  const c = await prisma.salesContact.findUnique({ where: { id: contactId }, select: { stage: true } });
  if (!c) return null;
  const [meetings, activities, tasks, offers, emails, wa, views, inbound] = await Promise.all([
    prisma.salesMeeting.findMany({
      where: { contactId, startAt: { gte: ab } },
      select: { startAt: true, status: true, createdAt: true, rescheduleUrl: true, manageToken: true, videoWatchedAt: true },
    }),
    prisma.salesActivity.findMany({ where: { contactId, occurredAt: { gte: ab } }, orderBy: { occurredAt: "desc" }, take: 200, select: { outcome: true, occurredAt: true } }),
    prisma.salesTask.findMany({ where: { contactId, doneAt: null }, select: { title: true } }),
    prisma.offer.findMany({
      where: { salesContactId: contactId, isTest: false },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { status: true, isTest: true, sentAt: true, viewedAt: true, acceptedAt: true, createdAt: true, token: true },
    }),
    prisma.salesEmail.findMany({
      where: { contactId, isAutoReply: false, sentAt: { gte: ab } },
      orderBy: { sentAt: "desc" },
      take: 30,
      select: { direction: true, sentiment: true, sentAt: true, subject: true, text: true },
    }),
    prisma.message.findMany({
      where: { direction: "inbound", createdAt: { gte: ab }, conversation: { customerId: SUPPORT_CUSTOMER_ID, salesContactId: contactId } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { createdAt: true },
    }),
    prisma.salesPresentationView.findMany({ where: { link: { contactId }, viewedAt: { gte: ab } }, orderBy: { viewedAt: "desc" }, take: 20, select: { viewedAt: true } }),
    prisma.salesInboundLead.findFirst({ where: { contactId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  const { getAppUrl } = await import("@/lib/email");
  const { manageLink } = await import("@/lib/vertrieb/buchung");
  let appUrl = "";
  try {
    appUrl = getAppUrl();
  } catch {
    appUrl = "";
  }
  return {
    stage: c.stage,
    meetings: meetings.map((m) => ({
      startAt: m.startAt,
      status: m.status,
      createdAt: m.createdAt,
      verschiebenUrl: m.manageToken ? manageLink(m.manageToken) : m.rescheduleUrl,
      videoWatchedAt: m.videoWatchedAt,
    })),
    activities,
    offeneAufgaben: tasks.map((t) => t.title),
    offers: offers.map((o) => ({ ...o, url: appUrl ? `${appUrl}/angebot/${o.token}` : null })),
    emails: emails.map((e) => ({ richtung: e.direction === "OUT" ? "OUT" : "IN", sentiment: e.sentiment, sentAt: e.sentAt, subject: e.subject, video: e.direction === "OUT" && mitVideo(`${e.subject ?? ""}\n${e.text ?? ""}`) })),
    waEingehend: wa.map((m) => m.createdAt),
    praesentationAufrufe: views.map((v) => v.viewedAt),
    anfrageAm: inbound?.createdAt ?? null,
    neNachrichten: activities.filter((x) => x.outcome === NE_MAIL_AKTIVITAET || x.outcome === NE_WA_AKTIVITAET).map((x) => x.occurredAt),
  };
}

/** Lage des Kontakts. Wirft nicht. */
export async function lageVon(contactId: string, now = new Date()): Promise<Lage> {
  try {
    const f = await ladeLageFakten(contactId, now);
    return f ? erkenneLage(f, now) : ALLGEMEIN;
  } catch (err) {
    reportError(err, "vertrieb-lage", { contact: contactId });
    return ALLGEMEIN;
  }
}
