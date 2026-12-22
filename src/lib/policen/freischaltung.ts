// Freischaltung Kranken/BU/Leben je Vermittler (Rechtsprüfung A5, Vorgabe Ole 18.11.2026): Karte „Policen aus Kranken,
// BU und Leben freischalten“ mit der AVV-Ergänzung (b). Zustimmung nur durch den Inhaber; gespeichert am Kunden
// (schnelle Prüfung) und als Nachweis in PolicenNachweis (nur anhängen: Kunde, Login, Zeitpunkt, Textversion).
// Die Datenschutzhinweise für seine Kunden sind die Seite /datenschutz/policen?k=<Token> mit seinen Anbieterangaben;
// ihre Adresse wird beim Zustimmen hinterlegt (policenDatenschutzUrl), sofern keine eigene eingetragen ist.
// Just in time (Ole, 22.12.2026, kein Einrichtungsschritt mehr): Die Karte „Policen mit Gesundheitsangaben annehmen?“
// erscheint erst, wenn ein Lead die erste Kranken-, BU- oder Lebens-Police geschickt hat (merkeWartendePolice): im Chat
// und Kontakt dieses Leads, auf Heute und in der Terminvorbereitung, dazu ein Push. „Nicht jetzt“ blendet sie bis zur
// nächsten solchen Police aus. Unter Einstellungen jederzeit einschaltbar.
// Zustimmen geht ohne Zwei-Faktor-Login (Ole, 19.12.2026): AVV-Ergänzung § 5 verlangt ihn für den ZUGRIFF auf die
// Unterlagen, und den sperrt lib/policen/server.ts (listUnterlagen, ladeUnterlage), beide Routen und die Chat-Dateien
// mit Gesundheitsbezug (lib/chat-dateien-vermittler.ts). Ohne Zwei-Faktor-Login ist also nichts sichtbar.

import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { firmDisplayName } from "@/lib/advisor-name";
import { AVV_POLICEN_VERSION, gesundheitFreigegeben, gesundheitNotAus, GESUNDHEIT_FREIGABE_SELECT } from "@/lib/policen/regeln";
import { avvPolicenAbsaetze, speicherAngabe } from "@/lib/policen/avv-text";
import { decktGesundheit } from "@/lib/policen/bitte";

export type Freischaltung = {
  /** Karte zeigen (Heute, Terminvorbereitung, Chat, Kontakt): nur, solange eine Police darauf wartet */
  karte: boolean;
  /** Lead, dessen Police mit Gesundheitsbezug ohne Freigabe kam (nicht gespeichert) */
  wartet: { leadId: string; leadName: string; conversationId: string | null; erneutSchicken: boolean } | null;
  einstellungen: boolean;
  freigeschaltet: boolean;
  intern: boolean;
  zugestimmtAt: string | null;
  datenschutzUrl: string | null;
  avv: { titel: string; text: string }[];
};

type Ctx = { customerId: string; userId: string | null; preview: boolean; teamRole?: string | null; demo?: boolean };
const inhaber = (ctx: Ctx) => !!ctx.userId && !ctx.preview && !ctx.demo && ctx.teamRole !== "advisor";

async function wartenderLead(customerId: string, leadId: string) {
  const l = await prisma.lead.findFirst({
    where: { id: leadId, customerId, erasedAt: null },
    select: { id: true, name: true, conversations: { select: { id: true, contactPhone: true }, orderBy: { updatedAt: "desc" }, take: 1 } },
  });
  if (!l) return null;
  const k = l.conversations[0];
  // Hat der Lead schon in der Sach-Fassung eingewilligt, deckt das keine Gesundheitsangaben (bitte.ts decktGesundheit):
  // dann bringt erneutes Schicken nichts, die Police schaut der Vermittler im Termin an
  const { aktiveEinwilligung } = await import("@/lib/policen/server");
  const e = k ? await aktiveEinwilligung(customerId, k.contactPhone).catch(() => null) : null;
  return { leadId: l.id, leadName: l.name?.trim() || "Ihr Lead", conversationId: k?.id ?? null, erneutSchicken: !e || decktGesundheit(e.textVersion) };
}

async function avvFuer(customerId: string, name: string) {
  const erst = await prisma.erstinformation.findUnique({ where: { customerId }, select: { firma: true, name: true } }).catch(() => null);
  const vermittler = [erst?.name, erst?.firma || firmDisplayName(name)].filter(Boolean).join(", ") || name;
  return avvPolicenAbsaetze({ vermittler, speicher: speicherAngabe(process.env.POLICEN_S3_ENDPOINT) });
}

/** Was die Karte zeigt; null = gar nicht (kein Inhaber, Funktion aus, Notschalter). */
export async function ladeFreischaltung(ctx: Ctx): Promise<Freischaltung | null> {
  if (!inhaber(ctx) || gesundheitNotAus()) return null;
  const { policenAn } = await import("@/lib/policen/server");
  if (!policenAn()) return null;
  const c = await prisma.customer.findUnique({ where: { id: ctx.customerId }, select: { name: true, policenGesundheitWartetAt: true, policenGesundheitWartetLeadId: true, ...GESUNDHEIT_FREIGABE_SELECT } });
  if (!c) return null;
  const intern = !!(c.policenIntern || c.isTest);
  const freigeschaltet = gesundheitFreigegeben(c);
  const zugestimmt = !!c.policenAvvZugestimmtAt && c.policenAvvVersion === AVV_POLICEN_VERSION;
  const datenschutzUrl =
    c.policenDatenschutzUrl ?? (await import("@/lib/policen/verantwortlicher").then((m) => m.policenDatenschutzUrl(ctx.customerId)).catch(() => null));
  const wartet = !freigeschaltet && c.policenGesundheitWartetAt && c.policenGesundheitWartetLeadId ? await wartenderLead(ctx.customerId, c.policenGesundheitWartetLeadId) : null;
  return {
    karte: !intern && !zugestimmt && !!wartet,
    wartet,
    einstellungen: true,
    freigeschaltet,
    intern,
    zugestimmtAt: zugestimmt ? c.policenAvvZugestimmtAt!.toISOString() : null,
    datenschutzUrl,
    avv: await avvFuer(ctx.customerId, c.name),
  };
}

/**
 * „Zustimmen und einschalten“: Nachweis anhängen, Kunde freischalten, Datenschutzhinweis hinterlegen. Nur der Inhaber;
 * Zwei-Faktor-Login erst beim Öffnen der Unterlagen (AVV § 5, Ole 19.12.2026).
 */
export async function stimmeAvvZu(ctx: Ctx, now = new Date()): Promise<boolean> {
  if (!inhaber(ctx)) return false;
  const c = await prisma.customer.findUnique({ where: { id: ctx.customerId }, select: { name: true, policenDatenschutzUrl: true } });
  if (!c) return false;
  const url = c.policenDatenschutzUrl ?? (await import("@/lib/policen/verantwortlicher").then((m) => m.policenDatenschutzUrl(ctx.customerId)));
  const avv = await avvFuer(ctx.customerId, c.name);
  await prisma.policenNachweis.create({
    data: {
      customerId: ctx.customerId,
      phone: "",
      art: "avv_zustimmung",
      quelle: "vermittler",
      textVersion: AVV_POLICEN_VERSION,
      wortlaut: avv.map((x) => `${x.titel} ${x.text}`.trim()).join("\n\n"),
      datenschutzUrl: url,
      vermittlerUserId: ctx.userId,
      createdAt: now,
    },
  });
  await prisma.customer.update({
    where: { id: ctx.customerId },
    data: { policenAvvZugestimmtAt: now, policenAvvVersion: AVV_POLICEN_VERSION, policenAvvUserId: ctx.userId, policenDatenschutzUrl: url, policenGesundheitWartetAt: null, policenGesundheitWartetLeadId: null },
  });
  await audit("policen.avv_zustimmung", { entity: "Customer", entityId: ctx.customerId, customerId: ctx.customerId, details: { version: AVV_POLICEN_VERSION }, actor: { id: ctx.userId, role: "BUYER" } });
  return true;
}

/** „Nicht jetzt“: Karte bis zur nächsten Police mit Gesundheitsbezug ausblenden (Zähler bleibt für die Auswertung). */
export async function spaeterAvv(ctx: Ctx): Promise<boolean> {
  if (!inhaber(ctx)) return false;
  await prisma.customer.update({ where: { id: ctx.customerId }, data: { policenAvvSpaeter: { increment: 1 }, policenGesundheitWartetAt: null, policenGesundheitWartetLeadId: null } });
  return true;
}

/**
 * Erste Police mit Gesundheitsbezug ohne Freigabe (Ole, 22.12.2026: „auf den Moment der ersten Police legen“). Die Police
 * ist schon verworfen (nicht abgerufen, bei Meta gelöscht, Lead hat die bisherige Antwort); hier nur der Merker am Kunden
 * und ein neutraler Push an den Inhaber (A7: kein Dateiname, keine Sparte), höchstens einmal bis Zustimmung oder
 * „Nicht jetzt“. Notschalter POLICEN_GESUNDHEIT_AUS: keine Frage (Zustimmen würde nichts ändern).
 */
export async function merkeWartendePolice(o: { customerId: string; leadId: string; conversationId: string | null }, now = new Date()): Promise<boolean> {
  if (gesundheitNotAus()) return false;
  const c = await prisma.customer.findUnique({ where: { id: o.customerId }, select: GESUNDHEIT_FREIGABE_SELECT });
  if (!c || gesundheitFreigegeben(c)) return false;
  const erst = await prisma.customer.updateMany({
    where: { id: o.customerId, policenGesundheitWartetAt: null },
    data: { policenGesundheitWartetAt: now, policenGesundheitWartetLeadId: o.leadId },
  });
  if (!erst.count) {
    // Frage steht schon: auf den neuesten Lead zeigen, kein zweiter Push
    await prisma.customer.update({ where: { id: o.customerId }, data: { policenGesundheitWartetLeadId: o.leadId } });
    return false;
  }
  const lead = await prisma.lead.findUnique({ where: { id: o.leadId }, select: { name: true } });
  const inhaber = await prisma.user.findMany({ where: { customerId: o.customerId, role: "BUYER", NOT: { teamRole: "advisor" } }, select: { id: true } });
  const { sendToUser } = await import("@/lib/push");
  const payload = {
    title: `${lead?.name?.trim() || "Ihr Lead"} möchte Ihnen eine Police schicken`,
    body: "Einmal zustimmen, dann nimmt Ihr Assistent sie an.",
    tag: `policen-freigabe:${o.customerId}`,
    url: o.conversationId ? `/buyer/chats?c=${o.conversationId}` : `/buyer/leads/${o.leadId}`,
  };
  for (const u of inhaber) await sendToUser(u.id, payload).catch(() => null);
  await audit("policen.freigabe_gefragt", { entity: "Lead", entityId: o.leadId, customerId: o.customerId, actor: { role: "system" } });
  return true;
}
