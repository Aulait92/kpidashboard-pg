// Lead-Verlauf im Kundenbereich (Ole, 13.11.2026): Notizen werden gepostet und stehen mit
// Anrufen, Statuswechseln, Wiedervorlagen, Abschluss und Police in einer Zeitleiste.
// Protokollieren darf nie die eigentliche Aktion scheitern lassen.

import { prisma } from "@/lib/prisma";
import { getBuyerContext } from "@/lib/buyer-context";
import { mailsById, type KontaktMailEintrag } from "@/lib/mail/kontakt-mail";

export type LeadHistoryKind = "notiz" | "anruf" | "status" | "wiedervorlage" | "abschluss" | "police" | "dokument" | "email" | "stammdaten" | "zuteilung";
export { POLICY_TODO } from "@/lib/lead-followup";

export async function logLeadHistory(leadId: string, kind: LeadHistoryKind, text: string, opts: { customerId?: string; userId?: string | null } = {}): Promise<void> {
  try {
    const customerId = opts.customerId ?? (await prisma.lead.findUnique({ where: { id: leadId }, select: { customerId: true } }))?.customerId;
    if (!customerId) return;
    const userId = opts.userId !== undefined ? opts.userId : ((await getBuyerContext().catch(() => null))?.userId ?? null);
    await prisma.leadHistory.create({ data: { leadId, customerId, kind, text: text.trim().slice(0, 4000), userId } });
    // Abschluss eingetragen: Admin liest mit (erste Kunden, lib/admin-mitlesen.ts), Text ohne Namen („Abschluss · Katze · Beitrag …“)
    // Nur neue Abschlüsse, nicht Änderungen, Kündigungen oder nachgetragene Beiträge
    if (kind === "abschluss" && /^(Weiterer\s+)?Abschluss\b/.test(text.trim())) await (await import("@/lib/admin-mitlesen")).adminMitlesen({ leadId, ereignis: "abschluss", detail: text.trim().slice(0, 140) });
  } catch (err) {
    console.error("[lead-history]", err);
  }
}

export type LeadHistoryEntry = {
  id: string;
  kind: LeadHistoryKind;
  text: string;
  author: string | null;
  mine: boolean;
  at: string;
  /** E-Mail-Eintrag: Art, Empfänger, Betreff, Text und Zustellstatus (lib/mail/kontakt-mail.ts) */
  mail?: KontaktMailEintrag | null;
};

/** Verlauf eines Leads, neueste zuerst; Autor als Vorname bzw. E-Mail-Name. */
export async function loadLeadHistory(leadId: string, viewerUserId: string | null): Promise<LeadHistoryEntry[]> {
  const rows = await prisma.leadHistory.findMany({ where: { leadId }, orderBy: { createdAt: "desc" }, take: 200 });
  const userIds = [...new Set(rows.map((r) => r.userId).filter((x): x is string => !!x))];
  const users = userIds.length ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true, email: true } }) : [];
  const nameOf = new Map(users.map((u) => [u.id, (u.displayName?.trim().split(/\s+/)[0] || u.email.split("@")[0]) ?? null]));
  const mails = await mailsById(rows.map((r) => r.mailId).filter((x): x is string => !!x));
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind as LeadHistoryKind,
    text: r.text,
    author: r.userId ? (nameOf.get(r.userId) ?? null) : null,
    mine: !!viewerUserId && r.userId === viewerUserId,
    at: r.createdAt.toISOString(),
    mail: r.mailId ? (mails.get(r.mailId) ?? null) : null,
  }));
}

export const fmtDayShort = (d: Date) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit" }).format(d);

/**
 * „Abschluss · Beitrag 350 € · Provision ≈ 193 €“ mit den Provisionssätzen des Kunden. Mit leadId und
 * gespeichertem ersten Vertrag: mit Sparte („Abschluss · Katze · Beitrag 350 € · …“).
 */
export async function abschlussText(customerId: string, source: string | null, closeValue: number | null, leadId?: string): Promise<string> {
  const [{ loadCustomerProvision }, { closeValueLabel }] = await Promise.all([import("@/lib/provision-server"), import("@/lib/provision")]);
  const rates = (await loadCustomerProvision(customerId)).rates;
  const primary = leadId ? await prisma.leadContract.findUnique({ where: { primaryLeadId: leadId }, select: { sparte: true, premium: true, premiumSource: true, provisionValue: true, provisionManuell: true, bestandManuell: true, productName: true } }).catch(() => null) : null;
  if (primary) {
    const { contractSummary } = await import("@/lib/vertraege");
    return `Abschluss · ${contractSummary(primary, rates)}`;
  }
  const label = closeValueLabel(source, closeValue, rates);
  return `Abschluss${label ? ` · ${label}` : ""}`;
}

