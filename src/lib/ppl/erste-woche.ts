// „Ihre erste Woche“ (Ole, 20.11.2026): Angebot Pay-per-Lead + Software mit Lead-Produkt, Preis und Anzahl.
//
// Ablauf:
//   1. Annahme (lib/offers.ts acceptOffer): Kunde wählt die Anzahl (ab 5), gibt seine Registernummer an und ob jede
//      Woche wiederholt wird. Gespeichert am Angebot.
//   2. Onboarding (lib/onboarding.ts startOnboarding, nach der Bezahlseite): ersteWocheAnlegen legt den Bezug an
//      (Lieferung in die App, Wochenbestellung, Preis aus dem Angebot), übernimmt die Registernummer an den Kunden
//      (Status „zu prüfen“: Nummer da, Prüfdatum leer) und legt die erste Bestellung im Stand „wartet“ an.
//   3. Ole prüft das Register (Admin → Pay-per-Lead → Bezug → „Umsatzsteuer und Vermittlerregister“). Danach
//      wartendeFreigeben: mit Zahlungsart Abbuchung über placeOrder (Steuer nach lib/ppl/steuer.ts) und Lieferung.
//      Fehlt die Zahlungsart noch, bleibt die Bestellung „wartet“, bis sie hinterlegt ist (Stripe-Webhook).
//      Hat der Kunde Überweisung gewählt (Ole, 22.12.2026), geht stattdessen eine Rechnung mit Zahlungsziel raus
//      (lib/ppl/erste-woche-rechnung.ts), Bestellung „ueberweisung“, geliefert nach Zahlungseingang.
//      Kindersparplan (Ole, 22.12.2026): keine Registerprüfung, die Bestellung wird wie bei geprüften Kunden gleich
//      freigegeben (bestellungOhnePruefung in lib/ppl/erste-woche-shared.ts); in gemischten Angeboten nur diese.
// Bis dahin keine Lieferung: die Verteilung (lib/ppl/engine.ts) beliefert nur bezahlte Bestellungen.
// Software (349 €) läuft als eigenes Abo mit eigenen Rechnungen; Leads immer auf eigener Rechnung (chargeNow).

import { STORNO_STANDARD } from "@/lib/ppl/storno-standard";
import { prisma } from "@/lib/prisma";
import { audit, type AuditActor } from "@/lib/audit";
import { reportError } from "@/lib/monitoring";
import { sendToAdmins } from "@/lib/push";
import { normalizeRegisterNummer } from "@/lib/erstinformation-shared";
import { weekRange } from "@/lib/ppl/periods";
import { bestellBetrag, bezugSteuer } from "@/lib/ppl/steuer";
import { bestellungOhnePruefung, ersteBestellungen, ohneRegisterpruefung, type ErsteWoche } from "@/lib/ppl/erste-woche-shared";

/** Admin-Seite zum Bezug (Registerprüfung eintragen). */
export const bezugAdminPfad = (subscriptionId: string) => `/admin/neu/leads/ppl/bezug/${subscriptionId}`;

/** Wochenende (Berlin): Freigabe am Sa/So startet mit der nächsten Woche statt mit dem Rest der laufenden. */
function berlinWochenende(now: Date): boolean {
  const wd = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short" }).format(now);
  return wd === "Sat" || wd === "Sun";
}

/** Ergebnis je Produkt der ersten Bestellung. */
export type ErsteWocheAnlage = { subscriptionId: string; orderId: string; created: boolean };

/**
 * Bezug und erste Bestellung aus dem angenommenen Angebot anlegen (idempotent: je Angebot und Produkt höchstens einmal).
 * Mehrere Produkte (Ole, 04.12.2026): je Produkt ein eigener Bezug und eine eigene Bestellung, also auch eine eigene
 * Rechnung bei der Abbuchung (LeadOrder.stripeInvoiceId ist eindeutig, Zahlungsfehler und Gutschriften laufen je
 * Bestellung; so wie jede spätere Wochenbestellung). Gibt das erste Produkt zurück, alle stehen in `alle`
 * (null = Angebot ohne erste Woche).
 */
export async function ersteWocheAnlegen(offerId: string, customerId: string, now = new Date()): Promise<(ErsteWocheAnlage & { alle: ErsteWocheAnlage[]; ohnePruefung: boolean }) | null> {
  const offer = await prisma.offer.findUnique({ where: { id: offerId } });
  if (!offer || offer.status !== "accepted") return null;
  const liste = ersteBestellungen(offer);
  if (!liste.length) return null;
  // Registernummer übernehmen (Status „zu prüfen“): nur, wenn noch nicht geprüft
  const nr = normalizeRegisterNummer(offer.pplRegisterNr);
  const kunde = await prisma.customer.findUnique({ where: { id: customerId }, select: { vermittlerGeprueftAt: true, vermittlerRegisterNr: true } });
  if (nr && !kunde?.vermittlerGeprueftAt) {
    await prisma.customer.update({ where: { id: customerId }, data: { vermittlerRegisterNr: nr, vermittlerRegisterStatus: null } });
  }
  const alle: ErsteWocheAnlage[] = [];
  for (const w of liste) alle.push(await bezugUndBestellung(offer, w, customerId, nr, now));
  // Schon geprüft (Bestandskunde) oder Kindersparplan dabei (ohne Prüfung): gleich freigeben (wartendeFreigeben
  // entscheidet je Bestellung, was ohne Prüfung abgebucht werden darf)
  const ohnePruefung = ohneRegisterpruefung(liste);
  if ((kunde?.vermittlerGeprueftAt || liste.some((w) => bestellungOhnePruefung({ productKey: w.productKey, createdAt: now }))) && alle.some((a) => a.created)) {
    await wartendeFreigeben(customerId, { role: "system" }, now);
  }
  return { ...alle[0], alle, ohnePruefung };
}

/**
 * Angebotsprodukt → Topf der Lead-Verteilung (Ole, 14.12.2026, Fall Spork): „TKV-Katze“ aus dem Angebot hing an einem
 * eigenen, leeren Topf; die Katzenleads laufen unter „Katzenkrankenversicherung“ (wie Rutsch und Capital Living).
 */
export const POOL_PRODUKT: Record<string, string> = {
  "tkv-katze": "Katzenkrankenversicherung",
  "tkv-hund": "Hundekrankenversicherung",
  "tkv-pferd": "Pferdekrankenversicherung",
};
export const poolProdukt = (key: string) => POOL_PRODUKT[key.trim().toLowerCase()] ?? key.trim();

/** Ein Produkt der ersten Bestellung: Bezug finden bzw. anlegen und die wartende Bestellung anlegen. */
async function bezugUndBestellung(
  offer: { number: string; startDate: Date | null; pplAutoRenew: boolean; pplWochen?: number | null },
  w: ErsteWoche,
  customerId: string,
  nr: string | null,
  now: Date,
): Promise<ErsteWocheAnlage> {
  const marker = `Angebot ${offer.number}`;
  const productKey = poolProdukt(w.productKey);
  const existing = await prisma.leadSubscription.findFirst({ where: { customerId, productKey, label: w.label ?? marker }, include: { orders: { take: 1, orderBy: { createdAt: "asc" } } } });
  if (existing?.orders[0]) return { subscriptionId: existing.id, orderId: existing.orders[0].id, created: false };

  const sub =
    existing ??
    (await prisma.leadSubscription.create({
      data: {
        customerId,
        productKey,
        // Bezeichnung aus dem Angebot; ohne eigene Bezeichnung die Angebotsnummer (macht die Anlage idempotent)
        label: w.label ?? marker,
        period: "week",
        delivery: "app",
        price: w.price,
        active: true,
        // Storno standardmäßig (Ole, 23.12.2026, lib/ppl/storno-standard.ts)
        ...STORNO_STANDARD,
        stornoReasons: [...STORNO_STANDARD.stornoReasons],
      },
    }));
  // Erste Woche zum Starttermin (Ole, 23.11.2026): liegt der Start in der Zukunft, gilt die Bestellung für die Woche
  // des Starts; abgebucht und geliefert wird erst dann (wartendeFreigeben, Cron).
  const startAb = offer.startDate && offer.startDate.getTime() > now.getTime() ? offer.startDate : now;
  const { start, end } = weekRange(startAb, berlinWochenende(startAb) ? 1 : 0);
  const betrag = bestellBetrag({ price: w.price, quantity: w.quantity, credit: 0, steuer: bezugSteuer(sub) });
  const order = await prisma.leadOrder.create({
    data: {
      subscriptionId: sub.id,
      periodStart: start,
      periodEnd: end,
      quantity: w.quantity,
      amount: betrag.netto,
      // Über mehrere Wochen geliefert (Ole, 14.12.2026): keine automatische Verlängerung, aufgeteilt nach der Zahlung
      autoRenew: offer.pplWochen && offer.pplWochen > 1 ? false : offer.pplAutoRenew,
      status: "wartet",
      lieferWochen: offer.pplWochen && offer.pplWochen > 1 ? offer.pplWochen : null,
    },
  });
  await audit("ppl.erste_woche", { entity: "LeadSubscription", entityId: sub.id, customerId, actor: { role: "system" }, details: { offer: offer.number, quantity: w.quantity, price: w.price, autoRenew: offer.pplAutoRenew, registerNr: nr } });
  return { subscriptionId: sub.id, orderId: order.id, created: true };
}

/**
 * Vorschlag für die Registernummer: geprüfte bzw. hinterlegte Nummer am Kundenkonto, sonst aus der Erstinformation
 * (diese übernimmt auch die Nummer aus dem Impressum). Ohne Kundenkonto am Kontakt: null.
 */
export async function registerVorschlag(salesContactId: string | null | undefined, customerId?: string | null): Promise<string | null> {
  const id = customerId ?? (salesContactId ? (await prisma.salesContact.findUnique({ where: { id: salesContactId }, select: { customerId: true } }))?.customerId : null);
  if (!id) return null;
  const [c, e] = await Promise.all([
    prisma.customer.findUnique({ where: { id }, select: { vermittlerRegisterNr: true } }),
    prisma.erstinformation.findUnique({ where: { customerId: id }, select: { registerNummer: true } }),
  ]);
  return normalizeRegisterNummer(c?.vermittlerRegisterNr) ?? normalizeRegisterNummer(e?.registerNummer) ?? null;
}

/** Nach der Registerprüfung (Admin): wartende Bestellungen freigeben. */
export async function registerGeprueft(customerId: string, actor?: AuditActor) {
  return wartendeFreigeben(customerId, actor);
}

export type FreigabeErgebnis = { released: number; waiting: number; failed: number; reason?: string };

/**
 * Wartende Bestellungen (Stand „wartet“) des Kunden abbuchen, wenn das Register geprüft ist und eine Zahlungsart
 * hinterlegt ist. Die Woche rückt auf die laufende (am Wochenende die nächste) vor, damit nichts rückwirkend gilt.
 * Kindersparplan (Ole, 22.12.2026) braucht keine Prüfung: je Bestellung (eigene Rechnung) entschieden, Bestellungen
 * anderer Produkte warten weiter auf die Prüfung.
 */
export async function wartendeFreigeben(customerId: string, actor: AuditActor = { role: "system" }, now = new Date()): Promise<FreigabeErgebnis> {
  const orders = await prisma.leadOrder.findMany({
    // Bestellkonto (lib/ppl/bestellkonto.ts): Prüfung am Hauptkunden gibt auch die Bestellungen seiner Partner frei
    where: { status: "wartet", subscription: { active: true, period: "week", OR: [{ customerId }, { customer: { bestelltUeberId: customerId } }] } },
    orderBy: { periodStart: "asc" },
    include: { subscription: { select: { productKey: true } } },
  });
  if (!orders.length) return { released: 0, waiting: 0, failed: 0 };
  const zahlerFelder = { id: true, name: true, stripeCustomerId: true, vermittlerGeprueftAt: true, zahltPerUeberweisung: true, bankTransferDays: true } as const;
  const konto = await prisma.customer.findUnique({ where: { id: customerId }, select: { ...zahlerFelder, bestelltUeber: { select: zahlerFelder } } });
  const kunde = konto?.bestelltUeber ?? konto;
  if (!kunde) return { released: 0, waiting: orders.length, failed: 0, reason: "Registernummer noch nicht geprüft" };
  // Überweisung gewählt (Ole, 22.12.2026, lib/ppl/erste-woche-rechnung.ts): ohne Zahlungsart per Rechnung abrechnen
  // statt auf eine Zahlungsart zu warten
  const ueberweisung = kunde.id ? await import("@/lib/ppl/erste-woche-rechnung").then((m) => m.ueberweisungGewaehlt(kunde)).catch(() => null) : null;
  if (ueberweisung) {
    const billing = await import("@/lib/billing");
    const hatZahlart = billing.billingEnabled() && (await billing.hasPaymentMethod(kunde.stripeCustomerId).catch(() => false));
    if (!hatZahlart) return erstePerRechnung(orders, kunde, ueberweisung.tage, actor, now);
  }
  const freigebbar = kunde.vermittlerGeprueftAt ? orders : orders.filter((o) => bestellungOhnePruefung({ productKey: o.subscription.productKey, createdAt: o.createdAt }));
  // Warten weiter auf die Registerprüfung (nur ohne Prüfung und nur andere Produkte als Kindersparplan)
  const ungeprueft = orders.length - freigebbar.length;
  if (!freigebbar.length) return { released: 0, waiting: orders.length, failed: 0, reason: "Registernummer noch nicht geprüft" };
  const billing = await import("@/lib/billing");
  if (!billing.billingEnabled() || !(await billing.hasPaymentMethod(kunde.stripeCustomerId).catch(() => false))) {
    return { released: 0, waiting: orders.length, failed: 0, reason: "Zahlungsart fehlt" };
  }
  const { placeOrder } = await import("@/lib/ppl/orders");
  const offset: 0 | 1 = berlinWochenende(now) ? 1 : 0;
  const target = weekRange(now, offset);
  let released = 0;
  let failed = 0;
  let spaeter = 0;
  for (const o of freigebbar) {
    // Spätere Startwoche: trotzdem gleich nach der Prüfung abbuchen (Ole, 15.12.2026, „fällig bei Annahme“), geliefert
    // wird ab der Startwoche (Bestellung bleibt in ihrer Woche)
    const spaetereWoche = o.periodStart.getTime() > target.start.getTime();
    if (o.periodStart.getTime() < target.start.getTime()) {
      const clash = await prisma.leadOrder.findUnique({ where: { subscriptionId_periodStart: { subscriptionId: o.subscriptionId, periodStart: target.start } } });
      if (clash && clash.id !== o.id) {
        // Für die Woche gibt es schon eine Bestellung: die wartende verfällt
        await prisma.leadOrder.update({ where: { id: o.id }, data: { status: "cancelled" } });
        continue;
      }
      await prisma.leadOrder.update({ where: { id: o.id }, data: { periodStart: target.start, periodEnd: target.end } });
    }
    const weekOffset = spaetereWoche ? offset + Math.round((o.periodStart.getTime() - target.start.getTime()) / (7 * 86_400_000)) : offset;
    const r = await placeOrder({ subscriptionId: o.subscriptionId, weekOffset, quantity: o.quantity, autoRenew: o.autoRenew, actor, now, freigabe: true });
    if (r.ok) {
      released++;
      // Lieferung über mehrere Wochen (Angebot): nach der Zahlung in Wochenbestellungen aufteilen
      if (o.lieferWochen && o.lieferWochen > 1) {
        const { inWochenVerteilen } = await import("@/lib/ppl/bestellung-aufteilen");
        await inWochenVerteilen(r.orderId ?? o.id, actor).catch((err) => reportError(err, "ppl-in-wochen"));
      }
    }
    else {
      failed++;
      reportError(new Error(r.error), "ppl-erste-woche-freigabe", { order: o.id });
      await sendToAdmins({ title: `⚠️ Erste Woche nicht abgebucht: ${kunde.name}`, body: r.error, url: bezugAdminPfad(o.subscriptionId) }).catch(() => {});
    }
  }
  if (ungeprueft) return { released, waiting: spaeter + ungeprueft, failed, reason: "Registernummer noch nicht geprüft" };
  return { released, waiting: spaeter, failed, ...(spaeter ? { reason: "Start der ersten Woche liegt in der Zukunft, Abbuchung zum Start" } : {}) };
}

/**
 * Überweisung gewählt, keine Zahlungsart: wartende Bestellungen per Rechnung (send_invoice mit Zahlungsziel) abrechnen.
 * Versicherungssparten erst nach der Registerprüfung, Kindersparplan sofort (auch ältere Bestellungen: eine Rechnung
 * ist keine stille Abbuchung). Ohne Bankverbindung oder Stripe: warten, ohne Push (der Cron läuft oft).
 */
async function erstePerRechnung(
  orders: { id: string; subscriptionId: string; subscription: { productKey: string } }[],
  kunde: { name: string; vermittlerGeprueftAt: Date | null },
  tage: number,
  actor: AuditActor,
  now: Date,
): Promise<FreigabeErgebnis> {
  const { bankVerbindung } = await import("@/lib/ppl/zahlung-alternativ");
  const billing = await import("@/lib/billing");
  if (!bankVerbindung()) return { released: 0, waiting: orders.length, failed: 0, reason: "Überweisung gewählt, aber unsere Bankverbindung fehlt (PG_BANK_IBAN)" };
  if (!billing.billingEnabled()) return { released: 0, waiting: orders.length, failed: 0, reason: "Zahlungsart fehlt" };
  const { isKindersparplan } = await import("@/lib/ppl/steuer");
  const { wartendePerRechnung } = await import("@/lib/ppl/erste-woche-rechnung");
  const freigebbar = kunde.vermittlerGeprueftAt ? orders : orders.filter((o) => isKindersparplan(o.subscription.productKey));
  const ungeprueft = orders.length - freigebbar.length;
  let released = 0;
  let failed = 0;
  for (const o of freigebbar) {
    const r = await wartendePerRechnung(o.id, actor, now, { tage });
    if (r.ok) {
      if (!r.erstellt) continue;
      released++;
      await sendToAdmins({
        title: `🏦 Erste Woche per Rechnung: ${kunde.name}`,
        body: `Überweisung gewählt, Rechnung mit Zahlungsziel ${tage} Tage verschickt. Nach Eingang im Bezug „Überweisung eingegangen“ klicken.${r.hinweis ? ` ${r.hinweis}` : ""}`,
        url: bezugAdminPfad(o.subscriptionId),
        tag: `ppl-rechnung:${o.id}`,
      }).catch(() => {});
    } else {
      failed++;
      reportError(new Error(r.error), "ppl-erste-woche-rechnung", { order: o.id });
      await sendToAdmins({ title: `⚠️ Erste Woche: Rechnung nicht erstellt: ${kunde.name}`, body: r.error, url: bezugAdminPfad(o.subscriptionId), tag: `ppl-rechnung-fehler:${o.id}` }).catch(() => {});
    }
  }
  if (ungeprueft) return { released, waiting: ungeprueft, failed, reason: "Registernummer noch nicht geprüft" };
  return { released, waiting: 0, failed };
}

/**
 * Im Cron: wartende erste Wochen freigeben, deren Startwoche begonnen hat (Register geprüft, Zahlungsart da).
 */
export async function faelligeErsteWochenFreigeben(now = new Date()): Promise<number> {
  const offen = await prisma.leadOrder.findMany({
    where: {
      status: "wartet",
      subscription: { active: true, period: "week" },
      // Überweisung gewählt (lib/ppl/erste-woche-rechnung.ts): Rechnung gleich, nicht erst zur Startwoche
      OR: [
        { periodStart: { lte: now } },
        { subscription: { customer: { OR: [{ zahltPerUeberweisung: true }, { bestelltUeber: { zahltPerUeberweisung: true } }] } } },
      ],
    },
    select: { subscription: { select: { customerId: true, customer: { select: { bestelltUeberId: true } } } } },
    take: 200,
  });
  const kunden = [...new Set(offen.map((o) => o.subscription.customer?.bestelltUeberId ?? o.subscription.customerId))];
  let n = 0;
  for (const k of kunden) n += (await wartendeFreigeben(k, { role: "system" }, now).catch(() => ({ released: 0 }))).released;
  return n;
}
