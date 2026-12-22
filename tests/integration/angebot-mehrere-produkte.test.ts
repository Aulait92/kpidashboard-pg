// Mehrere Produkte in der ersten Bestellung (Ole, 04.12.2026), ganzer Weg ohne echte Stripe-API: Angebot mit zwei
// Lead-Produkten → Annahme mit Anzahl je Produkt → Bezahlseite → Webhook → je Produkt ein Bezug und eine wartende
// Bestellung → nach der Registerprüfung je Produkt eine eigene Abbuchung (eigene Rechnung, eigener Steuersatz), Beträge
// wie angezeigt. Dazu: ein altes Angebot mit nur einem Produkt läuft unverändert.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

type Params = Record<string, unknown> & { metadata: Record<string, string> };
type FakeSession = { id: string; url: string; status: "open" | "complete" | "expired"; expires_at: number; metadata: Record<string, string>; params: Params };
type Item = { invoice: string; description: string; price_data: { unit_amount: number; product: string }; tax_rates?: string[] };
type Inv = { id: string; params: Record<string, unknown> & { metadata: Record<string, string>; footer?: string }; items: Item[] };
const s = vi.hoisted(() => ({
  sessions: new Map<string, FakeSession>(),
  created: 0,
  run: "a",
  schedules: [] as { params: Record<string, unknown>; key: string; id: string }[],
  pm: new Map<string, string>(),
  invoices: [] as Inv[],
  rates: [{ id: "txr_19", percentage: 19, metadata: { pg_key: "ust19" } }] as { id: string; percentage: number; metadata: Record<string, string>; description?: string }[],
}));

vi.mock("stripe", () => {
  class FakeStripe {
    products = {
      search: async () => ({ data: [] }),
      create: async (p: { metadata: { pg_key: string } }) => ({ id: `prod_${p.metadata.pg_key}` }),
    };
    tax = { registrations: { list: async () => ({ data: [] }) } };
    taxRates = {
      list: async () => ({ data: s.rates }),
      create: async (p: { percentage: number; metadata: Record<string, string>; description: string }) => {
        const r = { id: `txr_${p.metadata.pg_key}`, percentage: p.percentage, metadata: p.metadata, description: p.description };
        s.rates.push(r);
        return r;
      },
    };
    accounts = { retrieveCurrent: async () => ({ settings: { invoices: { default_account_tax_ids: [] } } }) };
    taxIds = { list: async () => ({ data: [] }) };
    customers = {
      create: async () => ({ id: `cus_${s.run}` }),
      retrieve: async (id: string) => ({ id, invoice_settings: { default_payment_method: s.pm.get(id) ?? null } }),
      update: async (id: string, p: { invoice_settings?: { default_payment_method?: string } }) => {
        if (p.invoice_settings?.default_payment_method) s.pm.set(id, p.invoice_settings.default_payment_method);
        return {};
      },
    };
    paymentIntents = { retrieve: async (id: string) => ({ id, payment_method: "pm_sepa" }) };
    setupIntents = { retrieve: async (id: string) => ({ id, payment_method: "pm_setup" }) };
    subscriptionSchedules = {
      create: async (params: Record<string, unknown>, opts: { idempotencyKey: string }) => {
        const id = `sub_sched_${s.run}_${s.schedules.length + 1}`;
        s.schedules.push({ params, key: opts.idempotencyKey, id });
        return { id, subscription: null };
      },
      retrieve: async (id: string) => ({ id, status: "not_started" }),
      cancel: async (id: string) => ({ id, status: "canceled" }),
    };
    invoices = {
      create: async (params: Inv["params"]) => {
        const inv: Inv = { id: `in_${s.run}_${s.invoices.length + 1}`, params, items: [] };
        s.invoices.push(inv);
        return { id: inv.id };
      },
      // Wie Stripe: Steuer je Position (Satz der Position), auf Cent gerundet
      finalizeInvoice: async (id: string) => {
        const inv = s.invoices.find((i) => i.id === id)!;
        const total = inv.items.reduce((n, it) => {
          const rate = s.rates.find((r) => r.id === it.tax_rates?.[0])?.percentage ?? 0;
          const a = it.price_data.unit_amount;
          return n + a + Math.sign(a) * Math.round((Math.abs(a) * rate) / 100);
        }, 0);
        return { id, status: "open", total };
      },
      pay: async (id: string) => ({ id, status: "paid" }),
    };
    invoiceItems = {
      create: async (p: Item) => {
        s.invoices.find((i) => i.id === p.invoice)!.items.push(p);
        return { id: `ii_${Math.random()}` };
      },
    };
    checkout = {
      sessions: {
        create: async (params: Params) => {
          s.created++;
          const id = `cs_${s.run}_${s.created}`;
          const sess: FakeSession = { id, url: `https://checkout.stripe.test/${id}`, status: "open", expires_at: Math.floor(Date.now() / 1000) + 24 * 3600, metadata: params.metadata, params };
          s.sessions.set(id, sess);
          return sess;
        },
        retrieve: async (id: string) => s.sessions.get(id),
        expire: async (id: string) => s.sessions.get(id),
      },
    };
  }
  return { default: FakeStripe };
});
vi.mock("@/lib/push", () => ({ sendToAdmins: vi.fn(async () => ({ sent: 0, removed: 0, errors: [] })), sendToCustomer: vi.fn(async () => ({ sent: 0 })) }));
vi.mock("@/lib/mail-guard", () => ({
  wasBlocked: () => false,
  MAIL_BLOCKED_TEXT: "gesperrt",
  mailClient: () => ({ emails: { send: async () => ({ error: null }) } }),
}));

import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { acceptOffer, createOffer, offerSummaryInput } from "@/lib/offers";
import { createCheckoutForOffer } from "@/lib/billing";
import { handleStripeEvent } from "@/lib/billing-webhook";
import { addDaysIso, berlinTodayIso } from "@/lib/offer-pricing";
import { ersteWocheAnlegen, wartendeFreigeben } from "@/lib/ppl/erste-woche";
import { ersteBestellungSumme, ersteWocheBetrag } from "@/lib/ppl/erste-woche-shared";
import { contractSummaryLines } from "@/lib/vertrag-laufzeit";
import { requireTestDb } from "./db";

const uid = () => Math.random().toString(36).slice(2, 8);
const nb = (t: string) => t.replace(/[  ]/g, " ");
const contacts: string[] = [];
const offers: string[] = [];
const customers: string[] = [];

/** Angebot annehmen, Bezahlseite und Webhook durchlaufen; gibt das Kundenkonto zurück. */
async function annehmenUndZahlungEinrichten(offer: { id: string; token: string }, tag: string, ersteWoche: Parameters<typeof acceptOffer>[1]["ersteWoche"]) {
  const business = { company: `Agentur ${tag}`, vatId: null, confirmed: true };
  expect(await acceptOffer(offer.token, { name: "Paula Pay", ip: null, agent: "vitest", termsAccepted: true, business, ersteWoche })).toEqual({ ok: true });
  await createCheckoutForOffer(offer.id, "sepa");
  const sess = s.sessions.get(`cs_${s.run}_1`)!;
  await handleStripeEvent({
    id: `evt_${uid()}`,
    type: "checkout.session.completed",
    data: { object: { id: sess.id, object: "checkout.session", mode: "setup", client_reference_id: offer.id, payment_status: "no_payment_required", amount_total: 0, customer: `cus_${s.run}`, subscription: null, payment_intent: null, setup_intent: "seti_x", metadata: sess.metadata, customer_details: { email: null } } },
  } as unknown as Stripe.Event);
  const ob = await prisma.onboarding.findUniqueOrThrow({ where: { offerId: offer.id } });
  customers.push(ob.customerId);
  return ob.customerId;
}

describe("Mehrere Produkte in der ersten Bestellung", () => {
  beforeAll(() => {
    requireTestDb();
    process.env.STRIPE_SECRET_KEY = "sk_test_mock";
    process.env.APP_URL = process.env.APP_URL || "https://app.test";
    process.env.RESEND_API_KEY = "re_test";
  });
  afterAll(async () => {
    delete process.env.STRIPE_SECRET_KEY;
    await prisma.onboarding.deleteMany({ where: { offerId: { in: offers } } }).catch(() => {});
    await prisma.salesTask.deleteMany({ where: { contactId: { in: contacts } } }).catch(() => {});
    await prisma.leadOrder.deleteMany({ where: { subscription: { customerId: { in: customers } } } }).catch(() => {});
    await prisma.leadSubscription.deleteMany({ where: { customerId: { in: customers } } }).catch(() => {});
    await prisma.user.deleteMany({ where: { customerId: { in: customers } } }).catch(() => {});
    await prisma.customer.deleteMany({ where: { id: { in: customers } } }).catch(() => {});
    await prisma.offer.deleteMany({ where: { id: { in: offers } } }).catch(() => {});
    await prisma.salesContact.deleteMany({ where: { id: { in: contacts } } }).catch(() => {});
  });
  beforeEach(() => {
    s.created = 0;
    s.run = uid();
    s.sessions.clear();
    s.schedules = [];
    s.invoices = [];
  });

  it("zwei Produkte: Prüfung beim Anlegen, Anzahl je Produkt, zwei Bezüge, zwei Bestellungen, je eine Abbuchung", async () => {
    const tag = uid();
    const pkv = `PKV-Tarifoptimierung ${tag}`;
    const contact = await prisma.salesContact.create({ data: { name: `Mehr ${tag}`, email: `mehr-${tag}@example.test` } });
    contacts.push(contact.id);
    const input = {
      contactName: "Paula Pay",
      company: `Agentur ${tag}`,
      email: `paula-${tag}@example.test`,
      package: "ppl_software",
      term: "none",
      products: [],
      startDate: addDaysIso(berlinTodayIso(), 10),
      ersteWoche: { productKey: pkv, label: null, price: 17, quantity: 20 },
      weitereErsteBestellungen: [{ productKey: "Kindersparplan", label: null, price: 20, quantity: 10 }],
    } as Parameters<typeof createOffer>[1];
    // Dieselbe Kombination Produkt + Bezeichnung nur einmal, höchstens 5 Produkte, Preis und Mindestmenge je Produkt
    const owner = { salesContactId: contact.id };
    await expect(createOffer(owner, { ...input, weitereErsteBestellungen: [{ productKey: pkv.toUpperCase(), price: 18, quantity: 10 }] }, null)).rejects.toThrow(/doppelt/);
    const sechs = Array.from({ length: 5 }, (_, i) => ({ productKey: `P${i}`, price: 10, quantity: 10 }));
    await expect(createOffer(owner, { ...input, weitereErsteBestellungen: sechs }, null)).rejects.toThrow(/Höchstens 5/);
    await expect(createOffer(owner, { ...input, weitereErsteBestellungen: [{ productKey: "Sterbegeld", price: 0, quantity: 10 }] }, null)).rejects.toThrow(/Preis je Lead.*Produkt 2/);
    await expect(createOffer(owner, { ...input, weitereErsteBestellungen: [{ productKey: "Sterbegeld", price: 10, quantity: 3 }] }, null)).rejects.toThrow(/mindestens 5.*Produkt 2/);
    const offer = await createOffer(owner, input, null);
    offers.push(offer.id);
    expect(offer.pplWeitere).toEqual([{ productKey: "Kindersparplan", label: null, price: 20, quantity: 10 }]);

    // Annahme: Anzahl je Produkt (zu wenig beim zweiten wird abgelehnt)
    const business = { company: `Agentur ${tag}`, vatId: null, confirmed: true };
    const zuWenig = await acceptOffer(offer.token, { name: "Paula Pay", ip: null, agent: "vitest", termsAccepted: true, business, ersteWoche: { quantities: [25, 3], autoRenew: true, registerNr: "D-ABCD-12345-67" } });
    expect(zuWenig).toMatchObject({ ok: false, error: expect.stringMatching(/mindestens 5 Leads Kindersparplan/) });
    const kundeId = await annehmenUndZahlungEinrichten(offer, tag, { quantity: "25", quantities: ["25", "12"], autoRenew: true, registerNr: "D-ABCD-12345-67" });
    const acc = await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } });
    expect([acc.status, acc.pplQuantity, acc.pplAutoRenew]).toEqual(["accepted", 25, true]);
    expect(acc.pplWeitere).toEqual([{ productKey: "Kindersparplan", label: null, price: 20, quantity: 12 }]);
    // Auftragsbestätigung: ein Punkt mit beiden Produkten und der Summe (425 € steuerfrei + 240 € zzgl. 19 % = 710,60 €)
    const punkt = nb(contractSummaryLines(offerSummaryInput(acc)).find((l) => l.startsWith("Erste Woche"))!);
    expect(punkt).toContain(`25 Leads ${pkv} zu je 17,00 €, zusammen 425,00 €`);
    expect(punkt).toContain("12 Leads Kindersparplan zu je 23,80 €, zusammen 285,60 €");
    expect(punkt).toContain("Zusammen 710,60 €, je Produkt eine eigene Rechnung");

    // Onboarding: je Produkt ein Bezug und eine Bestellung; die Versicherungssparte wartet auf die Registerprüfung,
    // Kindersparplan nicht (Ole, 22.12.2026): gleich abgebucht, eigene Rechnung mit 19 %
    const subs = await prisma.leadSubscription.findMany({ where: { customerId: kundeId }, include: { orders: true }, orderBy: { createdAt: "asc" } });
    expect(subs.map((x) => [x.productKey, x.label, Number(x.price), x.period, x.delivery, x.active])).toEqual([
      [pkv, `Angebot ${offer.number}`, 17, "week", "app", true],
      ["Kindersparplan", `Angebot ${offer.number}`, 20, "week", "app", true],
    ]);
    expect(subs.map((x) => x.orders.map((o) => [o.status, o.quantity, o.autoRenew]))).toEqual([[["wartet", 25, true]], [["paid", 12, true]]]);
    expect(s.invoices.map((i) => i.params.metadata.steuer)).toEqual(["steuerpflichtig"]);
    // Aufgabe „Registernummer prüfen“ zeigt auf den ersten Bezug
    const tasks = await prisma.salesTask.findMany({ where: { contactId: contact.id } });
    expect(tasks.find((t) => /Registernummer prüfen/.test(t.title))?.note).toContain(`/admin/neu/leads/ppl/bezug/${subs[0].id}`);
    // Idempotent: erneutes Anlegen legt nichts doppelt an
    const nochmal = await ersteWocheAnlegen(offer.id, kundeId);
    expect(nochmal?.alle.map((a) => a.created)).toEqual([false, false]);
    expect(await prisma.leadOrder.count({ where: { subscription: { customerId: kundeId } } })).toBe(2);

    // Registerprüfung → zur Startwoche je Produkt eine eigene Rechnung mit eigenem Steuersatz
    await prisma.customer.update({ where: { id: kundeId }, data: { vermittlerRegisterStatus: "makler", vermittlerGeprueftAt: new Date(), vermittlerGeprueftVon: "ole@test" } });
    const start = subs[0].orders[0].periodStart;
    const fr = await wartendeFreigeben(kundeId, undefined, new Date(start.getTime() + 3_600_000));
    expect(fr).toMatchObject({ released: 1, failed: 0 });
    expect(s.invoices).toHaveLength(2);
    // Reihenfolge der Abbuchungen ist egal: je Steuersatz genau eine Rechnung
    const inv1 = s.invoices.find((i) => i.params.metadata.steuer === "steuerfrei_4_11")!;
    const inv2 = s.invoices.find((i) => i.params.metadata.steuer === "steuerpflichtig")!;
    expect(inv1.params.metadata).toMatchObject({ kind: "ppl_order", steuer: "steuerfrei_4_11" });
    expect(inv1.items.map((i) => [i.price_data.unit_amount, i.tax_rates])).toEqual([[42500, ["txr_ust0_4_11"]]]);
    expect(inv2.params.metadata).toMatchObject({ kind: "ppl_order", steuer: "steuerpflichtig" });
    expect(inv2.items.map((i) => [i.price_data.unit_amount, i.tax_rates])).toEqual([[24000, ["txr_19"]]]);
    const orders = await prisma.leadOrder.findMany({ where: { subscription: { customerId: kundeId } }, include: { subscription: { select: { productKey: true } } }, orderBy: { amount: "desc" } });
    expect(orders.map((o) => [o.subscription.productKey, o.status, o.steuer, Number(o.amount), o.quantity])).toEqual([
      [pkv, "paid", "steuerfrei_4_11", 425, 25],
      ["Kindersparplan", "paid", "steuerpflichtig", 240, 12],
    ]);
    expect(new Set(orders.map((o) => o.stripeInvoiceId)).size).toBe(2);
    // Abgebucht = angezeigt
    expect(ersteWocheBetrag({ productKey: "Kindersparplan", price: 20 }, 12).brutto).toBe(285.6);
    expect(ersteBestellungSumme([{ productKey: pkv, price: 17, quantity: 25 }, { productKey: "Kindersparplan", price: 20, quantity: 12 }]).summe).toBe(710.6);
  });

  it("altes Angebot mit einem Produkt: wie bisher (ein Bezug, eine Bestellung, keine weiteren)", async () => {
    const tag = uid();
    const katze = `TKV-Katze ${tag}`;
    const contact = await prisma.salesContact.create({ data: { name: `Eins ${tag}`, email: `eins-${tag}@example.test` } });
    contacts.push(contact.id);
    const offer = await createOffer(
      { salesContactId: contact.id },
      {
        contactName: "Paula Pay",
        company: `Agentur ${tag}`,
        email: `eins-${tag}@example.test`,
        package: "ppl_software",
        term: "none",
        products: [],
        startDate: addDaysIso(berlinTodayIso(), 10),
        ersteWoche: { productKey: katze, label: null, price: 17, quantity: 20 },
      } as Parameters<typeof createOffer>[1],
      null,
    );
    offers.push(offer.id);
    expect(offer.pplWeitere).toBeNull();
    // Annahme wie bisher mit einem Feld „quantity“ (ohne quantities)
    const kundeId = await annehmenUndZahlungEinrichten(offer, tag, { quantity: 30, autoRenew: false, registerNr: "D-ABCD-12345-67" });
    const acc = await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } });
    expect([acc.pplQuantity, acc.pplAutoRenew, acc.pplWeitere]).toEqual([30, false, null]);
    const subs = await prisma.leadSubscription.findMany({ where: { customerId: kundeId }, include: { orders: true } });
    expect(subs).toHaveLength(1);
    expect([subs[0].productKey, subs[0].orders.length, subs[0].orders[0].status, subs[0].orders[0].quantity, subs[0].orders[0].autoRenew]).toEqual([katze, 1, "wartet", 30, false]);
    expect(offerSummaryInput(acc).ersteWocheWeitere).toBeUndefined();
    const punkt = nb(contractSummaryLines(offerSummaryInput(acc)).find((l) => l.startsWith("Erste Woche"))!);
    expect(punkt).toBe(
      `Erste Woche: 30 Leads ${katze} zu je 17,00 €, zusammen 510,00 €, umsatzsteuerfrei nach § 4 Nr. 11 UStG für geprüfte Versicherungsvermittler (sonst zzgl. 19 % USt.), eigene Rechnung, abgebucht nach Prüfung Ihrer Registernummer. Einmalig, ohne automatische Wiederholung. Weitere Leads bestellen Sie in der App.`,
    );
  });

  it("nur Kindersparplan (Ole, 22.12.2026): ohne Registernummer, ohne Prüfung, gleich abgebucht", async () => {
    const tag = uid();
    const contact = await prisma.salesContact.create({ data: { name: `Spar ${tag}`, email: `spar-${tag}@example.test` } });
    contacts.push(contact.id);
    const offer = await createOffer(
      { salesContactId: contact.id },
      {
        contactName: "Paula Pay",
        company: `Agentur ${tag}`,
        email: `spar-${tag}@example.test`,
        package: "ppl_software",
        term: "none",
        products: [],
        startDate: addDaysIso(berlinTodayIso(), 10),
        ersteWoche: { productKey: "Kindersparplan", label: null, price: 20, quantity: 20 },
      } as Parameters<typeof createOffer>[1],
      null,
    );
    offers.push(offer.id);
    // Annahme ohne Registernummer
    const kundeId = await annehmenUndZahlungEinrichten(offer, tag, { quantity: 15, autoRenew: true, registerNr: "" });
    const acc = await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } });
    expect([acc.status, acc.pplQuantity, acc.pplRegisterNr]).toEqual(["accepted", 15, null]);
    const kunde = await prisma.customer.findUniqueOrThrow({ where: { id: kundeId } });
    expect(kunde.vermittlerGeprueftAt).toBeNull();
    // Bestellung bezahlt (19 %), keine Aufgabe „Registernummer prüfen“
    const subs = await prisma.leadSubscription.findMany({ where: { customerId: kundeId }, include: { orders: true } });
    expect(subs.map((x) => x.orders.map((o) => [o.status, o.steuer, o.quantity]))).toEqual([[["paid", "steuerpflichtig", 15]]]);
    expect(s.invoices.map((i) => i.params.metadata.steuer)).toEqual(["steuerpflichtig"]);
    const tasks = await prisma.salesTask.findMany({ where: { contactId: contact.id } });
    expect(tasks.some((t) => /Registernummer prüfen/.test(t.title))).toBe(false);
    const punkt = nb(contractSummaryLines(offerSummaryInput(acc)).find((l) => l.startsWith("Erste Woche"))!);
    expect(punkt).toContain("eigene Rechnung, abgebucht mit der Annahme.");
    expect(punkt).not.toMatch(/Registernummer/);
  });
});
