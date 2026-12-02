// Leads selbst übernehmen (Ole, 01.12.2026): Datenbank-Teil zu lib/lead-ziehen.ts.
// - nachZuteilung(): gemeinsame Folgen jeder Zuteilung (Inhaber teilt zu, Berater zieht selbst):
//   aktiver Verkäufer heute (lib/seats.ts), Platz-Abrechnung, Push an den neuen Zuständigen.
// - leadZiehen(): Berater teilt sich einen Lead selbst zu, mit Verlauf und Push an den bisherigen Besitzer.

import { prisma } from "@/lib/prisma";
import { reportError } from "@/lib/monitoring";
import { audit } from "@/lib/audit";
import { logLeadHistory } from "@/lib/lead-history";
import { markLeadReceived, zuteilKostenHinweise } from "@/lib/seats-server";
import { memberName } from "@/lib/team";
import {
  AUS_FEHLER,
  fremdModus,
  GESPERRT_FEHLER,
  gehoertText,
  kostenHinweisSelbst,
  pushAnVorherigen,
  verlaufText,
  WEG_FEHLER,
  ziehLage,
  type ZiehEinstellung,
} from "@/lib/lead-ziehen";

export async function ladeZiehEinstellung(customerId: string): Promise<ZiehEinstellung> {
  const c = await prisma.customer.findUnique({ where: { id: customerId }, select: { leadsSelbstZiehen: true, leadsFremdUebernahme: true } });
  return { an: c?.leadsSelbstZiehen ?? true, fremd: fremdModus(c?.leadsFremdUebernahme) };
}

/**
 * Folgen einer Zuteilung an `ziel` (gemeinsam für Zuteilen durch den Inhaber und Selbst-Zuteilen):
 * zählt heute als aktiver Verkäufer, auch mit „bekommt Leads“ aus (dann Platz-Menge sofort abgleichen),
 * und Push an den neuen Zuständigen, wenn nicht er selbst gehandelt hat.
 */
export async function nachZuteilung(o: {
  customerId: string;
  lead: { id: string; name: string | null };
  ziel: { id: string; receivesLeads: boolean };
  handelnderId: string | null;
  push?: { title: string; body: string } | null;
}): Promise<void> {
  await markLeadReceived(o.ziel.id);
  if (!o.ziel.receivesLeads) {
    const { syncSeatBilling } = await import("@/lib/billing");
    await syncSeatBilling(o.customerId).catch((err) => reportError(err, "team-seats"));
  }
  if (o.push && o.ziel.id !== o.handelnderId) {
    const { sendToUser } = await import("@/lib/push");
    await sendToUser(o.ziel.id, { ...o.push, tag: `lead-assign:${o.lead.id}`, url: `/buyer/leads/${o.lead.id}` }).catch(() => {});
  }
}

type Mitglied = { id: string; email: string; displayName: string | null; teamRole: string; receivesLeads: boolean; leadReceivedAt: Date | null };

async function mitglieder(customerId: string): Promise<Mitglied[]> {
  return prisma.user.findMany({
    where: { customerId, role: "BUYER" },
    select: { id: true, email: true, displayName: true, teamRole: true, receivesLeads: true, leadReceivedAt: true },
  });
}

const inhaberIds = (ms: Mitglied[]) => new Set(ms.filter((m) => m.teamRole !== "advisor").map((m) => m.id));

/** Selbst-Zuteilen ist nur für Berater mit eigenem Login im Team sichtbar (nicht Inhaber, nicht Vorschau). */
export type ZiehCtx = { customerId: string; userId: string | null; teamRole: "owner" | "advisor"; preview?: boolean };
const darfZiehen = (ctx: ZiehCtx): ctx is ZiehCtx & { userId: string } => !ctx.preview && !!ctx.userId && ctx.teamRole === "advisor";

export type ZiehbarerLead = { id: string; name: string | null; source: string | null; createdAt: Date; lage: "frei" | "fremd"; gehoert: string | null };

/**
 * Leads, die ein Berater übernehmen kann (Ansicht „Team-Leads“): offene Leads des Kunden, die nicht ihm gehören,
 * freie und Inhaber-Leads zuerst; fremde nur, wenn die Übernahme erlaubt ist (nach Rückfrage).
 */
export async function ziehbareLeads(ctx: ZiehCtx, limit = 100, zeitraum: { createdAt?: { gte: Date; lte: Date } } = {}): Promise<{ leads: ZiehbarerLead[]; kostenHinweis: string | null } | null> {
  if (!darfZiehen(ctx)) return null;
  const einstellung = await ladeZiehEinstellung(ctx.customerId);
  if (!einstellung.an) return null;
  const ms = await mitglieder(ctx.customerId);
  const inhaber = inhaberIds(ms);
  const fremdeErlaubt = einstellung.fremd !== "aus";
  const rows = await prisma.lead.findMany({
    where: {
      customerId: ctx.customerId,
      closedAt: null,
      erasedAt: null,
      stornoState: null,
      lostReason: null,
      disqualifyReason: null,
      isTest: false,
      // Zeitraum der Kontakte-Liste (lib/kontakt-liste.ts), damit „Team-Leads“ und „Alle“ dieselbe Basis haben
      ...zeitraum,
      OR: [{ assignedUserId: null }, { assignedUserId: { in: [...inhaber] } }, ...(fremdeErlaubt ? [{ assignedUserId: { not: ctx.userId } }] : [])],
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, name: true, source: true, createdAt: true, assignedUserId: true },
  });
  const nameOf = new Map(ms.map((m) => [m.id, memberName(m)]));
  const leads: ZiehbarerLead[] = [];
  for (const r of rows) {
    const lage = ziehLage({ einstellung, zustaendig: r.assignedUserId, ich: ctx.userId, inhaber });
    if (lage === "eigen" || lage === "aus" || lage === "gesperrt") continue;
    leads.push({ id: r.id, name: r.name, source: r.source, createdAt: r.createdAt, lage, gehoert: lage === "fremd" ? (nameOf.get(r.assignedUserId!) ?? null) : null });
  }
  // Freie zuerst, innerhalb jeweils neueste zuerst (Reihenfolge der Abfrage bleibt)
  leads.sort((a, b) => Number(a.lage === "fremd") - Number(b.lage === "fremd"));
  return { leads, kostenHinweis: await eigenerKostenHinweis(ctx.customerId, ctx.userId, ms) };
}

/** Kostenhinweis, falls das Ziehen den Berater heute zum weiteren aktiven Verkäufer macht (wie beim Zuteilen). */
async function eigenerKostenHinweis(customerId: string, userId: string, ms: Mitglied[]): Promise<string | null> {
  return (await zuteilKostenHinweise(customerId, ms, { text: kostenHinweisSelbst })).get(userId) ?? null;
}

/** Ein einzelner Lead für die Karte im Lead-Detail (Berater öffnet einen Lead, der ihm nicht gehört). */
export async function ziehbarerLead(ctx: ZiehCtx, leadId: string): Promise<(ZiehbarerLead & { kostenHinweis: string | null }) | null> {
  if (!darfZiehen(ctx)) return null;
  const einstellung = await ladeZiehEinstellung(ctx.customerId);
  if (!einstellung.an) return null;
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, customerId: ctx.customerId, erasedAt: null },
    select: { id: true, name: true, source: true, createdAt: true, assignedUserId: true },
  });
  if (!lead) return null;
  const ms = await mitglieder(ctx.customerId);
  const lage = ziehLage({ einstellung, zustaendig: lead.assignedUserId, ich: ctx.userId, inhaber: inhaberIds(ms) });
  if (lage === "eigen" || lage === "aus" || lage === "gesperrt") return null;
  const vorher = ms.find((m) => m.id === lead.assignedUserId);
  return {
    id: lead.id,
    name: lead.name,
    source: lead.source,
    createdAt: lead.createdAt,
    lage,
    gehoert: lage === "fremd" && vorher ? memberName(vorher) : null,
    kostenHinweis: await eigenerKostenHinweis(ctx.customerId, ctx.userId, ms),
  };
}

export type ZiehErgebnis = { ok: true } | { ok: false; error: string } | { ok: false; bestaetigen: string };

/**
 * Berater teilt sich den Lead selbst zu. Fremde Leads nur mit `bestaetigt` (sonst Rückfrage mit Namen).
 * Gleichzeitiges Ziehen: nur wer den Lead im erwarteten Stand antrifft, bekommt ihn.
 */
export async function leadZiehen(ctx: ZiehCtx, leadId: string, bestaetigt: boolean): Promise<ZiehErgebnis> {
  if (!darfZiehen(ctx)) return { ok: false, error: ctx.preview ? "In der Vorschau nicht möglich." : "Nur Berater im Team können Leads übernehmen." };
  const einstellung = await ladeZiehEinstellung(ctx.customerId);
  const lead = await prisma.lead.findFirst({ where: { id: leadId, customerId: ctx.customerId, erasedAt: null }, select: { id: true, name: true, assignedUserId: true } });
  if (!lead) return { ok: false, error: "Lead nicht gefunden." };
  const ms = await mitglieder(ctx.customerId);
  const ich = ms.find((m) => m.id === ctx.userId);
  if (!ich) return { ok: false, error: "Nur Berater im Team können Leads übernehmen." };
  const lage = ziehLage({ einstellung, zustaendig: lead.assignedUserId, ich: ich.id, inhaber: inhaberIds(ms) });
  if (lage === "eigen") return { ok: true };
  if (lage === "aus") return { ok: false, error: AUS_FEHLER };
  if (lage === "gesperrt") return { ok: false, error: GESPERRT_FEHLER };
  const vorher = lead.assignedUserId ? (ms.find((m) => m.id === lead.assignedUserId) ?? null) : null;
  if (lage === "fremd" && !bestaetigt) return { ok: false, bestaetigen: gehoertText(vorher ? memberName(vorher) : "jemand anderem") };

  const res = await prisma.lead.updateMany({ where: { id: lead.id, assignedUserId: lead.assignedUserId }, data: { assignedUserId: ich.id } });
  if (res.count === 0) return { ok: false, error: WEG_FEHLER };

  const name = memberName(ich);
  await audit("lead.selbst_zugeteilt", {
    entity: "Lead",
    entityId: lead.id,
    customerId: ctx.customerId,
    details: { von: vorher?.email ?? null, fremd: lage === "fremd" },
    actor: { id: ich.id, email: ich.email, role: "BUYER" },
  });
  // Verlauf: nur bei fremden Leads mit dem bisherigen Besitzer (beim Inhaber bzw. frei reicht „übernommen“)
  await logLeadHistory(lead.id, "zuteilung", verlaufText(name, lage === "fremd" && vorher ? memberName(vorher) : null), { customerId: ctx.customerId, userId: ich.id });
  await nachZuteilung({ customerId: ctx.customerId, lead, ziel: ich, handelnderId: ich.id });
  if (lage === "fremd" && vorher) {
    const { sendToUser } = await import("@/lib/push");
    await sendToUser(vorher.id, { ...pushAnVorherigen(name, lead.name ?? "ohne Name"), tag: `lead-assign:${lead.id}`, url: "/buyer" }).catch((err) => reportError(err, "lead-ziehen-push"));
  }
  return { ok: true };
}
