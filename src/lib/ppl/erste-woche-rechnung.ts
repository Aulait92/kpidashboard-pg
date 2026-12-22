// Wartende erste Woche per Rechnung mit Überweisung abrechnen (Ole, 22.12.2026, Fälle ARAG Saado PG-2026-0190 und
// Valtureon PG-2026-0189: „warum geht das nicht glatt durch?“).
//
// Anlass: Der Kunde wählt bei der Annahme „Per Überweisung zahlen“ (lib/ueberweisung.ts richteUeberweisungEin). Das legt
// Setup-Rechnung (hier 0 €, also keine) und Abo-Zeitplan an, hinterlegt aber keine Zahlungsart. Die erste
// Wochenbestellung (LeadOrder „wartet“) wartete dann in wartendeFreigeben (lib/ppl/erste-woche.ts) ewig auf eine
// Zahlungsart („Zahlungsart fehlt“), es entstand keine Rechnung.
//
// Automatisch: Hat der Zahler Überweisung gewählt ({@link ueberweisungGewaehlt}: angenommenes Angebot mit zahlweise
// „ueberweisung“ oder Customer.zahltPerUeberweisung) und keine Zahlungsart, rechnet wartendeFreigeben die erste Woche
// hierüber ab, sobald die Registerprüfung erledigt ist (Kindersparplan sofort). Auslöser wie bisher: Anlage der ersten
// Woche (Onboarding nach der Überweisungswahl), Registerprüfung im Admin, Cron; dazu richteUeberweisungEin selbst.
// Rückfall im Admin: Pay-per-Lead → Bezug → Bestellungen → „Per Rechnung abrechnen“ (mit Bestätigung).
//
// Rechnung: wie die Abbuchung (chargeNow: gleiche Positionen, Steuer nach lib/ppl/steuer.ts, Pflichthinweis steuerfrei,
// Bankverbindung im Rechnungsfuß), aber collection_method send_invoice mit Zahlungsziel (Angebot bzw. Kunde, Standard 14
// Tage), ohne Einzug, Bezahlseite nur mit Karte. Bestellung danach auf „ueberweisung“ mit stripeInvoiceId, Nummer,
// Bezahlseite und Betrag; ab da der vorhandene Ablauf aus lib/ppl/zahlung-alternativ.ts (Admin „Überweisung
// eingegangen“ → paid_out_of_band → bezahlt; Webhook invoice.paid bei Kartenzahlung). Die Mail mit Bankverbindung
// (PG_BANK_*) geht von uns an die Inhaber des Zahlerkontos; Stripe verschickt nichts.
//
// Regeln: Versicherungssparten (steuerfrei für geprüfte Vermittler) erst nach der Registerprüfung, sonst stimmt die
// Umsatzsteuer nicht. Kindersparplan immer ohne Prüfung (auch ältere Bestellungen: eine Rechnung ist keine stille
// Abbuchung). Bestellkonto: Rechnung, Steuer und Zahlungsziel beim Zahler (Hauptkunde), wie placeOrder.
// Idempotent: Die Bestellung wird vor dem Stripe-Aufruf beansprucht (wartet → ueberweisung); ein zweiter Aufruf
// (Doppelklick, Cron, Registerprüfung) findet sie nicht mehr im Stand „wartet“. Stripe-Aufrufe mit festem
// Idempotenzschlüssel je Bestellung.
// Lieferung: erst nach Zahlungseingang (die Verteilung beliefert nur „paid“/„processing“, lib/ppl/engine.ts).

import { prisma } from "@/lib/prisma";
import { audit, type AuditActor } from "@/lib/audit";
import { reportError } from "@/lib/monitoring";
import { fmtWeek, weekRange } from "@/lib/ppl/periods";
import { bestellBetrag, bezugSteuer, effektiveSteuer, isKindersparplan } from "@/lib/ppl/steuer";
import { ZAHLER_SELECT, zahlerVon } from "@/lib/ppl/bestellkonto";
import { bankVerbindung, type BankVerbindung } from "@/lib/ppl/zahlung-alternativ";
import { parseZahlungsziel } from "@/lib/mahnwesen";
import * as billing from "@/lib/billing";
import type { CustomerMailOpts } from "@/lib/email";

// ─── Reine Helfer ─────────────────────────────────────────────────────────

export const ERST_REGISTER_PRUEFEN = "Erst Registernummer prüfen";

/**
 * Darf diese Bestellung per Rechnung abgerechnet werden? Nur im Stand „wartet“; Versicherungssparten (Kennzeichen
 * steuerfrei) erst, wenn der Zahler im Register geprüft ist (vermittlerGeprueftAt); Kindersparplan und andere
 * steuerpflichtige Produkte ohne Prüfung (dort sind es immer 19 %).
 */
export function perRechnungMoeglich(o: {
  status: string;
  productKey: string;
  steuer?: string | null;
  zahlerGeprueftAt?: Date | string | null;
}): { ok: true } | { ok: false; grund: string } {
  if (o.status !== "wartet") return { ok: false, grund: `Bestellung steht auf „${o.status}“.` };
  if (isKindersparplan(o.productKey)) return { ok: true };
  if (bezugSteuer({ productKey: o.productKey, steuer: o.steuer }) === "steuerfrei_4_11" && !o.zahlerGeprueftAt) return { ok: false, grund: ERST_REGISTER_PRUEFEN };
  return { ok: true };
}

/** Woche, für die abgerechnet wird: vergangene Startwoche rückt auf die laufende (am Wochenende die nächste) vor. */
export function rechnungsWoche(periodStart: Date, now: Date): { start: Date; end: Date; verschoben: boolean } {
  const wd = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short" }).format(now);
  const target = weekRange(now, wd === "Sat" || wd === "Sun" ? 1 : 0);
  if (periodStart.getTime() >= target.start.getTime()) return { start: periodStart, end: weekRange(periodStart).end, verschoben: false };
  return { ...target, verschoben: true };
}

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

/** E-Mail an den Kunden: Rechnung mit Zahlungsziel und Bankverbindung (rein, ohne Empfänger; Sie-Form). */
export function rechnungsMail(o: {
  greeting: string;
  quantity: number;
  periodStart: Date;
  rechnungsNr: string;
  betrag: number;
  tage: number;
  bank: BankVerbindung;
  rechnungUrl: string | null;
  appUrl: string;
}): Omit<CustomerMailOpts, "to"> {
  const b = o.bank;
  return {
    subject: `Ihre Rechnung ${o.rechnungsNr} für ${o.quantity} Leads`,
    greeting: o.greeting,
    paragraphs: [
      `vielen Dank für Ihre Bestellung von ${o.quantity} Leads (Woche ${fmtWeek(o.periodStart)}). Ihre Rechnung ${o.rechnungsNr} über ${eur(o.betrag)} ist zahlbar innerhalb von ${o.tage} Tagen per Überweisung.`,
      "Bitte überweisen Sie den Betrag auf dieses Konto und geben Sie als Verwendungszweck die Rechnungsnummer an:",
      `Sobald Ihre Überweisung da ist, startet die Lieferung. Rechnung und Bankverbindung finden Sie auch in der App unter Leads bestellen: ${o.appUrl}/buyer/bestellen`,
    ],
    list: [`Empfänger: ${b.inhaber}`, `IBAN: ${b.iban}`, ...(b.bic ? [`BIC: ${b.bic}`] : []), ...(b.bank ? [`Bank: ${b.bank}`] : []), `Betrag: ${eur(o.betrag)}`, `Verwendungszweck: ${o.rechnungsNr}`],
    ...(o.rechnungUrl ? { button: { label: "Rechnung ansehen", url: o.rechnungUrl } } : {}),
  };
}

// ─── Server ──────────────────────────────────────────────────────────────

/**
 * Hat der Zahler Überweisung gewählt? Angenommenes Angebot mit zahlweise „ueberweisung“ (Zahlungsziel aus dem Angebot)
 * oder Customer.zahltPerUeberweisung (Zahlungsziel am Kunden). null = nein.
 */
export async function ueberweisungGewaehlt(zahler: {
  id: string;
  stripeCustomerId?: string | null;
  zahltPerUeberweisung?: boolean | null;
  bankTransferDays?: number | null;
}): Promise<{ tage: number; angebot: string | null } | null> {
  const offer = await prisma.offer.findFirst({
    where: {
      status: "accepted",
      zahlweise: "ueberweisung",
      OR: [{ salesContact: { customerId: zahler.id } }, ...(zahler.stripeCustomerId ? [{ stripeCustomerId: zahler.stripeCustomerId }] : [])],
    },
    orderBy: { createdAt: "desc" },
    select: { number: true, bankTransferDays: true },
  });
  if (offer) return { tage: parseZahlungsziel(offer.bankTransferDays), angebot: offer.number };
  if (zahler.zahltPerUeberweisung) return { tage: parseZahlungsziel(zahler.bankTransferDays), angebot: null };
  return null;
}

const ZAHLER = {
  ...ZAHLER_SELECT,
  bankTransferDays: true,
  salesContact: { select: { id: true, name: true } },
  users: { where: { role: "BUYER", teamRole: "owner" }, select: { email: true } },
} as const;

export type PerRechnungResult = { ok: true; erstellt: boolean; hinweis?: string } | { ok: false; error: string };

/**
 * Wartende Bestellung per Rechnung mit Überweisung abrechnen (siehe Kopf). Idempotent: Steht die Bestellung schon auf
 * „ueberweisung“, passiert nichts (erstellt: false). `tage` = Zahlungsziel (Standard: am Zahler, sonst 14).
 */
export async function wartendePerRechnung(orderId: string, actor?: AuditActor, now = new Date(), opts: { tage?: number } = {}): Promise<PerRechnungResult> {
  const order = await prisma.leadOrder.findUnique({
    where: { id: orderId },
    include: {
      subscription: {
        select: {
          id: true,
          active: true,
          period: true,
          productKey: true,
          label: true,
          price: true,
          steuer: true,
          customerId: true,
          customer: { select: { ...ZAHLER, bestelltUeber: { select: ZAHLER } } },
        },
      },
    },
  });
  if (!order) return { ok: false, error: "Bestellung nicht gefunden." };
  // Doppelklick, Cron oder schon erledigt
  if (order.status === "ueberweisung") return { ok: true, erstellt: false, hinweis: "Die Rechnung ist schon erstellt." };
  const sub = order.subscription;
  const zahler = zahlerVon(sub.customer);
  const regel = perRechnungMoeglich({ status: order.status, productKey: sub.productKey, steuer: sub.steuer, zahlerGeprueftAt: zahler.vermittlerGeprueftAt });
  if (!regel.ok) return { ok: false, error: regel.grund };
  if (!sub.active || sub.period !== "week") return { ok: false, error: "Bezug ist pausiert oder hat keine Wochenbestellung." };
  const bank = bankVerbindung();
  if (!bank) return { ok: false, error: "Unsere Bankverbindung fehlt (PG_BANK_IBAN), ohne sie keine Rechnung per Überweisung." };
  if (!billing.billingEnabled() || !billing.stripeClient()) return { ok: false, error: "Stripe ist nicht eingerichtet." };

  const woche = rechnungsWoche(order.periodStart, now);
  if (woche.verschoben) {
    const clash = await prisma.leadOrder.findUnique({ where: { subscriptionId_periodStart: { subscriptionId: sub.id, periodStart: woche.start } } });
    if (clash && clash.id !== order.id) return { ok: false, error: `Für ${fmtWeek(woche.start)} gibt es schon eine Bestellung (${clash.status}). Bitte die wartende Bestellung prüfen.` };
  }

  // Beanspruchen: Doppelklick, zweiter Admin oder Cron legen nichts doppelt an (wartendeFreigeben nimmt nur „wartet“)
  const claimed = await prisma.leadOrder.updateMany({
    where: { id: order.id, status: "wartet" },
    data: { status: "ueberweisung", periodStart: woche.start, periodEnd: woche.end },
  });
  if (claimed.count !== 1) return { ok: true, erstellt: false, hinweis: "Die Rechnung wird schon erstellt." };

  const tage = parseZahlungsziel(opts.tage ?? zahler.bankTransferDays);
  const fuer = zahler.id !== sub.customerId ? ` für ${sub.customer.name}` : "";
  let rechnung: Awaited<ReturnType<typeof billing.chargeNow>>;
  let betrag: ReturnType<typeof bestellBetrag>;
  try {
    const stripeCustomerId = zahler.stripeCustomerId ?? (await billing.ensureStripeCustomerFor(zahler.id));
    const { openCredits } = await import("@/lib/ppl/storno");
    const credits = await openCredits(sub.id);
    const price = Number(sub.price);
    const { steuer } = effektiveSteuer(sub, zahler);
    // Wie placeOrder (lib/ppl/orders.ts): gleiche Positionen, Texte und Steuer
    const label = `${order.quantity} Leads ${sub.label ?? sub.productKey}${fuer}, Woche ${fmtWeek(woche.start)}`;
    betrag = bestellBetrag({ price, quantity: order.quantity, credit: credits.amount, steuer, label: `${label} à ${eur(price)}`, creditLabel: `Gutschrift aus ${credits.leadIds.length} Storno(s)` });
    if (!(betrag.brutto > 0)) throw new Error("Rechnungsbetrag ist 0 €");
    rechnung = await billing.chargeNow({
      stripeCustomerId,
      lines: betrag.lines,
      description: label,
      idempotencyKey: `ppl-rechnung-${order.id}`,
      metadata: { kind: "ppl_order", order_id: order.id, customer_id: sub.customerId, zahlweise: "ueberweisung", ...(fuer ? { zahler_id: zahler.id } : {}) },
      steuer,
      rechnung: { tage },
    });
    if (Math.abs(rechnung.totalEur - betrag.brutto) > 0.004) {
      reportError(new Error(`Rechnung erste Woche: Stripe ${rechnung.totalEur} € statt berechnet ${betrag.brutto} €`), "ppl-rechnung-betrag", { order: order.id });
    }
    await prisma.leadOrder.update({
      where: { id: order.id },
      data: {
        stripeInvoiceId: rechnung.invoiceId,
        invoiceNumber: rechnung.number ?? null,
        invoiceUrl: rechnung.hostedUrl ?? null,
        invoiceTotal: rechnung.totalEur,
        amount: betrag.netto,
        steuer,
        zahlungHinweisAt: null,
      },
    });
  } catch (err) {
    reportError(err, "ppl-rechnung", { order: order.id });
    // Zurück auf „wartet“ (nur ohne angehängte Rechnung), damit es erneut versucht werden kann
    await prisma.leadOrder
      .updateMany({ where: { id: order.id, status: "ueberweisung", stripeInvoiceId: null }, data: { status: "wartet", periodStart: order.periodStart, periodEnd: order.periodEnd } })
      .catch((e) => reportError(e, "ppl-rechnung-zurueck", { order: order.id }));
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Rechnung konnte nicht erstellt werden (${msg}). Die Bestellung wartet weiter, bitte erneut versuchen.` };
  }

  await audit("ppl.order.rechnung", {
    entity: "LeadOrder",
    entityId: order.id,
    customerId: sub.customerId,
    actor,
    details: {
      rechnung: rechnung.number ?? rechnung.invoiceId,
      netto: betrag.netto,
      brutto: betrag.brutto,
      steuer: betrag.steuer,
      zahlungsziel: tage,
      woche: woche.start.toISOString().slice(0, 10),
      ...(woche.verschoben ? { wocheVorher: order.periodStart.toISOString().slice(0, 10) } : {}),
      ...(fuer ? { zahler: zahler.id } : {}),
    },
  });

  // Mail mit Rechnung und Bankverbindung an die Inhaber des Zahlerkontos
  let hinweis: string | undefined;
  const to = zahler.users.map((u) => u.email).filter(Boolean);
  const nachsenden = "Rechnung erstellt, Mail an den Kunden ging nicht raus. Bitte aus Stripe senden.";
  if (!rechnung.number) hinweis = nachsenden;
  else if (!to.length) hinweis = "Rechnung erstellt, aber kein Inhaber-Login mit E-Mail. Bitte aus Stripe senden.";
  else {
    try {
      const { getAppUrl, sendCustomerMail } = await import("@/lib/email");
      const { customerGreeting } = await import("@/lib/offer-links");
      const greeting = await customerGreeting({ salesContactId: zahler.salesContact?.id ?? null, contactName: zahler.salesContact?.name ?? null });
      const sent = await sendCustomerMail({
        to,
        ...rechnungsMail({ greeting, quantity: order.quantity, periodStart: woche.start, rechnungsNr: rechnung.number, betrag: rechnung.totalEur, tage, bank, rechnungUrl: rechnung.hostedUrl ?? null, appUrl: getAppUrl() }),
      });
      if (sent.ok) await prisma.leadOrder.update({ where: { id: order.id }, data: { zahlungHinweisAt: now } });
      else {
        reportError(new Error(`Rechnungsmail nicht gesendet: ${sent.error}`), "ppl-rechnung-mail", { order: order.id });
        hinweis = nachsenden;
      }
    } catch (err) {
      reportError(err, "ppl-rechnung-mail", { order: order.id });
      hinweis = nachsenden;
    }
  }

  // Ausnahme: Stripe meldet die Rechnung schon als bezahlt (Guthaben) → wie eine Zahlung behandeln
  if (rechnung.status === "paid") {
    const { orderInvoiceEvent } = await import("@/lib/ppl/orders");
    await orderInvoiceEvent(order.id, true, rechnung.invoiceId).catch((err) => reportError(err, "ppl-rechnung-bezahlt"));
  }
  return { ok: true, erstellt: true, ...(hinweis ? { hinweis } : {}) };
}
