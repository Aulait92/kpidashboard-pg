// Lead-Bestellung: Abbuchung fehlgeschlagen → Karte oder Überweisung (Ole, 04.12.2026, Fall Kuhn).
// Stripe, Mail, Push und Datenbank gemockt; keine echten Stripe-Aufrufe.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Order = Record<string, unknown> & { id: string; status: string; subscriptionId: string };
const s = vi.hoisted(() => ({
  orders: [] as Order[],
  mails: [] as { to: string[]; subject: string; paragraphs: string[]; list?: string[]; button?: { url: string } }[],
  stripe: [] as [string, ...unknown[]][],
  invoice: { id: "in_1", status: "open", number: "PGR-0147", hosted_invoice_url: "https://invoice.stripe.com/i/x", amount_remaining: 47600, amount_due: 47600, payment_settings: { payment_method_types: null } } as Record<string, unknown>,
  push: [] as { title: string; body: string }[],
  paymentReceived: [] as string[],
  charge: { status: "failed", invoiceId: "in_2", totalEur: 476 },
}));

const sub = {
  id: "sub1",
  active: true,
  period: "week",
  price: 20,
  productKey: "pkv",
  label: "PKV",
  steuer: "steuerpflichtig",
  customerId: "c1",
  customer: {
    id: "c1",
    name: "Kuhn GA",
    stripeCustomerId: "cus_1",
    vermittlerRegisterNr: null,
    vermittlerRegisterStatus: null,
    vermittlerGeprueftAt: null,
    salesContact: null,
    users: [{ email: "kuhn@example.de" }],
    bestelltUeber: null,
  },
};

const pick = (where: Record<string, unknown>) =>
  s.orders.filter((o) =>
    Object.entries(where).every(([k, v]) => {
      if (k === "subscriptionId_periodStart") {
        const w = v as { subscriptionId: string; periodStart: Date };
        return o.subscriptionId === w.subscriptionId && (o.periodStart as Date).getTime() === w.periodStart.getTime();
      }
      if (v && typeof v === "object" && "in" in (v as object)) return ((v as { in: unknown[] }).in).includes(o[k]);
      return o[k] === v;
    }),
  );

vi.mock("@/lib/prisma", () => ({
  prisma: {
    leadOrder: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) => {
        const o = pick(where)[0];
        return o ? { ...o, subscription: sub } : null;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const o = s.orders.find((x) => x.id === where.id)!;
        Object.assign(o, data, { updatedAt: new Date() });
        return { ...o };
      },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const hits = pick(where);
        hits.forEach((o) => Object.assign(o, data));
        return { count: hits.length };
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const o = { id: `o${s.orders.length + 1}`, status: "open", stripeInvoiceId: null, zahlungHinweisAt: null, updatedAt: new Date(), ...data } as unknown as Order;
        s.orders.push(o);
        return { ...o };
      },
    },
    leadSubscription: { findUnique: async () => sub },
    lead: { updateMany: async () => ({ count: 0 }), findMany: async () => [] },
  },
}));

const fakeStripe = {
  invoices: {
    retrieve: async (id: string) => (s.stripe.push(["retrieve", id]), { ...s.invoice, id }),
    update: async (id: string, p: unknown) => (s.stripe.push(["update", id, p]), { ...s.invoice, id }),
    pay: async (id: string, p: unknown) => (s.stripe.push(["pay", id, p]), { ...s.invoice, id, status: "paid" }),
    voidInvoice: async (id: string) => (s.stripe.push(["void", id]), { ...s.invoice, id, status: "void" }),
  },
};
vi.mock("@/lib/billing", () => ({
  stripeClient: () => fakeStripe,
  billingEnabled: () => true,
  hasPaymentMethod: async () => true,
  chargeNow: async () => ({ ...s.charge }),
}));
vi.mock("@/lib/email", () => ({
  getAppUrl: () => "https://app.example",
  sendCustomerMail: async (m: (typeof s.mails)[number]) => (s.mails.push(m), { ok: true }),
}));
vi.mock("@/lib/offer-links", () => ({ customerGreeting: async () => "Guten Tag," }));
vi.mock("@/lib/push", () => ({ sendToAdmins: async (p: { title: string; body: string }) => (s.push.push(p), {}) }));
vi.mock("@/lib/audit", () => ({ audit: async () => {} }));
vi.mock("@/lib/monitoring", () => ({ reportError: () => {} }));
vi.mock("@/lib/ppl/engine", () => ({ redistributeParked: async () => {} }));
vi.mock("@/lib/ppl/storno", () => ({ openCredits: async () => ({ leadIds: [], amount: 0 }) }));
vi.mock("@/lib/pause", () => ({ markPaymentReceived: async (id: string) => void s.paymentReceived.push(id) }));

import { bankVerbindung, hinweisMail, ueberweisungEingegangen, ueberweisungGewaehlt, zahlungFehlgeschlagen, zahlungsAnsicht } from "@/lib/ppl/zahlung-alternativ";
import { orderInvoiceEvent, placeOrder } from "@/lib/ppl/orders";
import { hatGedankenstrich } from "@/lib/gedankenstriche";
import { weekRange } from "@/lib/ppl/periods";

const BANK = { PG_BANK_IBAN: "DE89 3704 0044 0532 0130 00", PG_BANK_BIC: "cobadeffxxx", PG_BANK_NAME: "Commerzbank" };
const order = (o: Partial<Order> = {}): Order => {
  const x = { id: "o1", subscriptionId: "sub1", status: "failed", quantity: 20, amount: 400, periodStart: new Date("2026-12-07T00:00:00Z"), stripeInvoiceId: "in_1", invoiceNumber: null, invoiceUrl: null, invoiceTotal: null, zahlungHinweisAt: null, autoRenew: true, updatedAt: new Date(), ...o } as Order;
  s.orders.push(x);
  return x;
};

beforeEach(() => {
  s.orders = [];
  s.mails = [];
  s.stripe = [];
  s.push = [];
  s.paymentReceived = [];
  s.invoice = { id: "in_1", status: "open", number: "PGR-0147", hosted_invoice_url: "https://invoice.stripe.com/i/x", amount_remaining: 47600, amount_due: 47600, payment_settings: { payment_method_types: null } };
  Object.assign(process.env, BANK);
});
afterEach(() => {
  for (const k of Object.keys(BANK)) delete process.env[k];
});

describe("Ansicht (rein)", () => {
  it("Bankverbindung nur mit gültiger IBAN, lesbar formatiert", () => {
    expect(bankVerbindung({})).toBeNull();
    expect(bankVerbindung({ PG_BANK_IBAN: "kaputt" })).toBeNull();
    expect(bankVerbindung(BANK)).toEqual({ inhaber: "Ole Kannapinn UG (haftungsbeschränkt)", iban: "DE89 3704 0044 0532 0130 00", bic: "COBADEFFXXX", bank: "Commerzbank" });
  });

  it("fehlgeschlagen → Karte und Überweisung; ohne Bankdaten nur Karte; bezahlt → nichts", () => {
    const o = { status: "failed", invoiceUrl: "https://pay", invoiceNumber: "PGR-0147", invoiceTotal: 476 };
    const a = zahlungsAnsicht(o, bankVerbindung(BANK))!;
    expect(a.karteUrl).toBe("https://pay");
    expect(a.ueberweisung).toMatchObject({ zweck: "PGR-0147", betrag: 476, iban: "DE89 3704 0044 0532 0130 00" });
    expect(zahlungsAnsicht(o, null)!.ueberweisung).toBeNull();
    expect(zahlungsAnsicht({ ...o, status: "ueberweisung" }, null)!.status).toBe("ueberweisung");
    expect(zahlungsAnsicht({ ...o, status: "paid" }, bankVerbindung(BANK))).toBeNull();
  });

  it("Mail: Sie-Form, beide Wege, keine Gedankenstriche", () => {
    const a = zahlungsAnsicht({ status: "failed", invoiceUrl: "https://pay", invoiceNumber: "PGR-0147", invoiceTotal: 476 }, bankVerbindung(BANK))!;
    const m = hinweisMail({ greeting: "Guten Tag,", quantity: 20, periodStart: new Date("2026-12-07T00:00:00Z"), karteUrl: a.karteUrl, ueberweisung: a.ueberweisung, appUrl: "https://app" });
    const all = [m.subject, ...m.paragraphs, ...(m.list ?? [])].join("\n");
    expect(m.button).toEqual({ label: "Mit Karte bezahlen", url: "https://pay" });
    expect(all).toContain("Verwendungszweck: PGR-0147");
    expect(all).toContain("476,00");
    expect(all).toContain("Ihre Bestellung");
    expect(hatGedankenstrich(all)).toBe(false);
  });
});

describe("Fehlschlag: Rechnung auf Karte, Mail einmal", () => {
  it("speichert Bezahlseite, stellt auf Karte und mailt genau einmal", async () => {
    order();
    expect(await zahlungFehlgeschlagen("o1")).toEqual({ mail: true });
    expect(s.stripe).toContainEqual(["update", "in_1", { payment_settings: { payment_method_types: ["card"] } }]);
    expect(s.orders[0]).toMatchObject({ invoiceUrl: "https://invoice.stripe.com/i/x", invoiceNumber: "PGR-0147", invoiceTotal: 476 });
    expect(s.mails).toHaveLength(1);
    expect(s.mails[0].to).toEqual(["kuhn@example.de"]);
    expect(s.mails[0].button?.url).toBe("https://invoice.stripe.com/i/x");
    // Webhook kommt danach noch einmal: keine zweite Mail
    expect(await zahlungFehlgeschlagen("o1")).toEqual({ mail: false });
    await orderInvoiceEvent("o1", false, "in_1");
    expect(s.mails).toHaveLength(1);
    expect(s.push.at(-1)?.body).toContain("Karte und Überweisung");
  });

  it("Webhook payment_failed überschreibt weder „Überweisung ausstehend“ noch „bezahlt“", async () => {
    order({ status: "ueberweisung" });
    await orderInvoiceEvent("o1", false, "in_1");
    expect(s.orders[0].status).toBe("ueberweisung");
    s.orders[0].status = "paid";
    await orderInvoiceEvent("o1", false, "in_1");
    expect(s.orders[0].status).toBe("paid");
  });

  it("invoice.paid nach Fehlschlag (Karte über die Bezahlseite) → bezahlt", async () => {
    order({ status: "ueberweisung" });
    await orderInvoiceEvent("o1", true, "in_1");
    expect(s.orders[0].status).toBe("paid");
  });

  it("Rückmeldung zu einer ersetzten Rechnung wird ignoriert", async () => {
    order({ status: "open", stripeInvoiceId: "in_neu" });
    await orderInvoiceEvent("o1", false, "in_alt");
    expect(s.orders[0].status).toBe("open");
  });
});

describe("Überweisung", () => {
  it("Kunde wählt Überweisung → Status ueberweisung, Stripe versucht nicht weiter", async () => {
    order({ invoiceUrl: "https://pay", invoiceNumber: "PGR-0147", invoiceTotal: 476 });
    expect(await ueberweisungGewaehlt("o1")).toEqual({ ok: true });
    expect(s.orders[0].status).toBe("ueberweisung");
    expect(s.stripe).toContainEqual(["update", "in_1", { auto_advance: false }]);
    expect(s.push[0].title).toContain("Überweisung");
  });

  it("ohne Bankdaten keine Überweisung", async () => {
    for (const k of Object.keys(BANK)) delete process.env[k];
    order({ invoiceUrl: "https://pay", invoiceNumber: "PGR-0147", invoiceTotal: 476 });
    expect((await ueberweisungGewaehlt("o1")).ok).toBe(false);
    expect(s.orders[0].status).toBe("failed");
  });

  it("Admin: Überweisung eingegangen → Stripe paid_out_of_band, bezahlt, Verzug geprüft", async () => {
    order({ status: "ueberweisung", invoiceNumber: "PGR-0147", invoiceTotal: 476 });
    expect(await ueberweisungEingegangen("o1")).toEqual({ ok: true });
    expect(s.stripe).toContainEqual(["pay", "in_1", { paid_out_of_band: true }]);
    expect(s.orders[0].status).toBe("paid");
    expect(s.paymentReceived).toEqual(["cus_1"]);
  });

  it("Admin: Rechnung schon storniert → Fehler, Bestellung bleibt", async () => {
    s.invoice.status = "void";
    order({ status: "ueberweisung" });
    expect((await ueberweisungEingegangen("o1")).ok).toBe(false);
    expect(s.orders[0].status).toBe("ueberweisung");
  });
});

describe("Neue Abbuchung storniert die alte offene Rechnung", () => {
  it("Erneut abbuchen: alte Rechnung void, neue Rechnung, Hinweis zurückgesetzt", async () => {
    const now = new Date("2026-12-04T12:00:00Z");
    order({ periodStart: weekRange(now, 1).start, stripeInvoiceId: "in_1", invoiceUrl: "https://alt", zahlungHinweisAt: now });
    s.charge = { status: "paid", invoiceId: "in_2", totalEur: 476 };
    const r = await placeOrder({ subscriptionId: "sub1", weekOffset: 1, quantity: 20, autoRenew: true, now });
    expect(r.ok).toBe(true);
    expect(s.stripe).toContainEqual(["void", "in_1"]);
    expect(s.orders[0]).toMatchObject({ status: "paid", stripeInvoiceId: "in_2", invoiceUrl: null, zahlungHinweisAt: null });
  });

  it("während die Überweisung aussteht, keine zweite Abbuchung", async () => {
    const now = new Date("2026-12-04T12:00:00Z");
    order({ periodStart: weekRange(now, 1).start, status: "ueberweisung" });
    const r = await placeOrder({ subscriptionId: "sub1", weekOffset: 1, quantity: 20, autoRenew: true, now });
    expect(r.ok).toBe(false);
    expect(s.stripe.find((c) => c[0] === "void")).toBeUndefined();
  });

  it("Abbuchung scheitert → Kunde bekommt Karte und Überweisung", async () => {
    const now = new Date("2026-12-04T12:00:00Z");
    s.charge = { status: "failed", invoiceId: "in_1", totalEur: 476 };
    const r = await placeOrder({ subscriptionId: "sub1", weekOffset: 1, quantity: 20, autoRenew: true, now });
    expect(r).toMatchObject({ ok: false });
    expect(s.orders[0]).toMatchObject({ status: "failed", stripeInvoiceId: "in_1", invoiceNumber: "PGR-0147" });
    expect(s.mails).toHaveLength(1);
  });
});
