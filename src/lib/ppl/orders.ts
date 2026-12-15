// Wochenbestellungen (Pay-per-Lead): Käufer bestellt Menge für eine Woche,
// zahlt im Voraus per Stripe (Rechnung, sofort eingezogen). Offene
// Gutschriften aus Stornos werden abgezogen. Ohne bezahlte Bestellung keine
// Lieferung. „Jede Woche wiederholen“ verlängert freitags automatisch.

import { prisma } from "@/lib/prisma";
import { audit, type AuditActor } from "@/lib/audit";
import { reportError } from "@/lib/monitoring";
import { sendToAdmins } from "@/lib/push";
import { fmtWeek, weekRange } from "@/lib/ppl/periods";
import { openCredits } from "@/lib/ppl/storno";
import { bestellBetrag, effektiveSteuer } from "@/lib/ppl/steuer";
import { ZAHLER_SELECT, zahlerVon } from "@/lib/ppl/bestellkonto";

export const MIN_ORDER = 5;
export const MAX_ORDER = 2000;

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

export type OrderResult = { ok: true; orderId: string; status: string; message: string } | { ok: false; error: string };

export async function placeOrder(opts: {
  subscriptionId: string;
  /** Woche ab heute (0 = laufende); erste Bestellung kann auch eine spätere Startwoche sein */
  weekOffset: number;
  quantity: number;
  autoRenew: boolean;
  actor?: AuditActor;
  /** Admin: Bestellung ohne Stripe als bezahlt markieren (Rechnung von Hand). */
  markPaid?: boolean;
  /**
   * Erste Woche aus dem Angebot (lib/ppl/erste-woche.ts): Bestellungen im Stand „wartet“ (Registerprüfung bzw.
   * Zahlungsart fehlt) werden nur mit freigabe abgebucht; sonst ändert placeOrder nur Menge und Wiederholung.
   */
  freigabe?: boolean;
  now?: Date;
}): Promise<OrderResult> {
  const now = opts.now ?? new Date();
  const qty = Math.round(opts.quantity);
  if (!Number.isFinite(qty) || qty < MIN_ORDER || qty > MAX_ORDER) return { ok: false, error: `Bitte zwischen ${MIN_ORDER} und ${MAX_ORDER} Leads bestellen.` };
  const sub = await prisma.leadSubscription.findUnique({
    where: { id: opts.subscriptionId },
    include: { customer: { select: { ...ZAHLER_SELECT, bestelltUeber: { select: ZAHLER_SELECT } } } },
  });
  if (!sub || !sub.active) return { ok: false, error: "Bezug nicht gefunden oder pausiert." };
  // Bestellkonto (lib/ppl/bestellkonto.ts): bestellt ein Hauptkunde für diesen Vertriebspartner, zahlt er (Stripe,
  // Rechnung) und seine Registerprüfung bestimmt die Umsatzsteuer
  const zahler = zahlerVon(sub.customer);
  if (sub.period !== "week") return { ok: false, error: "Für diesen Bezug gibt es keine Wochenbestellung." };

  const { start, end } = weekRange(now, opts.weekOffset);
  const existing = await prisma.leadOrder.findUnique({ where: { subscriptionId_periodStart: { subscriptionId: sub.id, periodStart: start } } });
  if (existing && ["paid", "processing"].includes(existing.status)) {
    if (existing.autoRenew !== opts.autoRenew) await prisma.leadOrder.update({ where: { id: existing.id }, data: { autoRenew: opts.autoRenew } });
    return { ok: false, error: `Für ${fmtWeek(start)} ist schon bestellt und bezahlt (${existing.quantity} Leads). Mehr? Bitte kurz bei uns melden.` };
  }
  // Kunde zahlt diese Woche per Überweisung (lib/ppl/zahlung-alternativ.ts): keine zweite Abbuchung daneben
  if (existing?.status === "ueberweisung" && !opts.markPaid) {
    return { ok: false, error: `Für ${fmtWeek(start)} wartet die Bestellung auf Ihre Überweisung. Bezahlen Sie lieber per Karte? Den Knopf finden Sie unter Leads bestellen.` };
  }
  if (existing?.status === "wartet" && !opts.freigabe && !opts.markPaid) {
    await prisma.leadOrder.update({ where: { id: existing.id }, data: { quantity: qty, autoRenew: opts.autoRenew } });
    return { ok: true, orderId: existing.id, status: "wartet", message: `Vorgemerkt: ${qty} Leads. Wir buchen ab und liefern, sobald Ihre Registernummer geprüft ist.` };
  }

  const price = Number(sub.price);
  const credits = await openCredits(sub.id);
  // Umsatzsteuer (Ole, 20.11.2026): steuerfrei nach § 4 Nr. 11 UStG nur mit geprüftem Vermittlerstatus, sonst 19 %
  const { steuer } = effektiveSteuer(sub, zahler);
  const fuer = zahler.id !== sub.customerId ? ` für ${sub.customer.name}` : "";
  const label = `${qty} Leads ${sub.label ?? sub.productKey}${fuer}, Woche ${fmtWeek(start)}`;
  // Einzige Rechenstelle für Anzeige und Abbuchung (lib/ppl/steuer.ts)
  const betrag = bestellBetrag({
    price,
    quantity: qty,
    credit: credits.amount,
    steuer,
    label: `${label} à ${eur(price)}`,
    creditLabel: `Gutschrift aus ${credits.leadIds.length} Storno(s)`,
  });
  const credit = betrag.gutschrift;
  // amount bleibt netto (wie bisher); brutto ergibt sich aus steuer
  const amount = betrag.netto;

  // Neue Abbuchung für eine fehlgeschlagene Bestellung (z. B. „Erneut abbuchen“): alte offene Rechnung stornieren,
  // damit sie nicht zusätzlich per Karte oder Überweisung bezahlt wird
  if (existing?.stripeInvoiceId && ["failed", "ueberweisung", "open"].includes(existing.status)) {
    const { stripeClient } = await import("@/lib/billing");
    const stripe = stripeClient();
    if (stripe) {
      await stripe.invoices
        .retrieve(existing.stripeInvoiceId)
        .then((inv) => (inv.status === "open" ? stripe.invoices.voidInvoice(inv.id!) : null))
        .catch((err) => reportError(err, "ppl-order-void", { order: existing.id }));
    }
  }
  const neu = { status: "open", stripeInvoiceId: null, invoiceNumber: null, invoiceUrl: null, invoiceTotal: null, zahlungHinweisAt: null };
  const order = existing
    ? await prisma.leadOrder.update({ where: { id: existing.id }, data: { quantity: qty, amount, steuer, autoRenew: opts.autoRenew, ...neu } })
    : await prisma.leadOrder.create({
        data: { subscriptionId: sub.id, periodStart: start, periodEnd: end, quantity: qty, amount, steuer, autoRenew: opts.autoRenew, createdById: opts.actor?.id ?? null },
      });

  let status = "open";
  if (opts.markPaid) {
    status = "paid";
  } else {
    const { billingEnabled, chargeNow, hasPaymentMethod } = await import("@/lib/billing");
    if (!billingEnabled() || !(await hasPaymentMethod(zahler.stripeCustomerId))) {
      return { ok: false, error: "Bitte zuerst eine Zahlungsart hinterlegen." };
    }
    try {
      const res = await chargeNow({
        stripeCustomerId: zahler.stripeCustomerId!,
        lines: betrag.lines,
        description: label,
        idempotencyKey: `ppl-order-${order.id}-${order.updatedAt.getTime()}`,
        metadata: { kind: "ppl_order", order_id: order.id, customer_id: sub.customerId, ...(fuer ? { zahler_id: zahler.id } : {}) },
        steuer,
      });
      status = res.status;
      // Abbuchung muss der Anzeige entsprechen; Abweichung (z. B. andere Rundung in Stripe) melden, nicht blockieren
      if (Number.isFinite(res.totalEur) && Math.abs(res.totalEur - betrag.brutto) > 0.004) {
        reportError(new Error(`Lead-Bestellung: Stripe ${res.totalEur} € statt angezeigt ${betrag.brutto} €`), "ppl-order-betrag", { order: order.id });
      }
      await prisma.leadOrder.update({ where: { id: order.id }, data: { stripeInvoiceId: res.invoiceId } });
    } catch (err) {
      reportError(err, "ppl-order-charge", { order: order.id });
      status = "failed";
    }
  }
  await prisma.leadOrder.update({ where: { id: order.id }, data: { status } });
  if (credit > 0 && status !== "failed") {
    await prisma.lead.updateMany({ where: { id: { in: credits.leadIds } }, data: { creditedAt: now } });
  }
  await audit("ppl.order", { entity: "LeadOrder", entityId: order.id, customerId: sub.customerId, actor: opts.actor, details: { qty, amount, steuer, brutto: betrag.brutto, week: start.toISOString().slice(0, 10), status, ...(fuer ? { zahler: zahler.id } : {}) } });
  if (["paid", "processing"].includes(status) && start <= now) {
    const { redistributeParked } = await import("@/lib/ppl/engine");
    await redistributeParked(sub.productKey, now).catch((err) => reportError(err, "ppl-redistribute"));
  }
  if (status === "failed") {
    // Karte oder Überweisung anbieten (Seite „Leads bestellen“ und einmal per E-Mail)
    const { zahlungFehlgeschlagen } = await import("@/lib/ppl/zahlung-alternativ");
    const r = await zahlungFehlgeschlagen(order.id, { now }).catch((err) => {
      reportError(err, "ppl-zahlung-alternativ", { order: order.id });
      return null;
    });
    if (r) await adminHinweisFehlschlag(order.id, r.mail);
    return { ok: false, error: "Die Abbuchung hat nicht geklappt. Bitte bezahlen Sie per Karte oder Überweisung, die Wege stehen jetzt bei Ihrer Bestellung." };
  }
  return {
    ok: true,
    orderId: order.id,
    status,
    message:
      status === "paid"
        ? `Bestellt und bezahlt: ${qty} Leads für ${fmtWeek(start)}.`
        : `Bestellt: ${qty} Leads für ${fmtWeek(start)}. Die Lastschrift läuft, die Lieferung startet ${start <= now ? "sofort" : "pünktlich"}.`,
  };
}

/** Push an Admins: Lead-Bestellung nicht bezahlt (mit dem, was der Kunde bekommen hat). */
async function adminHinweisFehlschlag(orderId: string, mail: boolean) {
  const order = await prisma.leadOrder.findUnique({ where: { id: orderId }, include: { subscription: { select: { customer: { select: { name: true } } } } } });
  if (!order) return;
  const angebot = mail
    ? " Kunde hat per E-Mail und unter Leads bestellen Karte und Überweisung als Alternative bekommen."
    : order.invoiceUrl
      ? " Karte und Überweisung stehen dem Kunden unter Leads bestellen offen."
      : "";
  await sendToAdmins({
    title: `⚠️ Lead-Bestellung nicht bezahlt: ${order.subscription.customer.name}`,
    body: `${order.quantity} Leads, ${fmtWeek(order.periodStart)}, Lieferung gestoppt.${angebot}`,
    url: `/admin/neu/leads/ppl/bezug/${order.subscriptionId}`,
    tag: `ppl-order-failed:${order.id}`,
  }).catch(() => {});
}

/**
 * Stripe-Rückmeldung zu einer Bestellrechnung (Webhook invoice.paid bzw. invoice.payment_failed). Bezahlt gilt
 * immer, auch nach Fehlschlag oder während der Kunde per Überweisung zahlen wollte (z. B. doch per Karte über die
 * Bezahlseite). Ein Fehlschlag überschreibt weder „bezahlt“ noch „Überweisung ausstehend“.
 */
export async function orderInvoiceEvent(orderId: string, paid: boolean, invoiceId?: string | null) {
  const order = await prisma.leadOrder.findUnique({ where: { id: orderId }, include: { subscription: { select: { productKey: true, price: true } } } });
  if (!order) return;
  // Rechnung einer früheren Abbuchung (inzwischen ersetzt): ignorieren
  if (invoiceId && order.stripeInvoiceId && order.stripeInvoiceId !== invoiceId) return;
  if (paid) {
    if (order.status === "paid") return;
    await prisma.leadOrder.update({ where: { id: order.id }, data: { status: "paid" } });
    // Lieferung über mehrere Wochen (Angebot, Ole 14.12.2026): jetzt in Wochenbestellungen aufteilen
    if (order.lieferWochen && order.lieferWochen > 1) {
      const { inWochenVerteilen } = await import("@/lib/ppl/bestellung-aufteilen");
      await inWochenVerteilen(order.id).catch((err) => reportError(err, "ppl-in-wochen"));
    }
    if (["failed", "ueberweisung"].includes(order.status)) {
      const { gutschriftenNachZahlung } = await import("@/lib/ppl/zahlung-alternativ");
      await gutschriftenNachZahlung(order, Number(order.subscription.price)).catch((err) => reportError(err, "ppl-order-gutschrift"));
    }
    const { redistributeParked } = await import("@/lib/ppl/engine");
    await redistributeParked(order.subscription.productKey).catch(() => {});
    return;
  }
  if (!["open", "processing", "failed"].includes(order.status)) return;
  if (order.status !== "failed") await prisma.leadOrder.update({ where: { id: order.id }, data: { status: "failed" } });
  const { zahlungFehlgeschlagen } = await import("@/lib/ppl/zahlung-alternativ");
  const r = await zahlungFehlgeschlagen(order.id, { invoiceId }).catch((err) => {
    reportError(err, "ppl-zahlung-alternativ", { order: order.id });
    return { mail: false };
  });
  await adminHinweisFehlschlag(order.id, r.mail);
}

/**
 * Freitags ab 10 Uhr: Bestellungen mit „jede Woche wiederholen“ für die
 * Folgewoche gleich anlegen und einziehen. Idempotent (eine Bestellung je Woche).
 */
export async function renewOrders(now = new Date()): Promise<{ renewed: number; failed: number }> {
  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const wd = berlin.find((p) => p.type === "weekday")?.value;
  const hour = Number(berlin.find((p) => p.type === "hour")?.value);
  if (!(wd === "Fri" && hour >= 10) && wd !== "Sat" && wd !== "Sun") return { renewed: 0, failed: 0 };
  const { start } = weekRange(now);
  const next = weekRange(now, 1).start;
  const current = await prisma.leadOrder.findMany({
    where: { periodStart: start, autoRenew: true, status: { in: ["paid", "processing"] }, subscription: { active: true, period: "week", orders: { none: { periodStart: next } }, customer: { dormantSince: null } } },
    include: { subscription: { select: { id: true, customerId: true } } },
  });
  let renewed = 0;
  let failed = 0;
  for (const o of current) {
    const r = await placeOrder({ subscriptionId: o.subscriptionId, weekOffset: 1, quantity: o.quantity, autoRenew: true, actor: { role: "system" }, now });
    if (r.ok) renewed++;
    else {
      failed++;
      await sendToAdmins({ title: "⚠️ Wochenbestellung nicht verlängert", body: r.error, url: "/admin/neu/leads/ppl" }).catch(() => {});
    }
  }
  return { renewed, failed };
}
