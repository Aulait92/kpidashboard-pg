import {
  addDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  eachWeekOfInterval,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { de } from "date-fns/locale";
import { istAbschluss } from "@/lib/abschluss-zaehlung";
import { prisma } from "@/lib/prisma";
import {
  retainerRevenueEntries,
  retainerRevenueForBuckets,
  sumRetainer,
} from "@/lib/customer-spend";
import type { DateRange } from "@/lib/date-ranges";
import { previousRange } from "@/lib/date-ranges";

import { PIPELINE_PHASES } from "@/lib/products";
import { originWhere, type LeadOrigin } from "@/lib/lead-herkunft";

export { PRODUCTS, type Product } from "@/lib/products";

export type KpiFilters = {
  range: DateRange;
  customerId?: string | null;
  product?: string | null;
  // Nur Leads dieser Herkunft zählen (lib/lead-herkunft). Kunden-Dashboard: „paid“ für Trichter
  // und Quoten (Empfehlungen/Bestand separat). Ohne Angabe: alle (Admin unverändert).
  origin?: LeadOrigin | null;
};

export type Kpis = {
  totalLeads: number;
  // Netto-Leads = Gesamt minus stornierte. Stornos werden vorm Anruf
  // ausgefiltert, daher sind alle Funnel-Raten gegen nettoLeads gerechnet.
  nettoLeads: number;
  // Anzahl der Stornos im Zeitraum (aus Lead-Status, nicht aus Revenue —
  // damit auch Stornos ohne Revenue-Zeile gezählt werden).
  cancelledLeads: number;
  reachedLeads: number;
  terminLeads: number;
  closedLeads: number;
  /**
   * Davon gewonnen nur über eine bestätigte Bestandsübertragung (Maklervollmacht, Ole 18.11.2026): Lead ohne Abschluss,
   * zählt in der Quote (Leads, nicht Verträge), ohne dass sein Status „Abschluss“ wird (kein Abschluss-Ereignis an Meta).
   */
  closedViaUebertragung?: number;
  reachabilityRate: number | null; // 0..1, Basis = nettoLeads
  terminRate: number | null; // termin / reached
  closingFromTerminRate: number | null; // closed / termin
  avgContactAttempts: number | null;
  avgHoursToFirstContact: number | null;
  closingRate: number | null; // 0..1, Basis = nettoLeads
  revenue: number;
  // Summe der stornierten Verkäufe im Zeitraum (vom Netto-Umsatz oben
  // bereits abgezogen — cancelled=false-Filter).
  cancelledRevenue: number;
  leadCosts: number;
  otherCosts: number;
  // Basis = nettoLeads (Stornos waren keine echten Leads).
  costPerLead: number | null;
  profitBeforeOther: number;
  profitAfterOther: number;
  marginBeforeOther: number | null; // 0..1
  marginAfterOther: number | null; // 0..1
};

// Status-Werte, die Airtable-Stornos kennzeichnen — case-insensitive.
const CANCELLED_LEAD_STATUSES = new Set(["storno", "storniert"]);
function isLeadCancelled(status: string | null): boolean {
  return status != null && CANCELLED_LEAD_STATUSES.has(status.trim().toLowerCase());
}

function decToNumber(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "string") return Number(v);
  // Prisma Decimal exposes toNumber()
  const obj = v as { toNumber?: () => number };
  if (typeof obj.toNumber === "function") return obj.toNumber();
  return Number(v);
}

function monthKey(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function parseMonthStart(key: string): Date {
  const [y, m] = key.split("-").map((s) => Number.parseInt(s, 10));
  return new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
}

function parseMonthEnd(key: string): Date {
  const [y, m] = key.split("-").map((s) => Number.parseInt(s, 10));
  return new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
}

// Werbespend-Kanäle, abgeleitet vom Cost.note-Prefix.
//   meta:     "Meta: …"        (Facebook Ads, syncMeta)
//   outbrain: "Outbrain: …"    (Amplify, syncOutbrain)
//   tiktok:   "TikTok: …"      (TikTok Ads, syncTikTok)
//   google:   "Google: …"      (Google Ads, syncGoogleAds)
//   other:    keiner der vier Präfixe (manuelle/direkte LEAD-Kosten)
// Wird in der P&L genutzt, um Lead-Kosten je Produkt nach Kanal aufzuschlüsseln.
export type LeadChannel = "meta" | "outbrain" | "tiktok" | "google" | "other";

function channelWhereClause(
  channel: LeadChannel | undefined,
): Record<string, unknown> {
  if (!channel) return {};
  if (channel === "meta") return { note: { startsWith: "Meta:" } };
  if (channel === "outbrain") return { note: { startsWith: "Outbrain:" } };
  if (channel === "tiktok") return { note: { startsWith: "TikTok:" } };
  if (channel === "google") return { note: { startsWith: "Google:" } };
  return {
    NOT: [
      { note: { startsWith: "Meta:" } },
      { note: { startsWith: "Outbrain:" } },
      { note: { startsWith: "TikTok:" } },
      { note: { startsWith: "Google:" } },
    ],
  };
}

// Meta-Kosten sind global (customerId=null). Mit Kunden-Filter müssen sie
// anteilig nach Lead-Anteil pro (Monat × Produkt) auf den Kunden umgelegt
// werden, sonst fallen sie komplett aus der Kunden-Sicht raus.
// channel-Filter splittet zusätzlich nach Werbekanal (Meta/Outbrain/Sonstige).
async function computeLeadCosts(params: {
  range: DateRange;
  customerId: string | null;
  product: string | null;
  channel?: LeadChannel;
}): Promise<number> {
  const { range, customerId, product, channel } = params;
  const productClause = product ? { product } : {};
  const channelClause = channelWhereClause(channel);

  if (!customerId) {
    const agg = await prisma.cost.aggregate({
      _sum: { amount: true },
      where: {
        ...productClause,
        ...channelClause,
        kind: "LEAD",
        occurredAt: { gte: range.from, lte: range.to },
      },
    });
    return decToNumber(agg._sum.amount);
  }

  const [directAgg, globalCosts] = await Promise.all([
    prisma.cost.aggregate({
      _sum: { amount: true },
      where: {
        ...productClause,
        ...channelClause,
        customerId,
        kind: "LEAD",
        occurredAt: { gte: range.from, lte: range.to },
      },
    }),
    prisma.cost.findMany({
      where: {
        ...productClause,
        ...channelClause,
        customerId: null,
        kind: "LEAD",
        product: { not: null },
        occurredAt: { gte: range.from, lte: range.to },
      },
      select: { product: true, amount: true, occurredAt: true },
    }),
  ]);

  const direct = decToNumber(directAgg._sum.amount);
  if (globalCosts.length === 0) return direct;

  const costMonthKeys = globalCosts.map((c) => monthKey(c.occurredAt));
  const minKey = costMonthKeys.reduce((a, b) => (a < b ? a : b));
  const maxKey = costMonthKeys.reduce((a, b) => (a > b ? a : b));
  const usedProducts = Array.from(
    new Set(
      globalCosts
        .map((c) => c.product)
        .filter((p): p is string => p !== null),
    ),
  );

  const leads = await prisma.lead.findMany({
    where: {
      // Testleads zählen nirgends (lib/testlead.ts)
      isTest: false,
      source: { in: usedProducts },
      createdAt: {
        gte: parseMonthStart(minKey),
        lte: parseMonthEnd(maxKey),
      },
    },
    select: { source: true, customerId: true, createdAt: true },
  });

  // Bucket: "YYYY-MM|product" → { total, forCustomer }
  const stats = new Map<string, { total: number; forCustomer: number }>();
  for (const l of leads) {
    if (!l.source) continue;
    const key = `${monthKey(l.createdAt)}|${l.source}`;
    const s = stats.get(key) ?? { total: 0, forCustomer: 0 };
    s.total += 1;
    if (l.customerId === customerId) s.forCustomer += 1;
    stats.set(key, s);
  }

  let prorated = 0;
  for (const c of globalCosts) {
    const key = `${monthKey(c.occurredAt)}|${c.product}`;
    const s = stats.get(key);
    if (!s || s.total === 0) continue;
    prorated += decToNumber(c.amount) * (s.forCustomer / s.total);
  }

  return direct + prorated;
}

export async function computeKpis(filters: KpiFilters): Promise<Kpis> {
  const { range, customerId, product } = filters;
  const customerClause = customerId ? { customerId } : {};
  const productLeadClause = {
    ...(product ? { source: product } : {}),
    ...(filters.origin ? originWhere(filters.origin) : {}),
  };
  const productRevenueClause = product
    ? { lead: { is: { source: product } } }
    : {};

  const [
    leads,
    revenueAgg,
    cancelledAgg,
    leadCosts,
    otherCostsAgg,
  ] = await Promise.all([
    prisma.lead.findMany({
      where: {
        // Testleads zählen nirgends (lib/testlead.ts)
        isTest: false,
        ...customerClause,
        ...productLeadClause,
        createdAt: { gte: range.from, lte: range.to },
      },
      select: {
        id: true,
        createdAt: true,
        firstContactAt: true,
        closedAt: true,
        reached: true,
        contactAttempts: true,
        status: true,
        contracts: { where: { herkunft: "uebertragung", uebertragungBestaetigtAt: { not: null }, status: "aktiv" }, select: { id: true }, take: 1 },
      },
    }),
    prisma.revenue.aggregate({
      _sum: { amount: true },
      where: {
        ...customerClause,
        ...productRevenueClause,
        NOT: { lead: { is: { isTest: true } } },
        cancelled: false,
        occurredAt: { gte: range.from, lte: range.to },
      },
    }),
    prisma.revenue.aggregate({
      _sum: { amount: true },
      where: {
        ...customerClause,
        ...productRevenueClause,
        NOT: { lead: { is: { isTest: true } } },
        cancelled: true,
        occurredAt: { gte: range.from, lte: range.to },
      },
    }),
    computeLeadCosts({
      range,
      customerId: customerId ?? null,
      product: product ?? null,
    }),
    prisma.cost.aggregate({
      _sum: { amount: true },
      where: {
        ...customerClause,
        kind: "OTHER",
        // OTHER-Kosten nur in der Gesamtansicht (kein Produktfilter) zählen.
        ...(product ? { id: "__never__" } : {}),
        occurredAt: { gte: range.from, lte: range.to },
      },
    }),
  ]);

  const totalLeads = leads.length;
  const cancelledLeads = leads.filter((l) => isLeadCancelled(l.status)).length;
  const nettoLeads = totalLeads - cancelledLeads;
  // Funnel-Zähler ohne Stornos — sie können weder erreicht, terminiert noch
  // abgeschlossen sein (Filter vor dem Anruf).
  const nonCancelled = leads.filter((l) => !isLeadCancelled(l.status));
  const engagement = await loadEngagement(nonCancelled.map((l) => l.id));
  const reachedLeads = nonCancelled.filter((l) => isReachedLead(l, engagement)).length;
  const terminLeads = nonCancelled.filter((l) => isTerminLead(l, engagement)).length;
  const closedViaUebertragung = nonCancelled.filter((l) => l.closedAt == null && (l.status ?? "").trim().toLowerCase() !== "abschluss" && l.contracts.length > 0).length;
  // Gleiche Zählweise wie Kachel „Neue Kunden“ und „Team im Zeitraum“ (lib/abschluss-zaehlung.ts)
  const closedLeads = nonCancelled.filter((l) => istAbschluss({ ...l, uebertragung: l.contracts.length > 0 })).length;

  const reachabilityRate =
    nettoLeads > 0 ? reachedLeads / nettoLeads : null;
  const terminRate = reachedLeads > 0 ? terminLeads / reachedLeads : null;
  const closingFromTerminRate =
    terminLeads > 0 ? closedLeads / terminLeads : null;
  const closingRate = nettoLeads > 0 ? closedLeads / nettoLeads : null;

  const avgContactAttempts =
    nettoLeads > 0
      ? nonCancelled.reduce((acc, l) => acc + l.contactAttempts, 0) / nettoLeads
      : null;

  const hoursList = leads
    .filter((l) => l.firstContactAt)
    .map(
      (l) =>
        (l.firstContactAt!.getTime() - l.createdAt.getTime()) / 1000 / 3600,
    );
  const avgHoursToFirstContact =
    hoursList.length > 0
      ? hoursList.reduce((a, b) => a + b, 0) / hoursList.length
      : null;

  // Umsatz = Lead-Verkäufe + Retainer (tagesanteilig, Retainer-Kunden).
  const retainerEntries = await retainerRevenueEntries(range);
  const revenue =
    decToNumber(revenueAgg._sum.amount) +
    sumRetainer(retainerEntries, customerId ?? null, product ?? null);
  const cancelledRevenue = decToNumber(cancelledAgg._sum.amount);
  const otherCosts = decToNumber(otherCostsAgg._sum.amount);

  const costPerLead = nettoLeads > 0 ? leadCosts / nettoLeads : null;
  const profitBeforeOther = revenue - leadCosts;
  const profitAfterOther = revenue - leadCosts - otherCosts;
  const marginBeforeOther = revenue > 0 ? profitBeforeOther / revenue : null;
  const marginAfterOther = revenue > 0 ? profitAfterOther / revenue : null;

  return {
    totalLeads,
    nettoLeads,
    cancelledLeads,
    reachedLeads,
    terminLeads,
    closedLeads,
    closedViaUebertragung,
    reachabilityRate,
    terminRate,
    closingFromTerminRate,
    avgContactAttempts,
    avgHoursToFirstContact,
    closingRate,
    revenue,
    cancelledRevenue,
    leadCosts,
    otherCosts,
    costPerLead,
    profitBeforeOther,
    profitAfterOther,
    marginBeforeOther,
    marginAfterOther,
  };
}

// „Termin" = Lead ist in der Kanban-Spalte „In Beratung" (oder weiter:
// Angebot gesendet, Abschluss). Direkt aus den Pipeline-Phasen abgeleitet, damit
// KPI und Board dieselbe Sprache sprechen — inkl. der Alt-Status, die in „In
// Beratung" gefaltet sind (Erreicht/Qualifiziert/Termin vereinbart/…).
const TERMIN_PHASE_KEYS = new Set(["beratung", "angebot-gesendet", "abschluss"]);
const TERMIN_STATUSES = new Set<string>(
  PIPELINE_PHASES.filter((p) => TERMIN_PHASE_KEYS.has(p.key)).flatMap((p) => [
    ...p.statuses,
  ]),
);

// ─── WhatsApp-/Buchungs-Signale ─────────────────────────────────────────
// Erreicht = Status sagt „erreicht" ODER der Lead hat im WhatsApp-Chat
// geantwortet ODER einen Termin gebucht. Termin = Status in der Beratungs-
// Phase (oder weiter) ODER ein gebuchter/stattgefundener Termin existiert.
// So füllen sich Erreichbarkeit und Termine automatisch, ohne dass der Status
// eines nur antwortenden Leads schon als „Termin" zählt.
type Engagement = { replied: Set<string>; booked: Set<string> };

async function loadEngagement(leadIds: string[]): Promise<Engagement> {
  if (leadIds.length === 0) return { replied: new Set(), booked: new Set() };
  const [convs, appts] = await Promise.all([
    prisma.conversation.findMany({
      where: { leadId: { in: leadIds }, messages: { some: { direction: "inbound" } } },
      select: { leadId: true },
    }),
    prisma.appointment.findMany({
      where: { leadId: { in: leadIds } },
      select: { leadId: true, status: true },
    }),
  ]);
  const ids = (rows: { leadId: string | null }[]) =>
    new Set(rows.map((r) => r.leadId).filter((x): x is string => !!x));
  // Jeder Termin (auch abgesagt) heißt: Kontakt hat stattgefunden → erreicht.
  // Als Termin zählen nur gebuchte/stattgefundene.
  return {
    replied: new Set([...ids(convs), ...ids(appts)]),
    booked: ids(appts.filter((a) => a.status === "booked" || a.status === "completed")),
  };
}

function isReachedLead(
  l: { id: string; reached: boolean },
  e: Engagement,
): boolean {
  return l.reached || e.replied.has(l.id) || e.booked.has(l.id);
}

function isTerminLead(
  l: { id: string; status: string | null },
  e: Engagement,
): boolean {
  return zaehltAlsTermin(l.status, e.booked.has(l.id));
}

/**
 * Eine Definition für „Termin“ in Zahlen, Wachstum und Kontakte (Usability-Check 25.11.2026): nicht storniert und
 * Phase „Termin …“ oder ein gebuchter bzw. stattgefundener Termin (abgesagte zählen nicht).
 */
export function zaehltAlsTermin(status: string | null, gebuchterTermin: boolean): boolean {
  if (isLeadCancelled(status)) return false;
  return (status != null && TERMIN_STATUSES.has(status)) || gebuchterTermin;
}

export async function listCustomers() {
  return prisma.customer.findMany({
    where: { plan: { not: "internal" }, archived: false },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

export type CustomerKpiRow = {
  customerId: string;
  customerName: string;
  // Gesamt = brutto inkl. Stornos; netto = gesamt - cancelled.
  totalLeads: number;
  nettoLeads: number;
  cancelledLeads: number;
  reachedLeads: number;
  terminLeads: number;
  closedLeads: number;
  reachabilityRate: number | null; // Basis = nettoLeads
  closingRate: number | null; // Basis = nettoLeads
  avgHoursToFirstContact: number | null;
  revenue: number;
  leadCosts: number;
  costPerLead: number | null; // Basis = nettoLeads
  profit: number;
  margin: number | null;
};

// Pro-Kunde-KPIs für die Leaderboard-Tabelle. Globale Meta-Kosten werden
// pro (Monat × Produkt) nach Lead-Anteil auf die Kunden umgelegt — Summe
// über alle Kunden entspricht damit dem ungefilterten Gesamtwert.
export async function computeCustomerLeaderboard(params: {
  range: DateRange;
  product: string | null;
}): Promise<CustomerKpiRow[]> {
  const { range, product } = params;
  const productLeadClause = product ? { source: product } : {};
  const productRevenueClause = product
    ? { lead: { is: { source: product } } }
    : {};
  const productCostClause = product ? { product } : {};

  const [customers, leads, revenueByCustomer, directCostByCustomer, globalCosts] =
    await Promise.all([
      prisma.customer.findMany({ where: { plan: { not: "internal" } }, select: { id: true, name: true } }),
      prisma.lead.findMany({
        where: {
          // Testleads zählen nirgends (lib/testlead.ts)
          isTest: false,
          ...productLeadClause,
          createdAt: { gte: range.from, lte: range.to },
        },
        select: {
          id: true,
          customerId: true,
          reached: true,
          closedAt: true,
          status: true,
          createdAt: true,
          firstContactAt: true,
        },
      }),
      prisma.revenue.groupBy({
        by: ["customerId"],
        _sum: { amount: true },
        where: {
          ...productRevenueClause,
          cancelled: false,
          occurredAt: { gte: range.from, lte: range.to },
        },
      }),
      prisma.cost.groupBy({
        by: ["customerId"],
        _sum: { amount: true },
        where: {
          ...productCostClause,
          kind: "LEAD",
          customerId: { not: null },
          occurredAt: { gte: range.from, lte: range.to },
        },
      }),
      prisma.cost.findMany({
        where: {
          ...productCostClause,
          customerId: null,
          kind: "LEAD",
          product: { not: null },
          occurredAt: { gte: range.from, lte: range.to },
        },
        select: { product: true, amount: true, occurredAt: true },
      }),
    ]);

  const proratedByCustomer = new Map<string, number>();
  if (globalCosts.length > 0) {
    const costMonthKeys = globalCosts.map((c) => monthKey(c.occurredAt));
    const minKey = costMonthKeys.reduce((a, b) => (a < b ? a : b));
    const maxKey = costMonthKeys.reduce((a, b) => (a > b ? a : b));
    const usedProducts = Array.from(
      new Set(
        globalCosts
          .map((c) => c.product)
          .filter((p): p is string => p !== null),
      ),
    );
    const leadsForProration = await prisma.lead.findMany({
      where: {
        // Testleads zählen nirgends (lib/testlead.ts)
        isTest: false,
        source: { in: usedProducts },
        createdAt: {
          gte: parseMonthStart(minKey),
          lte: parseMonthEnd(maxKey),
        },
      },
      select: { source: true, customerId: true, createdAt: true },
    });

    const buckets = new Map<
      string,
      { total: number; perCustomer: Map<string, number> }
    >();
    for (const l of leadsForProration) {
      if (!l.source) continue;
      const key = `${monthKey(l.createdAt)}|${l.source}`;
      let b = buckets.get(key);
      if (!b) {
        b = { total: 0, perCustomer: new Map() };
        buckets.set(key, b);
      }
      b.total += 1;
      b.perCustomer.set(
        l.customerId,
        (b.perCustomer.get(l.customerId) ?? 0) + 1,
      );
    }

    for (const c of globalCosts) {
      const key = `${monthKey(c.occurredAt)}|${c.product}`;
      const b = buckets.get(key);
      if (!b || b.total === 0) continue;
      const amount = decToNumber(c.amount);
      for (const [customerId, count] of b.perCustomer) {
        proratedByCustomer.set(
          customerId,
          (proratedByCustomer.get(customerId) ?? 0) +
            (amount * count) / b.total,
        );
      }
    }
  }

  const leadStatsByCustomer = new Map<
    string,
    {
      total: number;
      cancelled: number;
      reached: number;
      termin: number;
      closed: number;
      hours: number[];
    }
  >();
  const leaderboardEngagement = await loadEngagement(leads.map((l) => l.id));
  for (const l of leads) {
    let s = leadStatsByCustomer.get(l.customerId);
    if (!s) {
      s = { total: 0, cancelled: 0, reached: 0, termin: 0, closed: 0, hours: [] };
      leadStatsByCustomer.set(l.customerId, s);
    }
    s.total += 1;
    if (isLeadCancelled(l.status)) {
      s.cancelled += 1;
      continue; // Stornos zählen nicht in Funnel-Kennzahlen.
    }
    if (isReachedLead(l, leaderboardEngagement)) s.reached += 1;
    if (isTerminLead(l, leaderboardEngagement)) s.termin += 1;
    if (l.closedAt != null) s.closed += 1;
    if (l.firstContactAt) {
      s.hours.push(
        (l.firstContactAt.getTime() - l.createdAt.getTime()) / 1000 / 3600,
      );
    }
  }

  const revenueByCustomerId = new Map<string, number>();
  for (const r of revenueByCustomer) {
    if (r.customerId) {
      revenueByCustomerId.set(r.customerId, decToNumber(r._sum.amount));
    }
  }
  // Retainer als Umsatz des jeweiligen Kunden.
  for (const e of await retainerRevenueEntries(range)) {
    if (product && e.product !== product) continue;
    revenueByCustomerId.set(e.customerId, (revenueByCustomerId.get(e.customerId) ?? 0) + e.amount);
  }

  const directCostByCustomerId = new Map<string, number>();
  for (const c of directCostByCustomer) {
    if (c.customerId) {
      directCostByCustomerId.set(c.customerId, decToNumber(c._sum.amount));
    }
  }

  const rows: CustomerKpiRow[] = customers.map((c) => {
    const stat = leadStatsByCustomer.get(c.id) ?? {
      total: 0,
      cancelled: 0,
      reached: 0,
      termin: 0,
      closed: 0,
      hours: [] as number[],
    };
    const netto = stat.total - stat.cancelled;
    const revenue = revenueByCustomerId.get(c.id) ?? 0;
    const direct = directCostByCustomerId.get(c.id) ?? 0;
    const prorated = proratedByCustomer.get(c.id) ?? 0;
    const leadCosts = direct + prorated;
    const profit = revenue - leadCosts;
    const avgHoursToFirstContact =
      stat.hours.length > 0
        ? stat.hours.reduce((a, b) => a + b, 0) / stat.hours.length
        : null;
    return {
      customerId: c.id,
      customerName: c.name,
      totalLeads: stat.total,
      nettoLeads: netto,
      cancelledLeads: stat.cancelled,
      reachedLeads: stat.reached,
      terminLeads: stat.termin,
      closedLeads: stat.closed,
      reachabilityRate: netto > 0 ? stat.reached / netto : null,
      closingRate: netto > 0 ? stat.closed / netto : null,
      avgHoursToFirstContact,
      revenue,
      leadCosts,
      costPerLead: netto > 0 ? leadCosts / netto : null,
      profit,
      margin: revenue > 0 ? profit / revenue : null,
    };
  });

  return rows.filter(
    (r) => r.totalLeads > 0 || r.revenue > 0 || r.leadCosts > 0,
  );
}

export type ProductKpiRow = {
  product: string;
  totalLeads: number;
  nettoLeads: number;
  cancelledLeads: number;
  reachedLeads: number;
  closedLeads: number;
  reachabilityRate: number | null; // Basis = nettoLeads
  closingRate: number | null; // Basis = nettoLeads
  revenue: number;
  leadCosts: number;
  costPerLead: number | null; // Basis = nettoLeads
  profit: number;
  margin: number | null;
};

export async function computeProductBreakdown(params: {
  range: DateRange;
  customerId: string | null;
}): Promise<ProductKpiRow[]> {
  const { range, customerId } = params;
  const customerClause = customerId ? { customerId } : {};

  const [leads, revenues] = await Promise.all([
    prisma.lead.findMany({
      where: {
        // Testleads zählen nirgends (lib/testlead.ts)
        isTest: false,
        ...customerClause,
        source: { not: null },
        createdAt: { gte: range.from, lte: range.to },
      },
      select: {
        id: true,
        source: true,
        reached: true,
        closedAt: true,
        status: true,
      },
    }),
    prisma.revenue.findMany({
      where: {
        ...customerClause,
        cancelled: false,
        occurredAt: { gte: range.from, lte: range.to },
        lead: { is: { source: { not: null } } },
      },
      select: { amount: true, lead: { select: { source: true } } },
    }),
  ]);

  const stats = new Map<
    string,
    {
      total: number;
      cancelled: number;
      reached: number;
      closed: number;
      revenue: number;
      leadCosts: number;
    }
  >();
  function s(p: string) {
    let x = stats.get(p);
    if (!x) {
      x = { total: 0, cancelled: 0, reached: 0, closed: 0, revenue: 0, leadCosts: 0 };
      stats.set(p, x);
    }
    return x;
  }

  const productEngagement = await loadEngagement(leads.map((l) => l.id));
  for (const l of leads) {
    if (!l.source) continue;
    const x = s(l.source);
    x.total += 1;
    if (isLeadCancelled(l.status)) {
      x.cancelled += 1;
      continue;
    }
    if (isReachedLead(l, productEngagement)) x.reached += 1;
    if (l.closedAt != null) x.closed += 1;
  }
  for (const r of revenues) {
    const src = r.lead?.source;
    if (!src) continue;
    s(src).revenue += decToNumber(r.amount);
  }
  for (const e of await retainerRevenueEntries(range)) {
    if (!e.product || (customerId && e.customerId !== customerId)) continue;
    s(e.product).revenue += e.amount;
  }

  // Lead-Kosten pro Produkt — wenn Kunden-Filter aktiv, anteilig; sonst
  // direkt summiert. Wir nutzen computeLeadCosts pro Produkt einmal.
  for (const p of Array.from(stats.keys())) {
    const cost = await computeLeadCosts({
      range,
      customerId: customerId ?? null,
      product: p,
    });
    s(p).leadCosts = cost;
  }

  return Array.from(stats.entries())
    .map(([product, x]) => {
      const netto = x.total - x.cancelled;
      const profit = x.revenue - x.leadCosts;
      return {
        product,
        totalLeads: x.total,
        nettoLeads: netto,
        cancelledLeads: x.cancelled,
        reachedLeads: x.reached,
        closedLeads: x.closed,
        reachabilityRate: netto > 0 ? x.reached / netto : null,
        closingRate: netto > 0 ? x.closed / netto : null,
        revenue: x.revenue,
        leadCosts: x.leadCosts,
        costPerLead: netto > 0 ? x.leadCosts / netto : null,
        profit,
        margin: x.revenue > 0 ? profit / x.revenue : null,
      };
    })
    .sort((a, b) => b.totalLeads - a.totalLeads);
}

// ─── Kanal-Performance (Leads + Spend + CPL pro Kanal) ───────────────
// Channel-Sicht: für jeden Werbekanal (Meta, Outbrain) Brutto- und Netto-
// Leads aus der Lead-Tabelle (Lead.adChannel, gesetzt vom Airtable-Sync
// aus der „Source"-Spalte) plus den Spend aus den Cost-Zeilen (note-Prefix).
// Daraus ergibt sich der CPL pro Kanal.
export type ChannelPerformance = {
  meta: ChannelStats;
  outbrain: ChannelStats;
  tiktok: ChannelStats;
  google: ChannelStats;
  other: ChannelStats; // Leads ohne Channel-Match oder ohne Source-Wert.
};

export type ChannelStats = {
  totalLeads: number;
  cancelledLeads: number;
  nettoLeads: number;
  spend: number;
  costPerLead: number | null; // spend / nettoLeads
};

export async function computeChannelPerformance(params: {
  range: DateRange;
  customerId: string | null;
  product: string | null;
}): Promise<ChannelPerformance> {
  const { range, customerId, product } = params;
  const customerClause = customerId ? { customerId } : {};
  const productLeadClause = product ? { source: product } : {};
  const productCostClause = product ? { product } : {};

  // Leads-Aggregate pro Kanal (Brutto + Stornos via Lead-Status).
  const leads = await prisma.lead.findMany({
    where: {
      // Testleads zählen nirgends (lib/testlead.ts)
      isTest: false,
      ...customerClause,
      ...productLeadClause,
      createdAt: { gte: range.from, lte: range.to },
    },
    select: { adChannel: true, status: true },
  });
  function statsFor(channelMatch: (c: string | null) => boolean): {
    total: number;
    cancelled: number;
  } {
    let total = 0;
    let cancelled = 0;
    for (const l of leads) {
      if (!channelMatch(l.adChannel)) continue;
      total += 1;
      if (isLeadCancelled(l.status)) cancelled += 1;
    }
    return { total, cancelled };
  }
  const metaLeads = statsFor((c) => c === "Meta");
  const outbrainLeads = statsFor((c) => c === "Outbrain");
  const tiktokLeads = statsFor((c) => c === "TikTok");
  const googleLeads = statsFor((c) => c === "Google");
  const otherLeads = statsFor(
    (c) =>
      c !== "Meta" && c !== "Outbrain" && c !== "TikTok" && c !== "Google",
  );

  // Spend pro Kanal — globale Brutto-Sicht (siehe computeLeadSpendByChannel).
  // Kunden-Filter wird hier bewusst ignoriert, weil Werbespend nicht 1:1
  // kunden-zugeordnet ist; das entspricht der Channel-Karten-Logik.
  const channelCosts = await prisma.cost.findMany({
    where: {
      ...productCostClause,
      kind: "LEAD",
      occurredAt: { gte: range.from, lte: range.to },
    },
    select: { note: true, amount: true },
  });
  let metaSpend = 0;
  let outbrainSpend = 0;
  let tiktokSpend = 0;
  let googleSpend = 0;
  let otherSpend = 0;
  for (const c of channelCosts) {
    const amount = decToNumber(c.amount);
    const note = c.note ?? "";
    if (note.startsWith("Meta:")) metaSpend += amount;
    else if (note.startsWith("Outbrain:")) outbrainSpend += amount;
    else if (note.startsWith("TikTok:")) tiktokSpend += amount;
    else if (note.startsWith("Google:")) googleSpend += amount;
    else otherSpend += amount;
  }

  function pack(
    leadsStat: { total: number; cancelled: number },
    spend: number,
  ): ChannelStats {
    const netto = leadsStat.total - leadsStat.cancelled;
    return {
      totalLeads: leadsStat.total,
      cancelledLeads: leadsStat.cancelled,
      nettoLeads: netto,
      spend,
      costPerLead: netto > 0 ? spend / netto : null,
    };
  }
  return {
    meta: pack(metaLeads, metaSpend),
    outbrain: pack(outbrainLeads, outbrainSpend),
    tiktok: pack(tiktokLeads, tiktokSpend),
    google: pack(googleLeads, googleSpend),
    other: pack(otherLeads, otherSpend),
  };
}

// ─── Werbespend pro Kanal ─────────────────────────────────────────────
// Brutto-Spend pro Werbekanal im Zeitraum. Wird über das note-Prefix
// erkannt (Meta:/Outbrain:) — Kanal-Splits laufen kunden-agnostisch (also
// keine Lead-Anteil-Proration), weil die Channel-Sicht ein Marketingblick
// auf den gesamten Topf ist, nicht eine Zerlegung der Kunden-Lead-Kosten.
export type ChannelSpend = {
  meta: number;
  outbrain: number;
  tiktok: number;
  google: number;
  other: number;
  total: number;
};

export async function computeLeadSpendByChannel(params: {
  range: DateRange;
  product: string | null;
}): Promise<ChannelSpend> {
  const { range, product } = params;
  const productClause = product ? { product } : {};
  const costs = await prisma.cost.findMany({
    where: {
      ...productClause,
      kind: "LEAD",
      occurredAt: { gte: range.from, lte: range.to },
    },
    select: { note: true, amount: true },
  });
  let meta = 0;
  let outbrain = 0;
  let tiktok = 0;
  let google = 0;
  let other = 0;
  for (const c of costs) {
    const amount = decToNumber(c.amount);
    const note = c.note ?? "";
    if (note.startsWith("Meta:")) meta += amount;
    else if (note.startsWith("Outbrain:")) outbrain += amount;
    else if (note.startsWith("TikTok:")) tiktok += amount;
    else if (note.startsWith("Google:")) google += amount;
    else other += amount;
  }
  return {
    meta,
    outbrain,
    tiktok,
    google,
    other,
    total: meta + outbrain + tiktok + google + other,
  };
}

export type Granularity = "day" | "week" | "month";

export type TimeSeriesPoint = {
  bucket: string; // ISO start date "YYYY-MM-DD"
  label: string;
  leads: number;
  reachedLeads: number;
  terminLeads: number;
  closedLeads: number;
  reachabilityRate: number | null;
  closingRate: number | null;
  avgContactAttempts: number | null;
  avgHoursToFirstContact: number | null;
  revenue: number;
  leadCosts: number;
  otherCosts: number;
  costPerLead: number | null;
  costPerTermin: number | null;
  costPerClosed: number | null;
  profitBeforeOther: number;
  profitAfterOther: number;
  marginBeforeOther: number | null;
  marginAfterOther: number | null;
};

function pickGranularity(range: DateRange): Granularity {
  const days =
    (range.to.getTime() - range.from.getTime()) / (24 * 3600 * 1000);
  if (days <= 14) return "day";
  if (days <= 92) return "week";
  return "month";
}

function bucketStartFor(d: Date, g: Granularity): Date {
  if (g === "day") return startOfDay(d);
  if (g === "week") return startOfWeek(d, { weekStartsOn: 1 });
  return startOfMonth(d);
}

function generateBucketStarts(range: DateRange, g: Granularity): Date[] {
  const interval = { start: range.from, end: range.to };
  if (g === "day") return eachDayOfInterval(interval);
  if (g === "week")
    return eachWeekOfInterval(interval, { weekStartsOn: 1 });
  return eachMonthOfInterval(interval);
}

function formatBucketLabel(d: Date, g: Granularity): string {
  if (g === "day") return format(d, "dd.MM.", { locale: de });
  if (g === "week") return `KW ${format(d, "II", { locale: de })}`;
  return format(d, "MMM yy", { locale: de });
}

export async function computeTimeSeries(params: {
  range: DateRange;
  customerId: string | null;
  product: string | null;
}): Promise<{ points: TimeSeriesPoint[]; granularity: Granularity }> {
  const { range, customerId, product } = params;
  const granularity = pickGranularity(range);

  const customerClause = customerId ? { customerId } : {};
  const productLeadClause = product ? { source: product } : {};
  const productRevenueClause = product
    ? { lead: { is: { source: product } } }
    : {};
  const productCostClause = product ? { product } : {};

  const [leads, revenues, allLeadCosts, allOtherCosts] = await Promise.all([
    prisma.lead.findMany({
      where: {
        // Testleads zählen nirgends (lib/testlead.ts)
        isTest: false,
        ...customerClause,
        ...productLeadClause,
        createdAt: { gte: range.from, lte: range.to },
      },
      select: {
        id: true,
        createdAt: true,
        firstContactAt: true,
        closedAt: true,
        reached: true,
        contactAttempts: true,
        status: true,
      },
    }),
    prisma.revenue.findMany({
      where: {
        ...customerClause,
        ...productRevenueClause,
        cancelled: false,
        occurredAt: { gte: range.from, lte: range.to },
      },
      select: { amount: true, occurredAt: true },
    }),
    prisma.cost.findMany({
      where: {
        ...productCostClause,
        kind: "LEAD",
        occurredAt: { gte: range.from, lte: range.to },
      },
      select: {
        customerId: true,
        product: true,
        amount: true,
        occurredAt: true,
      },
    }),
    // OTHER-Kosten nur wenn kein Produkt-Filter aktiv ist (OTHER ist nicht
    // produktspezifisch). Bei Customer-Filter ebenfalls bewusst gefiltert.
    product
      ? Promise.resolve([] as { amount: unknown; occurredAt: Date }[])
      : prisma.cost.findMany({
          where: {
            ...customerClause,
            kind: "OTHER",
            occurredAt: { gte: range.from, lte: range.to },
          },
          select: { amount: true, occurredAt: true },
        }),
  ]);

  // Buckets initialisieren — pro Bucket halten wir Hilfssummen für
  // anschließende Mittelwert-Berechnungen.
  type Accumulator = {
    point: TimeSeriesPoint;
    contactSum: number;
    hoursList: number[];
  };

  const acc = new Map<string, Accumulator>();
  for (const start of generateBucketStarts(range, granularity)) {
    const key = format(start, "yyyy-MM-dd");
    acc.set(key, {
      point: {
        bucket: key,
        label: formatBucketLabel(start, granularity),
        leads: 0,
        reachedLeads: 0,
        terminLeads: 0,
        closedLeads: 0,
        reachabilityRate: null,
        closingRate: null,
        avgContactAttempts: null,
        avgHoursToFirstContact: null,
        revenue: 0,
        leadCosts: 0,
        otherCosts: 0,
        costPerLead: null,
        costPerTermin: null,
        costPerClosed: null,
        profitBeforeOther: 0,
        profitAfterOther: 0,
        marginBeforeOther: null,
        marginAfterOther: null,
      },
      contactSum: 0,
      hoursList: [],
    });
  }

  function bucketFor(date: Date): Accumulator | undefined {
    const start = bucketStartFor(date, granularity);
    return acc.get(format(start, "yyyy-MM-dd"));
  }

  const tsEngagement = await loadEngagement(leads.map((l) => l.id));
  for (const l of leads) {
    const b = bucketFor(l.createdAt);
    if (!b) continue;
    b.point.leads += 1;
    if (isReachedLead(l, tsEngagement)) b.point.reachedLeads += 1;
    if (isTerminLead(l, tsEngagement)) b.point.terminLeads += 1;
    if (l.closedAt != null) b.point.closedLeads += 1;
    b.contactSum += l.contactAttempts;
    if (l.firstContactAt) {
      b.hoursList.push(
        (l.firstContactAt.getTime() - l.createdAt.getTime()) / 1000 / 3600,
      );
    }
  }
  for (const r of revenues) {
    const b = bucketFor(r.occurredAt);
    if (b) b.point.revenue += decToNumber(r.amount);
  }
  {
    const keys = Array.from(acc.keys()).sort();
    const retainer = await retainerRevenueForBuckets(keys, range.to, customerId, product);
    keys.forEach((k, i) => {
      const b = acc.get(k);
      if (b) b.point.revenue += retainer[i] ?? 0;
    });
  }

  // LEAD-Kosten landen direkt am occurredAt (Meta-Sync schreibt tägliche
  // Zeilen). Globale Meta-Kosten ohne Kundenbezug werden bei aktivem Kunden-
  // Filter per Lead-Anteil im jeweiligen Monat anteilig zugerechnet.
  const directCosts = customerId
    ? allLeadCosts.filter((c) => c.customerId === customerId)
    : allLeadCosts.filter((c) => c.customerId != null);
  const globalCosts = allLeadCosts.filter(
    (c) => c.customerId == null && c.product != null,
  );

  for (const c of directCosts) {
    const b = bucketFor(c.occurredAt);
    if (b) b.point.leadCosts += decToNumber(c.amount);
  }

  if (globalCosts.length > 0) {
    let customerShare: Map<string, number> | null = null;
    if (customerId) {
      const costMonthKeys = globalCosts.map((c) => monthKey(c.occurredAt));
      const minKey = costMonthKeys.reduce((a, b) => (a < b ? a : b));
      const maxKey = costMonthKeys.reduce((a, b) => (a > b ? a : b));
      const usedProducts = Array.from(
        new Set(
          globalCosts
            .map((c) => c.product)
            .filter((p): p is string => p !== null),
        ),
      );
      const leadsForShare = await prisma.lead.findMany({
        where: {
          // Testleads zählen nirgends (lib/testlead.ts)
          isTest: false,
          source: { in: usedProducts },
          createdAt: {
            gte: parseMonthStart(minKey),
            lte: parseMonthEnd(maxKey),
          },
        },
        select: { source: true, customerId: true, createdAt: true },
      });
      const buckets = new Map<
        string,
        { total: number; forCustomer: number }
      >();
      for (const l of leadsForShare) {
        if (!l.source) continue;
        const key = `${monthKey(l.createdAt)}|${l.source}`;
        const s = buckets.get(key) ?? { total: 0, forCustomer: 0 };
        s.total += 1;
        if (l.customerId === customerId) s.forCustomer += 1;
        buckets.set(key, s);
      }
      customerShare = new Map();
      for (const [k, v] of buckets) {
        customerShare.set(k, v.total > 0 ? v.forCustomer / v.total : 0);
      }
    }

    for (const c of globalCosts) {
      let amount = decToNumber(c.amount);
      if (customerShare) {
        const share =
          customerShare.get(`${monthKey(c.occurredAt)}|${c.product}`) ?? 0;
        amount *= share;
      }
      if (amount === 0) continue;
      const b = bucketFor(c.occurredAt);
      if (b) b.point.leadCosts += amount;
    }
  }

  // OTHER-Kosten ebenfalls über die Tage des Monats verteilen — analog Meta.
  for (const c of allOtherCosts) {
    const amount = decToNumber(c.amount);
    if (amount === 0) continue;
    const monthStart = startOfMonth(c.occurredAt);
    const monthEnd = endOfMonth(c.occurredAt);
    const daysInMonth =
      Math.round(
        (monthEnd.getTime() - monthStart.getTime()) / (24 * 3600 * 1000),
      ) + 1;
    const perDay = amount / daysInMonth;
    const effectiveStart =
      monthStart.getTime() > range.from.getTime() ? monthStart : range.from;
    const effectiveEnd =
      monthEnd.getTime() < range.to.getTime() ? monthEnd : range.to;
    for (
      let day = startOfDay(effectiveStart);
      day.getTime() <= effectiveEnd.getTime();
      day = addDays(day, 1)
    ) {
      const b = bucketFor(day);
      if (b) b.point.otherCosts += perDay;
    }
  }

  for (const a of acc.values()) {
    const p = a.point;
    p.reachabilityRate = p.leads > 0 ? p.reachedLeads / p.leads : null;
    p.closingRate = p.leads > 0 ? p.closedLeads / p.leads : null;
    p.avgContactAttempts = p.leads > 0 ? a.contactSum / p.leads : null;
    p.avgHoursToFirstContact =
      a.hoursList.length > 0
        ? a.hoursList.reduce((x, y) => x + y, 0) / a.hoursList.length
        : null;
    p.costPerLead = p.leads > 0 ? p.leadCosts / p.leads : null;
    p.costPerTermin =
      p.terminLeads > 0 ? p.leadCosts / p.terminLeads : null;
    p.costPerClosed =
      p.closedLeads > 0 ? p.leadCosts / p.closedLeads : null;
    p.profitBeforeOther = p.revenue - p.leadCosts;
    p.profitAfterOther = p.revenue - p.leadCosts - p.otherCosts;
    p.marginBeforeOther = p.revenue > 0 ? p.profitBeforeOther / p.revenue : null;
    p.marginAfterOther = p.revenue > 0 ? p.profitAfterOther / p.revenue : null;
  }

  return {
    points: Array.from(acc.values())
      .map((a) => a.point)
      .sort((x, y) => x.bucket.localeCompare(y.bucket)),
    granularity,
  };
}

// ─── P&L (Gewinn- und Verlustrechnung) ───────────────────────────────────

export type PnLRow = {
  label: string;
  current: number;
  previous: number;
};

export type PnLSection = {
  rows: PnLRow[];
  totalCurrent: number;
  totalPrevious: number;
};

export type PnL = {
  range: DateRange;
  previousRange: DateRange;
  revenue: PnLSection;
  leadCosts: PnLSection;
  // null wenn Produkt-Filter aktiv (OTHER-Kosten sind nicht produktspezifisch).
  otherCosts: PnLSection | null;
  grossProfit: { current: number; previous: number };
  grossMargin: { current: number | null; previous: number | null };
  netProfit: { current: number; previous: number };
  netMargin: { current: number | null; previous: number | null };
};

function parseVendorFromNote(note: string | null | undefined): string {
  if (!note) return "Unbekannt";
  // Format aus airtable.ts: "Vendor (Kosten Mai 25)"
  const match = /^(.+?)\s*\(.*\)\s*$/.exec(note);
  return (match ? match[1] : note).trim() || "Unbekannt";
}

async function fetchOtherByVendor(params: {
  range: DateRange;
  customerId: string | null;
}): Promise<{ vendor: string; amount: number }[]> {
  const { range, customerId } = params;
  const customerClause = customerId ? { customerId } : {};

  const costs = await prisma.cost.findMany({
    where: {
      ...customerClause,
      kind: "OTHER",
      occurredAt: { gte: range.from, lte: range.to },
    },
    select: { amount: true, note: true },
  });

  // Vendor-Aggregat case-insensitive + getrimmt — sonst werden „Zapier"
  // und „Zapier " (Leerzeichen) bzw. „zapier" als getrennte Zeilen
  // gezählt, statt zur Summe pro Anbieter zusammenzulaufen.
  const byVendor = new Map<string, { display: string; amount: number }>();
  for (const c of costs) {
    const raw = parseVendorFromNote(c.note);
    const key = raw.toLowerCase().trim();
    const entry = byVendor.get(key) ?? { display: raw.trim(), amount: 0 };
    entry.amount += decToNumber(c.amount);
    byVendor.set(key, entry);
  }

  return Array.from(byVendor.values())
    .map(({ display, amount }) => ({ vendor: display, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export async function computePnL(params: {
  range: DateRange;
  customerId: string | null;
  product: string | null;
}): Promise<PnL> {
  const { range, customerId, product } = params;
  const prev = previousRange(range);

  // Produkt-Breakdown für beide Perioden parallel.
  const [curProducts, prevProducts] = await Promise.all([
    computeProductBreakdown({ range, customerId }),
    computeProductBreakdown({ range: prev, customerId }),
  ]);

  const filterByProduct = (rows: ProductKpiRow[]) =>
    product ? rows.filter((r) => r.product === product) : rows;

  const curRows = filterByProduct(curProducts);
  const prevRows = filterByProduct(prevProducts);

  const prevByProduct = new Map(prevRows.map((r) => [r.product, r]));
  const allProducts = Array.from(
    new Set([
      ...curRows.map((r) => r.product),
      ...prevRows.map((r) => r.product),
    ]),
  ).sort();

  const revenueRows: PnLRow[] = allProducts.map((p) => {
    const cur = curRows.find((r) => r.product === p);
    const prv = prevByProduct.get(p);
    return {
      label: p,
      current: cur?.revenue ?? 0,
      previous: prv?.revenue ?? 0,
    };
  });

  // Lead-Kosten je (Kanal × Produkt) — zusätzliche Achse, damit man z. B.
  // „Meta Wechsel" und „Outbrain Wechsel" getrennt sieht. Kanäle ohne Spend
  // in beiden Perioden werden ausgeblendet (keine Geisterzeilen).
  const channels: { key: LeadChannel; label: string }[] = [
    { key: "meta", label: "Meta" },
    { key: "outbrain", label: "Outbrain" },
    { key: "tiktok", label: "TikTok" },
    { key: "google", label: "Google" },
    { key: "other", label: "Direkt" },
  ];
  const leadCostMatrix = await Promise.all(
    allProducts.flatMap((p) =>
      channels.map(async (ch) => {
        const [cur, prv] = await Promise.all([
          computeLeadCosts({
            range,
            customerId,
            product: p,
            channel: ch.key,
          }),
          computeLeadCosts({
            range: prev,
            customerId,
            product: p,
            channel: ch.key,
          }),
        ]);
        return { product: p, channel: ch, current: cur, previous: prv };
      }),
    ),
  );

  // Nur Kanäle behalten, die irgendwo (Produkt × Periode) Spend hatten.
  const channelHasSpend = new Set<LeadChannel>();
  for (const row of leadCostMatrix) {
    if (row.current > 0 || row.previous > 0) channelHasSpend.add(row.channel.key);
  }
  const leadCostRows: PnLRow[] = leadCostMatrix
    .filter((row) => channelHasSpend.has(row.channel.key))
    .map((row) => ({
      label: `${row.channel.label} ${row.product}`,
      current: row.current,
      previous: row.previous,
    }));

  const sumCurrent = (rows: PnLRow[]) =>
    rows.reduce((acc, r) => acc + r.current, 0);
  const sumPrevious = (rows: PnLRow[]) =>
    rows.reduce((acc, r) => acc + r.previous, 0);

  const revenueTotal = sumCurrent(revenueRows);
  const revenuePrev = sumPrevious(revenueRows);
  const leadCostsTotal = sumCurrent(leadCostRows);
  const leadCostsPrev = sumPrevious(leadCostRows);

  // OTHER-Kosten nur ohne Produkt-Filter — sie sind keinem Produkt zugeordnet.
  let otherCostsSection: PnLSection | null = null;
  if (!product) {
    const [curOther, prevOther] = await Promise.all([
      fetchOtherByVendor({ range, customerId }),
      fetchOtherByVendor({ range: prev, customerId }),
    ]);
    const prevByVendor = new Map(prevOther.map((r) => [r.vendor, r.amount]));
    const allVendors = Array.from(
      new Set([
        ...curOther.map((r) => r.vendor),
        ...prevOther.map((r) => r.vendor),
      ]),
    );
    const otherRows: PnLRow[] = allVendors
      .map((v) => {
        const cur = curOther.find((r) => r.vendor === v);
        return {
          label: v,
          current: cur?.amount ?? 0,
          previous: prevByVendor.get(v) ?? 0,
        };
      })
      .sort((a, b) => b.current - a.current);

    otherCostsSection = {
      rows: otherRows,
      totalCurrent: sumCurrent(otherRows),
      totalPrevious: sumPrevious(otherRows),
    };
  }

  const grossProfit = {
    current: revenueTotal - leadCostsTotal,
    previous: revenuePrev - leadCostsPrev,
  };
  const otherCur = otherCostsSection?.totalCurrent ?? 0;
  const otherPrev = otherCostsSection?.totalPrevious ?? 0;
  const netProfit = {
    current: grossProfit.current - otherCur,
    previous: grossProfit.previous - otherPrev,
  };

  return {
    range,
    previousRange: prev,
    revenue: {
      rows: revenueRows,
      totalCurrent: revenueTotal,
      totalPrevious: revenuePrev,
    },
    leadCosts: {
      rows: leadCostRows,
      totalCurrent: leadCostsTotal,
      totalPrevious: leadCostsPrev,
    },
    otherCosts: otherCostsSection,
    grossProfit,
    grossMargin: {
      current: revenueTotal > 0 ? grossProfit.current / revenueTotal : null,
      previous: revenuePrev > 0 ? grossProfit.previous / revenuePrev : null,
    },
    netProfit,
    netMargin: {
      current: revenueTotal > 0 ? netProfit.current / revenueTotal : null,
      previous: revenuePrev > 0 ? netProfit.previous / revenuePrev : null,
    },
  };
}
