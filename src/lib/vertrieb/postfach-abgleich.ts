// Gesendete Mails aus dem verbundenen Postfach der Admins in den Verlauf der Vertriebskontakte (Ole, 16.12.2026: „die
// app muss auch die mails in den verlauf laden, die über die performancegrowth postfächer gesendet wurden“).
//
// Ablauf (Cron, lib/vertrieb/crm-postfach.ts für Tokens): je CRM-Postfach (AdminMailbox „crm:<userId>“, Microsoft mit
// Mail.Read) den Gesendet-Ordner seit dem letzten Abgleich lesen (erster Lauf: 90 Tage). Jede Mail an einen bekannten
// Vertriebskontakt (E-Mail oder weitere Adresse, nie gelöschte Hüllen) kommt einmal in den Verlauf: SalesEmail
// (Richtung OUT, Kennung postfachId) und ein Verlaufseintrag „E-Mail gesendet (Postfach)“ mit Betreff und eigenem Text
// (ohne zitierten Verlauf). Aus der App gesendete Mails stehen schon im Verlauf: dann nur die Kennung, kein zweiter Eintrag.
// Mails an andere Empfänger werden nicht gespeichert.

import { prisma } from "@/lib/prisma";
import { reportError } from "@/lib/monitoring";

const GRAPH = "https://graph.microsoft.com/v1.0";
export const ABGLEICH_ERSTER_LAUF_TAGE = 90;
const MAX_SEITEN = 10;
export const POSTFACH_OUTCOME = "E-Mail gesendet (Postfach)";

export type GraphMail = {
  id: string;
  subject?: string | null;
  sentDateTime?: string | null;
  conversationId?: string | null;
  body?: { contentType?: string; content?: string | null } | null;
  toRecipients?: { emailAddress?: { address?: string | null } }[];
  ccRecipients?: { emailAddress?: { address?: string | null } }[];
  bccRecipients?: { emailAddress?: { address?: string | null } }[];
};

/** Empfänger-Adressen (klein, ohne Dubletten). */
export function empfaengerVon(m: GraphMail): string[] {
  const alle = [...(m.toRecipients ?? []), ...(m.ccRecipients ?? []), ...(m.bccRecipients ?? [])].map((r) => (r.emailAddress?.address ?? "").trim().toLowerCase());
  return [...new Set(alle.filter((a) => a.includes("@")))];
}

/** Nur der eigene Text: ohne zitierte frühere Mails (Outlook „Von:“/„From:“, „-----Original“, „Am … schrieb“). */
export function eigenerMailText(text: string | null | undefined, max = 4000): string {
  let t = (text ?? "").replace(/\r/g, "").trim();
  const marken = [/^\s*-{2,}\s*(Original|Ursprüngliche)/im, /^\s*_{5,}\s*$/m, /^\s*(Von|From):\s.+$/m, /^\s*Am .{4,80}schrieb.{0,80}:\s*$/m, /^\s*On .{4,80}wrote:\s*$/m];
  for (const r of marken) {
    const i = t.search(r);
    if (i > 0) t = t.slice(0, i);
  }
  t = t.replace(/\n{3,}/g, "\n\n").trim();
  return t.length > max ? `${t.slice(0, max)} …` : t;
}

/** Verlaufseintrag schon da (aus der App gesendet)? Gleicher Kontakt, E-Mail, ±10 Minuten, Betreff im Text. */
export function schonImVerlauf(a: { occurredAt: Date; note: string | null; type: string }[], sentAt: Date, betreff: string): boolean {
  const b = betreff.trim().toLowerCase();
  return a.some((x) => x.type === "EMAIL" && Math.abs(x.occurredAt.getTime() - sentAt.getTime()) <= 10 * 60_000 && (!b || (x.note ?? "").toLowerCase().includes(b)));
}

type Box = NonNullable<Awaited<ReturnType<typeof prisma.adminMailbox.findUnique>>>;

async function seiteLesen(token: string, url: string): Promise<{ mails: GraphMail[]; next: string | null }> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Prefer: 'outlook.body-content-type="text"' }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Outlook ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
  const j = (await res.json()) as { value?: GraphMail[]; "@odata.nextLink"?: string };
  return { mails: j.value ?? [], next: j["@odata.nextLink"] ?? null };
}

/** Ein Postfach abgleichen. Liefert die Zahl neuer Verlaufseinträge. */
export async function postfachAbgleichen(box: Box, now = new Date()): Promise<{ neu: number; gelesen: number }> {
  const { crmAccessToken } = await import("@/lib/vertrieb/crm-postfach");
  const letzte = await prisma.salesEmail.findFirst({ where: { eaccount: box.email, postfachId: { not: null } }, orderBy: { sentAt: "desc" }, select: { sentAt: true } });
  // Eine Stunde Überlappung, doppelte fängt die Kennung ab
  const seit = letzte ? new Date(letzte.sentAt.getTime() - 3_600_000) : new Date(now.getTime() - ABGLEICH_ERSTER_LAUF_TAGE * 86_400_000);
  const select = "id,subject,sentDateTime,conversationId,body,toRecipients,ccRecipients,bccRecipients";
  let url: string | null =
    `${GRAPH}/me/mailFolders/sentitems/messages?$select=${select}&$top=50&$orderby=sentDateTime desc&$filter=sentDateTime ge ${seit.toISOString()}`;
  let token = await crmAccessToken(box);
  let neu = 0;
  let gelesen = 0;
  for (let seite = 0; url && seite < MAX_SEITEN; seite++) {
    let r: { mails: GraphMail[]; next: string | null };
    try {
      r = await seiteLesen(token, url);
    } catch (e) {
      if (!/Outlook 401/.test(String(e))) throw e;
      token = await crmAccessToken(box, true);
      r = await seiteLesen(token, url);
    }
    url = r.next;
    gelesen += r.mails.length;
    for (const m of r.mails) neu += await mailUebernehmen(box.email, m);
  }
  return { neu, gelesen };
}

/** Eine gesendete Mail den Kontakten zuordnen (0 = nichts Neues). */
async function mailUebernehmen(postfach: string, m: GraphMail): Promise<number> {
  const empfaenger = empfaengerVon(m);
  if (!m.id || !empfaenger.length || !m.sentDateTime) return 0;
  const kontakte = await prisma.salesContact.findMany({
    where: { art17GeloeschtAt: null, OR: [{ email: { in: empfaenger, mode: "insensitive" } }, { altEmails: { hasSome: empfaenger } }] },
    select: { id: true, lastContactAt: true },
    take: 5,
  });
  if (!kontakte.length) return 0;
  const sentAt = new Date(m.sentDateTime);
  const betreff = (m.subject ?? "").trim();
  const text = eigenerMailText(m.body?.content);
  let neu = 0;
  for (const [i, k] of kontakte.entries()) {
    // Kennung je Kontakt eindeutig (eine Mail an zwei Kontakte)
    const postfachId = i === 0 ? m.id : `${m.id}#${k.id}`;
    if (await prisma.salesEmail.findUnique({ where: { postfachId }, select: { id: true } })) continue;
    const aktivitaeten = await prisma.salesActivity.findMany({
      where: { contactId: k.id, type: "EMAIL", occurredAt: { gte: new Date(sentAt.getTime() - 10 * 60_000), lte: new Date(sentAt.getTime() + 10 * 60_000) } },
      select: { occurredAt: true, note: true, type: true },
    });
    const doppelt = schonImVerlauf(aktivitaeten, sentAt, betreff);
    try {
      await prisma.$transaction([
        prisma.salesEmail.create({ data: { postfachId, contactId: k.id, campaign: "Postfach", direction: "OUT", subject: betreff || null, text, fromEmail: postfach, eaccount: postfach, threadId: m.conversationId ?? null, sentAt } }),
        ...(doppelt
          ? []
          : [
              prisma.salesActivity.create({ data: { contactId: k.id, type: "EMAIL", outcome: POSTFACH_OUTCOME, note: [betreff, text].filter(Boolean).join("\n\n") || null, occurredAt: sentAt } }),
              ...(!k.lastContactAt || k.lastContactAt < sentAt ? [prisma.salesContact.update({ where: { id: k.id }, data: { lastContactAt: sentAt } })] : []),
            ]),
      ]);
      if (!doppelt) neu++;
    } catch (e) {
      // Gleichzeitiger Lauf: Kennung schon vergeben
      if (!/Unique constraint|P2002/.test(String(e))) throw e;
    }
  }
  return neu;
}

/** Alle CRM-Postfächer mit Leserecht abgleichen (Cron). Fehler je Postfach am Postfach vermerken, nie werfen. */
export async function postfaecherAbgleichen(now = new Date()): Promise<{ postfaecher: number; neu: number }> {
  const { lesenErlaubt } = await import("@/lib/vertrieb/crm-postfach");
  const boxen = await prisma.adminMailbox.findMany({ where: { purpose: { startsWith: "crm:" }, provider: "microsoft" } });
  let neu = 0;
  let n = 0;
  for (const box of boxen) {
    if (!lesenErlaubt(box.scope) || !(box.refreshTokenEnc || box.accessTokenEnc)) continue;
    n++;
    try {
      neu += (await postfachAbgleichen(box, now)).neu;
    } catch (e) {
      reportError(e, "postfach-abgleich");
      await prisma.adminMailbox.update({ where: { id: box.id }, data: { lastError: `Abgleich: ${String(e).slice(0, 300)}` } }).catch(() => {});
    }
  }
  return { postfaecher: n, neu };
}
