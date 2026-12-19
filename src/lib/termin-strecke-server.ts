// Terminstrecke, Datenbank-Teil (Ole, 19.12.2026). Texte und Regeln: lib/termin-strecke-texte.ts.
//   - Anrufnummer des zuständigen Beraters (User.anrufnummer) für Telefontermine, Kontaktkarte im offenen Fenster
//   - „Nicht erreicht“ beim laufenden Telefontermin: WhatsApp „… hat Sie gerade angerufen“ (Vorlage termin_nicht_erreicht),
//     ohne WhatsApp per SMS (Ersatzkette, lib/termin-ersatz-server.ts), höchstens einmal je Termin
//   - Knöpfe darauf: [Jetzt zurückrufen] [In 15 Min.] (Wiedervorlage mit Push an den Berater) [Neuer Termin]
// Wirft nie nach außen (Aufrufer sind Aktionen der Oberfläche bzw. der Webhook).

import { prisma } from "@/lib/prisma";
import { a, anredeZeile, asAnsprache } from "@/lib/ansprache";
import { anrufnummerNorm, beraterKontaktkarte, nichtErreichtText, rueckrufAntwortText, telefonterminLaeuft, uhrText } from "@/lib/termin-strecke-texte";

/** Zuständiger Login eines Termins: Berater des Leads, sonst Kalender des Termins, sonst der Inhaber. */
export async function terminBerater(t: { customerId: string; leadId: string | null; calendarKey?: string | null }): Promise<{ id: string; anrufnummer: string | null; displayName: string | null } | null> {
  const lead = t.leadId ? await prisma.lead.findUnique({ where: { id: t.leadId }, select: { assignedUserId: true } }).catch(() => null) : null;
  const id = lead?.assignedUserId ?? (t.calendarKey?.startsWith("user:") ? t.calendarKey.slice(5) : null);
  const sel = { id: true, anrufnummer: true, displayName: true } as const;
  if (id) {
    const u = await prisma.user.findFirst({ where: { id, customerId: t.customerId, role: "BUYER" }, select: sel }).catch(() => null);
    if (u) return u;
  }
  return prisma.user.findFirst({ where: { customerId: t.customerId, role: "BUYER", teamRole: "owner" }, orderBy: { createdAt: "asc" }, select: sel }).catch(() => null);
}

/** Anrufnummer für einen Telefontermin (leer bzw. unbrauchbar: null, dann entfällt der Satz). */
export async function anrufnummerFuer(t: { customerId: string; leadId: string | null; calendarKey?: string | null; mode?: string }): Promise<string | null> {
  if (t.mode && t.mode !== "phone") return null;
  const u = await terminBerater(t);
  return anrufnummerNorm(u?.anrufnummer)?.anzeige ?? null;
}

/** Dauer des Termins in Minuten (Ende minus Beginn, sonst 30). */
export function terminDauerMin(t: { startsAt: Date; endsAt?: Date | null }): number {
  const m = t.endsAt ? Math.round((t.endsAt.getTime() - t.startsAt.getTime()) / 60_000) : 30;
  return m > 0 && m <= 240 ? m : 30;
}

/**
 * Kontaktkarte des Beraters senden (nur im offenen 24-h-Fenster, nur mit Anrufnummer). true = gesendet. Steht im Verlauf
 * als Nachricht „Kontaktkarte: …“.
 */
export async function kontaktkarteSenden(o: { customerId: string; to: string; leadId: string | null; calendarKey?: string | null; name: string; firma?: string | null }): Promise<boolean> {
  try {
    const conv = await prisma.conversation.findUnique({ where: { customerId_contactPhone: { customerId: o.customerId, contactPhone: o.to } }, select: { id: true, windowExpiresAt: true, optedOutAt: true } });
    if (!conv || conv.optedOutAt || !conv.windowExpiresAt || conv.windowExpiresAt.getTime() <= Date.now()) return false;
    const nummer = await anrufnummerFuer({ customerId: o.customerId, leadId: o.leadId, calendarKey: o.calendarKey });
    const karte = nummer ? beraterKontaktkarte({ name: o.name, firma: o.firma, nummer }) : null;
    if (!karte) return false;
    const account = await prisma.whatsAppAccount.findUnique({ where: { customerId: o.customerId }, select: { status: true, apiKeyEnc: true } });
    if (!account || account.status !== "connected" || !account.apiKeyEnc) return false;
    const { decryptSecret } = await import("@/lib/encryption");
    const { sendContact } = await import("@/lib/whatsapp/dialog360");
    const r = await sendContact(decryptSecret(account.apiKeyEnc), o.to, karte);
    await prisma.message.create({
      data: { conversationId: conv.id, direction: "outbound", kind: "contacts", body: `Kontaktkarte: ${karte.formatted}, ${karte.anzeige}`, waMessageId: r.messageId, status: "sent", sentBy: "system", purpose: "kontaktkarte" },
    });
    return true;
  } catch (err) {
    console.error("[kontaktkarte]", err instanceof Error ? err.message.slice(0, 160) : err);
    return false;
  }
}

/**
 * „Nicht erreicht“ getippt (Anrufergebnis im Kontakt bzw. auf Heute): Läuft gerade ein Telefontermin dieses Leads, geht
 * sofort „… hat Sie gerade angerufen. Passt es gerade nicht?“ raus (einmal je Termin), ohne WhatsApp per SMS.
 */
export async function nichtErreichtImTermin(leadId: string, now = new Date()): Promise<"gesendet" | "ersatz" | "kein_termin" | "schon" | "fehler"> {
  try {
    const termine = await prisma.appointment.findMany({
      where: { leadId, status: "booked", mode: "phone", startsAt: { gte: new Date(now.getTime() - 6 * 3600_000), lte: new Date(now.getTime() + 15 * 60_000) } },
      orderBy: { startsAt: "desc" },
      select: { id: true, customerId: true, leadId: true, conversationId: true, calendarKey: true, mode: true, status: true, startsAt: true, endsAt: true, nichtErreichtAt: true },
    });
    const t = termine.find((x) => telefonterminLaeuft(x, now));
    if (!t) return "kein_termin";
    if (t.nichtErreichtAt) return "schon";
    const claimed = await prisma.appointment.updateMany({ where: { id: t.id, nichtErreichtAt: null }, data: { nichtErreichtAt: now } });
    if (!claimed.count) return "schon";
    const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { name: true, phone: true } });
    const conv = t.conversationId ? await prisma.conversation.findUnique({ where: { id: t.conversationId }, select: { contactPhone: true, contactName: true } }) : null;
    const to = conv?.contactPhone ?? lead?.phone ?? null;
    const { ansprechpartner } = await import("@/lib/lead-anrede");
    const { vermittlerName } = await import("@/lib/vermittler-nennung");
    const customer = await prisma.customer.findUnique({ where: { id: t.customerId }, select: { leadAddress: true } });
    const an = asAnsprache(customer?.leadAddress);
    const who = await ansprechpartner({ customerId: t.customerId, leadId, phone: to, name: lead?.name ?? conv?.contactName ?? null });
    const person = vermittlerName(an, { name: who.vermittler.name, anrede: who.vermittler.anrede, fallback: who.advisor || who.firm });
    const { logLeadHistory } = await import("@/lib/lead-history");
    try {
      if (!to) throw new Error("Kein verbundenes WhatsApp-Konto für diesen Kunden.");
      const { sendWhatsAppNotice, RUECKRUF_PAYLOADS, firstNameOf } = await import("@/lib/whatsapp/templates");
      await sendWhatsAppNotice({
        customerId: t.customerId,
        to,
        purpose: "termin_nicht_erreicht",
        params: [firstNameOf(lead?.name ?? conv?.contactName)],
        text: `${anredeZeile(an, who.kontakt)} ${nichtErreichtText(an, person.nom)}`,
        berater: who,
        leadId,
        contactName: lead?.name ?? conv?.contactName ?? null,
        anrede: who.kontakt,
        buttonPayloads: [...RUECKRUF_PAYLOADS],
      });
      await logLeadHistory(leadId, "status", "Telefontermin nicht erreicht: WhatsApp „gerade angerufen“ gesendet", { customerId: t.customerId, userId: null }).catch(() => null);
      return "gesendet";
    } catch (err) {
      const { terminNachrichtErsatz } = await import("@/lib/whatsapp/reminders");
      const e = await terminNachrichtErsatz({ appointmentId: t.id, customerId: t.customerId, leadId, to, startsAt: t.startsAt }, "nicht_erreicht", err, now).catch(() => null);
      return e?.status === "erledigt" ? "ersatz" : "fehler";
    }
  } catch (err) {
    console.error("[nicht erreicht im termin]", err instanceof Error ? err.message.slice(0, 160) : err);
    return "fehler";
  }
}

/**
 * Knopf unter „… hat Sie gerade angerufen“: jetzt (Lead ruft zurück bzw. der Berater gleich), 15 (Wiedervorlage in 15 Min.
 * mit Push an den Berater), neu (der Assistent bietet neue Zeiten an: Rückgabe false, Hinweis kommt aus knopf.ts).
 */
export async function rueckrufKnopf(conversationId: string, art: "jetzt" | "15", now = new Date()): Promise<boolean> {
  const conv = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { customerId: true, contactPhone: true, contactName: true, leadId: true } });
  if (!conv) return false;
  const t = await prisma.appointment.findFirst({
    where: { status: "booked", mode: "phone", nichtErreichtAt: { not: null }, OR: [{ conversationId }, ...(conv.leadId ? [{ leadId: conv.leadId }] : [])] },
    orderBy: { nichtErreichtAt: "desc" },
    select: { id: true, customerId: true, leadId: true, calendarKey: true },
  });
  const customer = await prisma.customer.findUnique({ where: { id: conv.customerId }, select: { leadAddress: true } });
  const an = asAnsprache(customer?.leadAddress);
  const { ansprechpartner } = await import("@/lib/lead-anrede");
  const { vermittlerName } = await import("@/lib/vermittler-nennung");
  const who = await ansprechpartner({ customerId: conv.customerId, leadId: conv.leadId, phone: conv.contactPhone, name: conv.contactName });
  const person = vermittlerName(an, { name: who.vermittler.name, anrede: who.vermittler.anrede, fallback: who.advisor || who.firm });
  const berater = await terminBerater({ customerId: conv.customerId, leadId: conv.leadId, calendarKey: t?.calendarKey ?? null });
  const nummer = anrufnummerNorm(berater?.anrufnummer)?.anzeige ?? null;
  const um = new Date(now.getTime() + 15 * 60_000);
  const { sendWhatsAppMessage } = await import("@/lib/whatsapp/gateway");
  await sendWhatsAppMessage({ customerId: conv.customerId, to: conv.contactPhone, body: rueckrufAntwortText(an, { art, beraterNom: person.nom, nummer, um }), sentBy: "system" }).catch((e) =>
    console.error("[rueckruf antwort]", e instanceof Error ? e.message.slice(0, 120) : e),
  );
  const wer = conv.contactName?.trim() || "Ihr Kontakt";
  if (conv.leadId && art === "15") {
    // Aufgabe: Wiedervorlage in 15 Minuten (erscheint auf „Heute“), dazu sofort der Push mit der Uhrzeit
    await prisma.lead.update({ where: { id: conv.leadId }, data: { followUpAt: um, followUpNote: `Rückruf um ${uhrText(um)} (Telefontermin, per WhatsApp gewünscht)`, callbackSnoozedUntil: null } }).catch(() => null);
  }
  const { logLeadHistory } = await import("@/lib/lead-history");
  if (conv.leadId) await logLeadHistory(conv.leadId, "notiz", art === "15" ? `Rückruf um ${uhrText(um)} gewünscht (per WhatsApp-Knopf)` : "Möchte jetzt zurückrufen bzw. angerufen werden (per WhatsApp-Knopf)", { customerId: conv.customerId, userId: null }).catch(() => null);
  const push = {
    title: art === "15" ? `${wer}: Rückruf um ${uhrText(um)}` : `${wer} ist jetzt erreichbar`,
    body: art === "15" ? "Per WhatsApp gewünscht. Die Wiedervorlage steht auf Heute." : nummer ? "Ruft Sie gleich zurück. Sonst bitte jetzt anrufen." : "Bitte jetzt anrufen.",
    url: conv.leadId ? `/buyer/leads/${conv.leadId}` : "/buyer",
    tag: `rueckruf:${conv.leadId ?? conversationId}`,
  };
  const p = await import("@/lib/push");
  await (berater ? p.sendToUser(berater.id, push) : p.sendToBuyersOfCustomer(conv.customerId, push)).catch(() => null);
  return true;
}

/** Text für die Ansprache (für Tests und die Vorschau). */
export const NICHT_ERREICHT_BEISPIEL = (an: "sie" | "du") => a(an, "Hallo Anna, Ole hat dich gerade angerufen. Passt es gerade nicht?", "Guten Tag Frau Becker, Herr Schmidt hat Sie gerade angerufen. Passt es gerade nicht?");
