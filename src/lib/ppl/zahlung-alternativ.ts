// Lead-Bestellung: Abbuchung fehlgeschlagen → Karte oder Überweisung (Ole, 04.12.2026, Fall Kuhn).
//
// Stripe hat die SEPA-Lastschrift eines Kunden blockiert (outcome „blocked“, nicht an die Bank gesendet); die Sperre
// lässt sich nicht aufheben, der Kunde muss anders zahlen. Deshalb bekommt der Kunde bei jeder fehlgeschlagenen
// Abbuchung einer Wochenbestellung (Abbuchung in placeOrder oder Webhook invoice.payment_failed) zwei Wege:
//
// 1. Mit Karte bezahlen: Bezahlseite der offenen Stripe-Rechnung (hosted_invoice_url), auf Karte gestellt.
//    Bezahlt → Webhook invoice.paid → orderInvoiceEvent(…, true) → Bestellung bezahlt, Lieferung startet.
// 2. Per Überweisung bezahlen: unsere Bankverbindung (PG_BANK_IBAN, PG_BANK_BIC, PG_BANK_NAME, optional
//    PG_BANK_INHABER), Verwendungszweck = Rechnungsnummer, Betrag. Wählt der Kunde das, steht die Bestellung auf
//    „ueberweisung“ (Überweisung ausstehend, kein Fehler). Ole bestätigt den Eingang im Admin („Überweisung
//    eingegangen“): Rechnung in Stripe außerhalb von Stripe bezahlt (paid_out_of_band), Bestellung bezahlt,
//    Zahlungsverzug zurückgesetzt, wenn nichts mehr offen ist.
//
// Der Kunde bekommt dazu einmal je Fehlschlag eine E-Mail (zahlungHinweisAt, zurückgesetzt bei neuer Abbuchung).

import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { audit, type AuditActor } from "@/lib/audit";
import { reportError } from "@/lib/monitoring";
import { sendToAdmins } from "@/lib/push";
import { PROVIDER } from "@/lib/legal-texts";
import { fmtWeek } from "@/lib/ppl/periods";
import type { CustomerMailOpts } from "@/lib/email";

// ─── Reine Helfer ─────────────────────────────────────────────────────────

/** Bestellstand, in dem der Kunde Karte oder Überweisung angeboten bekommt. */
export const ZAHLUNG_OFFEN = ["failed", "ueberweisung"] as const;
export const zahlungOffen = (status: string | null | undefined) => (ZAHLUNG_OFFEN as readonly string[]).includes(status ?? "");

export type BankVerbindung = { inhaber: string; iban: string; bic: string | null; bank: string | null };

/** IBAN in Viererblöcken („DE12 3456 …“). */
export const ibanLesbar = (iban: string) => iban.replace(/\s+/g, "").toUpperCase().replace(/(.{4})(?=.)/g, "$1 ");

/** Unsere Bankverbindung für Überweisungen (Umgebungsvariablen). Ohne IBAN: keine Überweisung anbieten. */
export function bankVerbindung(env: Record<string, string | undefined> = process.env): BankVerbindung | null {
  const iban = env.PG_BANK_IBAN?.replace(/\s+/g, "").toUpperCase();
  if (!iban || !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return null;
  return {
    inhaber: env.PG_BANK_INHABER?.trim() || PROVIDER.name,
    iban: ibanLesbar(iban),
    bic: env.PG_BANK_BIC?.trim().toUpperCase() || null,
    bank: env.PG_BANK_NAME?.trim() || null,
  };
}

/** Hinweis im Rechnungsfuß (chargeNow): Bankverbindung und Rechnungsnummer als Verwendungszweck (rein). */
export function bankFusszeile(bank: BankVerbindung | null): string | null {
  if (!bank) return null;
  const konto = [`Bankverbindung: ${bank.inhaber}`, `IBAN ${bank.iban}`, ...(bank.bic ? [`BIC ${bank.bic}`] : []), ...(bank.bank ? [bank.bank] : [])].join(", ");
  return `${konto}. Bitte bei Überweisung die Rechnungsnummer als Verwendungszweck angeben.`;
}

/** Rechnungsfuß um die Bankverbindung ergänzen (unverändert ohne Bankdaten). */
export const mitBankFusszeile = (footer: string, bank: BankVerbindung | null = bankVerbindung()) => {
  const zeile = bankFusszeile(bank);
  return zeile ? `${footer}\n${zeile}` : footer;
};

export type ZahlungsAnsicht = {
  status: "failed" | "ueberweisung";
  /** Bezahlseite der Rechnung (Karte), null ohne offene Rechnung */
  karteUrl: string | null;
  /** Überweisung: Bankverbindung, Verwendungszweck (Rechnungsnummer) und Betrag brutto; null ohne Bankdaten/Rechnung */
  ueberweisung: (BankVerbindung & { zweck: string; betrag: number }) | null;
};

type OrderAnsicht = { status: string; invoiceUrl: string | null; invoiceNumber: string | null; invoiceTotal: unknown };

/** Was der Kunde zu einer Bestellung mit offener Zahlung sieht (rein). */
export function zahlungsAnsicht(order: OrderAnsicht | null | undefined, bank: BankVerbindung | null): ZahlungsAnsicht | null {
  if (!order || !zahlungOffen(order.status)) return null;
  const betrag = order.invoiceTotal == null ? NaN : Number(order.invoiceTotal);
  return {
    status: order.status as ZahlungsAnsicht["status"],
    karteUrl: order.invoiceUrl ?? null,
    ueberweisung: bank && order.invoiceNumber && Number.isFinite(betrag) && betrag > 0 ? { ...bank, zweck: order.invoiceNumber, betrag } : null,
  };
}

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

/** E-Mail an den Kunden: Abbuchung hat nicht geklappt, bitte per Karte oder Überweisung (rein, ohne Empfänger). */
export function hinweisMail(o: {
  greeting: string;
  quantity: number;
  periodStart: Date;
  karteUrl: string | null;
  ueberweisung: ZahlungsAnsicht["ueberweisung"];
  appUrl: string;
}): Omit<CustomerMailOpts, "to"> {
  const u = o.ueberweisung;
  const paragraphs = [
    `leider hat die Abbuchung für Ihre Bestellung von ${o.quantity} Leads (Woche ${fmtWeek(o.periodStart)}) nicht geklappt. Bitte zahlen Sie dieses Mal per Karte oder Überweisung, danach startet die Lieferung.`,
    ...(o.karteUrl ? ["Am schnellsten geht es per Karte: Über den Knopf unten öffnen Sie die Rechnung und zahlen direkt online."] : []),
    ...(u ? [`Lieber per Überweisung? Bitte überweisen Sie ${eur(u.betrag)} auf dieses Konto und geben Sie als Verwendungszweck die Rechnungsnummer an:`] : []),
  ];
  const list = u ? [`Empfänger: ${u.inhaber}`, `IBAN: ${u.iban}`, ...(u.bic ? [`BIC: ${u.bic}`] : []), ...(u.bank ? [`Bank: ${u.bank}`] : []), `Verwendungszweck: ${u.zweck}`] : undefined;
  return {
    subject: "Ihre Lead-Bestellung: bitte per Karte oder Überweisung bezahlen",
    greeting: o.greeting,
    paragraphs: [...paragraphs, `Beides finden Sie auch in der App unter Leads bestellen: ${o.appUrl}/buyer/bestellen`],
    ...(list ? { list } : {}),
    ...(o.karteUrl ? { button: { label: "Mit Karte bezahlen", url: o.karteUrl } } : {}),
  };
}

// ─── Server ──────────────────────────────────────────────────────────────

const ORDER_INCLUDE = {
  subscription: {
    select: {
      productKey: true,
      price: true,
      customerId: true,
      customer: {
        select: {
          id: true,
          name: true,
          stripeCustomerId: true,
          salesContact: { select: { id: true, name: true } },
          users: { where: { role: "BUYER", teamRole: "owner" }, select: { email: true } },
          bestelltUeber: {
            select: {
              id: true,
              name: true,
              stripeCustomerId: true,
              salesContact: { select: { id: true, name: true } },
              users: { where: { role: "BUYER", teamRole: "owner" }, select: { email: true } },
            },
          },
        },
      },
    },
  },
} as const;

/** Offene Rechnung auf Karte stellen (Bezahlseite zeigt dann Karte statt der gesperrten Lastschrift). */
async function aufKarteStellen(stripe: Stripe, inv: Stripe.Invoice): Promise<Stripe.Invoice> {
  if (inv.status !== "open") return inv;
  const types = inv.payment_settings?.payment_method_types ?? null;
  if (types && types.length === 1 && types[0] === "card") return inv;
  return stripe.invoices.update(inv.id!, { payment_settings: { payment_method_types: ["card"] } }).catch((err) => {
    reportError(err, "ppl-zahlung-karte", { invoice: inv.id ?? "" });
    return inv;
  });
}

/**
 * Abbuchung einer Bestellung fehlgeschlagen: Rechnungsdaten (Nummer, Bezahlseite, Betrag) speichern, Rechnung auf
 * Karte stellen und dem Kunden einmal je Fehlschlag Karte und Überweisung per E-Mail anbieten. Idempotent.
 * Gibt zurück, ob die Mail jetzt rausging.
 */
export async function zahlungFehlgeschlagen(orderId: string, opts: { invoiceId?: string | null; now?: Date } = {}): Promise<{ mail: boolean }> {
  const now = opts.now ?? new Date();
  const order = await prisma.leadOrder.findUnique({ where: { id: orderId }, include: ORDER_INCLUDE });
  if (!order || order.status !== "failed") return { mail: false };
  const invoiceId = opts.invoiceId ?? order.stripeInvoiceId;
  let { invoiceUrl, invoiceNumber } = order;
  let invoiceTotal: number | null = order.invoiceTotal == null ? null : Number(order.invoiceTotal);
  if (invoiceId) {
    const { stripeClient } = await import("@/lib/billing");
    const stripe = stripeClient();
    if (stripe) {
      try {
        const inv = await aufKarteStellen(stripe, await stripe.invoices.retrieve(invoiceId));
        if (inv.status === "open") {
          invoiceUrl = inv.hosted_invoice_url ?? invoiceUrl;
          invoiceNumber = inv.number ?? invoiceNumber;
          invoiceTotal = (inv.amount_remaining ?? inv.amount_due ?? 0) / 100;
        }
        await prisma.leadOrder.update({
          where: { id: order.id },
          data: { invoiceUrl, invoiceNumber, invoiceTotal, ...(order.stripeInvoiceId ? {} : { stripeInvoiceId: invoiceId }) },
        });
      } catch (err) {
        reportError(err, "ppl-zahlung-rechnung", { order: order.id, invoice: invoiceId });
      }
    }
  }
  // Ohne Bezahlseite und ohne Rechnungsnummer gibt es nichts anzubieten (Abbuchung scheiterte vor der Rechnung)
  const ansicht = zahlungsAnsicht({ status: order.status, invoiceUrl, invoiceNumber, invoiceTotal }, bankVerbindung());
  if (!ansicht || (!ansicht.karteUrl && !ansicht.ueberweisung)) return { mail: false };

  // Einmal je Fehlschlag (zwei Aufrufe gleichzeitig, z. B. Abbuchung und Webhook: nur einer sendet)
  const claimed = await prisma.leadOrder.updateMany({ where: { id: order.id, zahlungHinweisAt: null }, data: { zahlungHinweisAt: now } });
  if (claimed.count !== 1) return { mail: false };
  const zahler = order.subscription.customer.bestelltUeber ?? order.subscription.customer;
  const to = zahler.users.map((u) => u.email).filter(Boolean);
  if (!to.length) return { mail: false };
  const { getAppUrl, sendCustomerMail } = await import("@/lib/email");
  const { customerGreeting } = await import("@/lib/offer-links");
  const greeting = await customerGreeting({ salesContactId: zahler.salesContact?.id ?? null, contactName: zahler.salesContact?.name ?? null });
  const sent = await sendCustomerMail({
    to,
    ...hinweisMail({ greeting, quantity: order.quantity, periodStart: order.periodStart, karteUrl: ansicht.karteUrl, ueberweisung: ansicht.ueberweisung, appUrl: getAppUrl() }),
  });
  if (!sent.ok) {
    // Nicht gesendet: beim nächsten Anlass erneut versuchen
    await prisma.leadOrder.update({ where: { id: order.id }, data: { zahlungHinweisAt: null } });
    reportError(new Error(`Zahlungshinweis nicht gesendet: ${sent.error}`), "ppl-zahlung-mail", { order: order.id });
    return { mail: false };
  }
  await audit("ppl.order.zahlung_alternativ", { entity: "LeadOrder", entityId: order.id, customerId: order.subscription.customerId, actor: { role: "system" }, details: { karte: !!ansicht.karteUrl, ueberweisung: !!ansicht.ueberweisung, rechnung: invoiceNumber } });
  return { mail: true };
}

export type AktionResult = { ok: true } | { ok: false; error: string };

/** Kunde wählt „Per Überweisung bezahlen“: Bestellung wartet auf die Überweisung (kein Fehler mehr). Idempotent. */
export async function ueberweisungGewaehlt(orderId: string, actor?: AuditActor): Promise<AktionResult> {
  const order = await prisma.leadOrder.findUnique({ where: { id: orderId }, include: ORDER_INCLUDE });
  if (!order) return { ok: false, error: "Bestellung nicht gefunden." };
  if (order.status === "ueberweisung") return { ok: true };
  if (order.status !== "failed") return { ok: false, error: "Für diese Bestellung ist keine Zahlung offen." };
  if (!zahlungsAnsicht(order, bankVerbindung())?.ueberweisung) return { ok: false, error: "Überweisung ist für diese Bestellung gerade nicht möglich. Bitte zahlen Sie per Karte." };
  const claimed = await prisma.leadOrder.updateMany({ where: { id: order.id, status: "failed" }, data: { status: "ueberweisung" } });
  if (claimed.count !== 1) return { ok: true };
  // Stripe soll die gesperrte Lastschrift nicht weiter versuchen (sonst doppelt bezahlt); Karte bleibt möglich
  if (order.stripeInvoiceId) {
    const { stripeClient } = await import("@/lib/billing");
    await stripeClient()
      ?.invoices.update(order.stripeInvoiceId, { auto_advance: false })
      .catch((err) => reportError(err, "ppl-zahlung-auto-advance", { order: order.id }));
  }
  const kunde = order.subscription.customer;
  await audit("ppl.order.ueberweisung", { entity: "LeadOrder", entityId: order.id, customerId: order.subscription.customerId, actor, details: { rechnung: order.invoiceNumber, betrag: Number(order.invoiceTotal ?? 0) } });
  await sendToAdmins({
    title: `🏦 Lead-Bestellung per Überweisung: ${kunde.name}`,
    body: `${order.invoiceNumber ?? "Rechnung"} · ${eur(Number(order.invoiceTotal ?? 0))}. Nach Eingang im Bezug „Überweisung eingegangen“ klicken.`,
    url: `/admin/neu/leads/ppl/bezug/${order.subscriptionId}`,
  }).catch(() => {});
  return { ok: true };
}

/**
 * Gutschriften, die in der Rechnung einer zunächst fehlgeschlagenen Bestellung abgezogen waren, als verrechnet
 * markieren, sobald sie doch bezahlt ist (placeOrder markiert sie nur bei erfolgreicher Abbuchung).
 */
export async function gutschriftenNachZahlung(order: { subscriptionId: string; quantity: number; amount: unknown }, price: number, now = new Date()) {
  const abgezogen = Math.round((order.quantity * price - Number(order.amount)) * 100);
  if (!(abgezogen > 0)) return;
  // Wie openCredits (lib/ppl/storno.ts), älteste zuerst, höchstens der abgezogene Betrag
  const offen = await prisma.lead.findMany({
    where: { subscriptionId: order.subscriptionId, stornoState: "approved", creditedAt: null, creditAmount: { gt: 0 } },
    select: { id: true, creditAmount: true },
    orderBy: { deliveredAt: "asc" },
  });
  const ids: string[] = [];
  let summe = 0;
  for (const l of offen) {
    const c = Math.round(Number(l.creditAmount ?? 0) * 100);
    if (summe + c > abgezogen) break;
    summe += c;
    ids.push(l.id);
  }
  if (ids.length) await prisma.lead.updateMany({ where: { id: { in: ids } }, data: { creditedAt: now } });
}

/**
 * Admin: Überweisung ist eingegangen. Rechnung in Stripe als außerhalb bezahlt markieren (paid_out_of_band),
 * Bestellung bezahlt, Lieferung anstoßen, Zahlungsverzug zurücksetzen, wenn keine Rechnung mehr offen ist.
 */
export async function ueberweisungEingegangen(orderId: string, actor?: AuditActor, now = new Date()): Promise<AktionResult> {
  const order = await prisma.leadOrder.findUnique({ where: { id: orderId }, include: ORDER_INCLUDE });
  if (!order) return { ok: false, error: "Bestellung nicht gefunden." };
  if (order.status === "paid") return { ok: true };
  if (!zahlungOffen(order.status)) return { ok: false, error: `Bestellung steht auf „${order.status}“.` };
  const zahler = order.subscription.customer.bestelltUeber ?? order.subscription.customer;
  if (order.stripeInvoiceId) {
    const { stripeClient } = await import("@/lib/billing");
    const stripe = stripeClient();
    if (!stripe) return { ok: false, error: "Stripe ist nicht eingerichtet." };
    try {
      const inv = await stripe.invoices.retrieve(order.stripeInvoiceId);
      if (inv.status === "open") await stripe.invoices.pay(inv.id!, { paid_out_of_band: true });
      else if (inv.status !== "paid") return { ok: false, error: `Rechnung ${inv.number ?? inv.id} ist ${inv.status}, bitte in Stripe prüfen.` };
    } catch (err) {
      reportError(err, "ppl-ueberweisung-eingang", { order: order.id });
      return { ok: false, error: "Stripe hat die Rechnung nicht als bezahlt angenommen. Bitte in Stripe prüfen." };
    }
  }
  const claimed = await prisma.leadOrder.updateMany({ where: { id: order.id, status: { in: [...ZAHLUNG_OFFEN] } }, data: { status: "paid" } });
  if (claimed.count === 1) {
    await gutschriftenNachZahlung(order, Number(order.subscription.price), now).catch((err) => reportError(err, "ppl-ueberweisung-gutschrift"));
    // Lieferung über mehrere Wochen (Angebot, Ole 14.12.2026)
    if (order.lieferWochen && order.lieferWochen > 1) {
      const { inWochenVerteilen } = await import("@/lib/ppl/bestellung-aufteilen");
      await inWochenVerteilen(order.id).catch((err) => reportError(err, "ppl-in-wochen"));
    }
    await audit("ppl.order.ueberweisung_eingang", { entity: "LeadOrder", entityId: order.id, customerId: order.subscription.customerId, actor, details: { rechnung: order.invoiceNumber, betrag: Number(order.invoiceTotal ?? 0) } });
    if (order.periodStart <= now) {
      const { redistributeParked } = await import("@/lib/ppl/engine");
      await redistributeParked(order.subscription.productKey, now).catch((err) => reportError(err, "ppl-redistribute"));
    }
  }
  if (zahler.stripeCustomerId) {
    const { markPaymentReceived } = await import("@/lib/pause");
    await markPaymentReceived(zahler.stripeCustomerId).catch((err) => reportError(err, "ppl-ueberweisung-verzug"));
  }
  return { ok: true };
}
