// Bestellung aufteilen (Ole, 14.12.2026, Fall Huber: 30 bezahlte Leads, 10 diese Woche, 20 ab der Woche vom 04.01.):
// Menge und Betrag der Bestellung werden geteilt, der Rest wird eine eigene bezahlte Bestellung in der Zielwoche.
// Keine neue Rechnung, die Summe bleibt gleich. Geliefertes zählt weiter zur ursprünglichen Bestellung.

import { prisma } from "@/lib/prisma";
import { audit, type AuditActor } from "@/lib/audit";
import { weekRange } from "@/lib/ppl/periods";

export type AufteilenErgebnis = { ok: true; neuId: string } | { ok: false; error: string };

/** Betrag anteilig (rein), auf Cent gerundet; der Rest bekommt die Differenz, damit die Summe gleich bleibt. */
export function betragTeilen(betrag: number, gesamt: number, jetzt: number): [number, number] {
  const a = Math.round(((betrag * jetzt) / gesamt) * 100) / 100;
  return [a, Math.round((betrag - a) * 100) / 100];
}

export async function bestellungAufteilen(orderId: string, jetzt: number, abDatum: Date, actor: AuditActor): Promise<AufteilenErgebnis> {
  const o = await prisma.leadOrder.findUnique({ where: { id: orderId } });
  if (!o) return { ok: false, error: "Bestellung nicht gefunden." };
  if (!["paid", "processing"].includes(o.status)) return { ok: false, error: "Nur bezahlte Bestellungen lassen sich aufteilen." };
  if (!Number.isInteger(jetzt) || jetzt < 1 || jetzt >= o.quantity) return { ok: false, error: `Menge jetzt zwischen 1 und ${o.quantity - 1}.` };
  const geliefert = await prisma.lead.count({ where: { orderId: o.id, isTest: false } });
  if (jetzt < geliefert) return { ok: false, error: `Schon ${geliefert} geliefert, „jetzt“ muss mindestens ${geliefert} sein.` };
  const ziel = weekRange(abDatum);
  if (ziel.start.getTime() <= o.periodStart.getTime()) return { ok: false, error: "Die Zielwoche muss nach der Woche der Bestellung liegen." };
  const belegt = await prisma.leadOrder.findUnique({ where: { subscriptionId_periodStart: { subscriptionId: o.subscriptionId, periodStart: ziel.start } } });
  if (belegt) return { ok: false, error: "In der Zielwoche gibt es schon eine Bestellung." };
  const [a1, a2] = betragTeilen(Number(o.amount), o.quantity, jetzt);
  const rest = o.quantity - jetzt;
  const neu = await prisma.$transaction(async (tx) => {
    await tx.leadOrder.update({ where: { id: o.id }, data: { quantity: jetzt, amount: a1 } });
    return tx.leadOrder.create({
      data: {
        subscriptionId: o.subscriptionId,
        periodStart: ziel.start,
        periodEnd: ziel.end,
        quantity: rest,
        amount: a2,
        status: o.status,
        autoRenew: false,
        invoiceNumber: o.invoiceNumber,
        steuer: o.steuer,
        createdById: actor.id ?? null,
      },
      select: { id: true },
    });
  });
  await audit("ppl.order.aufgeteilt", { entity: "LeadOrder", entityId: o.id, actor, details: { jetzt, rest, ab: ziel.start.toISOString(), neu: neu.id } });
  return { ok: true, neuId: neu.id };
}

/** Mengen je Woche (rein): gleichmäßig, die ersten Wochen bekommen den Rest (57 über 4 → 15, 14, 14, 14). */
export function mengenJeWoche(gesamt: number, wochen: number): number[] {
  const n = Math.max(1, Math.min(wochen, gesamt));
  const basis = Math.floor(gesamt / n);
  const rest = gesamt - basis * n;
  return Array.from({ length: n }, (_, i) => basis + (i < rest ? 1 : 0));
}

/**
 * Bezahlte Bestellung auf mehrere Wochen verteilen (Angebot „Geliefert über X Wochen“, Ole 14.12.2026): die Bestellung
 * behält die erste Woche, jede weitere Woche bekommt eine eigene bezahlte Bestellung (Betrag anteilig, keine Rechnung).
 * Idempotent: lieferWochen wird danach gelöscht.
 */
export async function inWochenVerteilen(orderId: string, actor: AuditActor = { role: "system" }): Promise<number> {
  const o = await prisma.leadOrder.findUnique({ where: { id: orderId } });
  if (!o || !o.lieferWochen || o.lieferWochen < 2 || !["paid", "processing"].includes(o.status)) return 0;
  const mengen = mengenJeWoche(o.quantity, o.lieferWochen);
  if (mengen.length < 2) {
    await prisma.leadOrder.update({ where: { id: o.id }, data: { lieferWochen: null } });
    return 0;
  }
  const gesamt = Number(o.amount);
  const betraege = mengen.map((m) => Math.round(((gesamt * m) / o.quantity) * 100) / 100);
  betraege[0] = Math.round((gesamt - betraege.slice(1).reduce((a, b) => a + b, 0)) * 100) / 100;
  let angelegt = 0;
  await prisma.$transaction(async (tx) => {
    await tx.leadOrder.update({ where: { id: o.id }, data: { quantity: mengen[0], amount: betraege[0], lieferWochen: null } });
    for (let i = 1; i < mengen.length; i++) {
      const w = weekRange(o.periodStart, i);
      const belegt = await tx.leadOrder.findUnique({ where: { subscriptionId_periodStart: { subscriptionId: o.subscriptionId, periodStart: w.start } } });
      if (belegt) {
        // Woche schon bestellt: dort aufstocken statt doppelt
        await tx.leadOrder.update({ where: { id: belegt.id }, data: { quantity: belegt.quantity + mengen[i], amount: Number(belegt.amount) + betraege[i] } });
      } else {
        await tx.leadOrder.create({
          data: { subscriptionId: o.subscriptionId, periodStart: w.start, periodEnd: w.end, quantity: mengen[i], amount: betraege[i], status: o.status, autoRenew: false, invoiceNumber: o.invoiceNumber, steuer: o.steuer },
        });
      }
      angelegt++;
    }
  });
  await audit("ppl.order.in_wochen", { entity: "LeadOrder", entityId: o.id, actor, details: { mengen } });
  return angelegt;
}
