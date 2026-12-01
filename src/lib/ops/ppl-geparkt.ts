// Diagnose „ppl-geparkt“ (lesend, Ole 01.12.2026): /api/ops/diagnose?q=ppl-geparkt[&produkt=PKV-Tarifoptimierung][&seit=2026-11-30]
// Geparkte Pool-Leads mit gespeichertem Grund und je aktivem Bezug, warum er den Lead nicht bekommt (Regel oder Kontingent),
// gerechnet wie die Verteilung (lib/ppl/engine.ts distribute). Keine Kontaktdaten, keine Antworten: nur PLZ-Bereich (2 Ziffern),
// Versicherer, Beitrag, Beamter, Zeitpunkte.
import { prisma } from "@/lib/prisma";
import { areaQuotas, quotaFor } from "@/lib/ppl/engine";
import { effectivePlzRanges, openAreasFor, rejectReason, type PoolLeadFacts } from "@/lib/ppl/rules";
import { poolEinwilligung } from "@/lib/ppl/einwilligung-nachweis";

export async function pplGeparkt(p: URLSearchParams) {
  const produkt = p.get("produkt") || undefined;
  const seit = p.get("seit") ? new Date(p.get("seit")!) : new Date(Date.now() - 72 * 3600_000);
  const now = new Date();
  const leads = await prisma.poolLead.findMany({
    where: { createdAt: { gte: seit }, OR: [{ status: "parked" }, { reason: { contains: "voll" } }], ...(produkt ? { productKey: produkt } : {}) },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  const out = [];
  for (const pl of leads) {
    const facts: PoolLeadFacts = {
      plz: pl.plz,
      insurer: pl.insurer,
      contribution: pl.contribution,
      civilServant: pl.civilServant,
      smsVerified: pl.smsVerified,
      score: pl.score,
      answers: Object.fromEntries(((pl.answers ?? []) as { label: string; value: string }[]).map((a) => [a.label, a.value])),
    };
    const nurPartner = !!poolEinwilligung(pl.consentData);
    const subs = await prisma.leadSubscription.findMany({
      where: { productKey: pl.productKey, active: true, customer: { dormantSince: null } },
      include: { areas: true, customer: { select: { name: true, isTest: true } } },
    });
    const bezuege = [];
    for (const sub of subs) {
      const name = sub.label ?? sub.customer.name;
      if (nurPartner && sub.customer.isTest) {
        bezuege.push({ bezug: name, ergebnis: "Testkunde (nur Partnerliste)" });
        continue;
      }
      const regel = rejectReason({ ...sub, plzRanges: effectivePlzRanges(sub.plzRanges, sub.areas) }, facts, now);
      if (regel) {
        bezuege.push({ bezug: name, ergebnis: `Regel: ${regel}` });
        continue;
      }
      const q = await quotaFor(sub, now);
      if (!q) {
        bezuege.push({ bezug: name, ergebnis: sub.period === "week" ? "kein Kontingent (keine bezahlte Bestellung diese Woche oder Tagesdeckel)" : "kein Kontingent (inaktiv/Start in Zukunft/Tagesdeckel)" });
        continue;
      }
      const areas = sub.areas.length ? await areaQuotas(sub, now) : [];
      const quota = sub.period !== "week" && !sub.goal && areas.length ? areas.reduce((n, a) => n + a.quantity, 0) : q.quota;
      const gebiet = openAreasFor(areas, facts.plz)[0] ?? null;
      bezuege.push({ bezug: name, ergebnis: quota > q.delivered ? "frei" : "voll", kontingent: quota, geliefert: q.delivered, gebiet: gebiet?.id ?? null });
    }
    out.push({
      id: pl.id,
      eingang: pl.createdAt,
      status: pl.status,
      grund: pl.reason,
      via: pl.via,
      produkt: pl.productKey,
      plzBereich: pl.plz ? `${pl.plz.slice(0, 2)}xxx` : null,
      versicherer: pl.insurer,
      beitrag: pl.contribution,
      beamter: pl.civilServant,
      bezuege,
    });
  }
  return { seit, anzahl: out.length, leads: out };
}
