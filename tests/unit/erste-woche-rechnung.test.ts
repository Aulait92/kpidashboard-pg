// Wartende erste Woche per Rechnung mit Überweisung (Ole, 22.12.2026, Fälle ARAG Saado und Valtureon):
// Regeln (Registerprüfung, Kindersparplan), Betrag und Steuer, Idempotenz (Doppelklick, gleichzeitige Aufrufe),
// Bestellkonto, Fehler, Mailtext und die automatische Abrechnung in wartendeFreigeben bei gewählter Überweisung.
// Stripe (chargeNow), Datenbank, Mail und Push gemockt; keine echten Stripe-Aufrufe, keine Mails.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Kunde = {
  id: string;
  name: string;
  stripeCustomerId: string | null;
  vermittlerRegisterNr: string | null;
  vermittlerRegisterStatus: string | null;
  vermittlerGeprueftAt: Date | null;
  bankTransferDays: number;
  zahltPerUeberweisung: boolean;
  salesContact: { id: string; name: string } | null;
  users: { email: string }[];
  bestelltUeber: Kunde | null;
};
type Order = {
  id: string;
  subscriptionId: string;
  status: string;
  periodStart: Date;
  periodEnd: Date;
  quantity: number;
  autoRenew: boolean;
  lieferWochen: number | null;
  createdAt: Date;
  stripeInvoiceId: string | null;
  [k: string]: unknown;
};

const s = vi.hoisted(() => ({
  orders: [] as Order[],
  subs: {} as Record<string, { id: string; active: boolean; period: string; productKey: string; label: string | null; price: number; steuer: string | null; customerId: string; customer: unknown }>,
  charges: [] as { lines: { description: string; amountEur: number }[]; steuer?: string; rechnung?: { tage: number }; stripeCustomerId: string; metadata: Record<string, string>; idempotencyKey: string }[],
  chargeFail: false,
  hasPm: false,
  offer: null as null | { number: string; bankTransferDays: number },
  mails: [] as { to: string[]; subject: string; paragraphs: string[]; list?: string[] }[],
  audits: [] as { action: string; details: Record<string, unknown> }[],
  push: [] as { title: string; body: string }[],
  placed: [] as string[],
  bankIban: "DE89370400440532013000" as string | undefined,
}));

const match = (o: Order, where: Record<string, unknown>) =>
  Object.entries(where).every(([k, v]) => {
    if (k === "subscriptionId_periodStart") {
      const w = v as { subscriptionId: string; periodStart: Date };
      return o.subscriptionId === w.subscriptionId && o.periodStart.getTime() === w.periodStart.getTime();
    }
    if (k === "subscription" || k === "OR") return true;
    return o[k] === v;
  });

vi.mock("@/lib/prisma", () => ({
  prisma: {
    leadOrder: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) => {
        const o = s.orders.find((x) => match(x, where));
        return o ? { ...o, subscription: s.subs[o.subscriptionId] } : null;
      },
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        s.orders.filter((o) => match(o, where)).map((o) => ({ ...o, subscription: { productKey: s.subs[o.subscriptionId].productKey } })),
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const o = s.orders.find((x) => x.id === where.id)!;
        Object.assign(o, data);
        return { ...o };
      },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const hits = s.orders.filter((o) => match(o, where));
        hits.forEach((o) => Object.assign(o, data));
        return { count: hits.length };
      },
    },
    customer: {
      findUnique: async ({ where }: { where: { id: string } }) => Object.values(s.subs).map((x) => x.customer as Kunde).find((c) => c.id === where.id) ?? null,
    },
    offer: { findFirst: async () => s.offer },
  },
}));

const brutto = (lines: { amountEur: number }[], steuer?: string) =>
  lines.reduce((a, l) => a + Math.round(l.amountEur * 100) + (steuer === "steuerpflichtig" ? Math.round(l.amountEur * 19) : 0), 0) / 100;

vi.mock("@/lib/billing", () => ({
  billingEnabled: () => true,
  stripeClient: () => ({}),
  hasPaymentMethod: async () => s.hasPm,
  ensureStripeCustomerFor: async (id: string) => `cus_neu_${id}`,
  chargeNow: async (o: (typeof s.charges)[number]) => {
    s.charges.push(o);
    await new Promise((r) => setTimeout(r, 5));
    if (s.chargeFail) throw new Error("Stripe nicht erreichbar");
    return { invoiceId: `in_${s.charges.length}`, status: "open", totalEur: brutto(o.lines, o.steuer), number: `PGR-02${s.charges.length}`, hostedUrl: "https://invoice.stripe.com/i/x" };
  },
}));
vi.mock("@/lib/email", () => ({
  getAppUrl: () => "https://app.example.de",
  sendCustomerMail: async (m: (typeof s.mails)[number]) => (s.mails.push(m), { ok: true }),
}));
vi.mock("@/lib/offer-links", () => ({ customerGreeting: async () => "Guten Tag Frau Muster," }));
vi.mock("@/lib/push", () => ({ sendToAdmins: async (p: { title: string; body: string }) => (s.push.push(p), {}) }));
vi.mock("@/lib/audit", () => ({ audit: async (action: string, o: { details: Record<string, unknown> }) => void s.audits.push({ action, details: o.details }) }));
vi.mock("@/lib/monitoring", () => ({ reportError: () => {} }));
vi.mock("@/lib/ppl/storno", () => ({ openCredits: async () => ({ leadIds: [], amount: 0 }) }));
vi.mock("@/lib/ppl/orders", () => ({
  placeOrder: async (o: { subscriptionId: string }) => (s.placed.push(o.subscriptionId), { ok: true, orderId: "x" }),
  orderInvoiceEvent: async () => {},
}));

import { ERST_REGISTER_PRUEFEN, perRechnungMoeglich, rechnungsMail, rechnungsWoche, wartendePerRechnung } from "@/lib/ppl/erste-woche-rechnung";
import { wartendeFreigeben } from "@/lib/ppl/erste-woche";
import { bankVerbindung } from "@/lib/ppl/zahlung-alternativ";
import { weekRange } from "@/lib/ppl/periods";
import { hatGedankenstrich } from "@/lib/gedankenstriche";

// Dienstag, 22.12.2026, mittags
const NOW = new Date("2026-12-22T11:00:00Z");
const WOCHE = weekRange(NOW);

const kunde = (id: string, over: Partial<Kunde> = {}): Kunde => ({
  id,
  name: `Kunde ${id}`,
  stripeCustomerId: `cus_${id}`,
  vermittlerRegisterNr: "D-ABCD-EFGHI-12",
  vermittlerRegisterStatus: "vertreter",
  vermittlerGeprueftAt: null,
  bankTransferDays: 14,
  zahltPerUeberweisung: true,
  salesContact: { id: "sc1", name: "Frau Muster" },
  users: [{ email: `${id}@example.de` }],
  bestelltUeber: null,
  ...over,
});

function anlegen(productKey: string, k: Kunde, over: Partial<Order> = {}, price = 25) {
  const n = Object.keys(s.subs).length + 1;
  const subId = `sub${n}`;
  s.subs[subId] = { id: subId, active: true, period: "week", productKey, label: null, price, steuer: null, customerId: k.id, customer: k };
  const o: Order = {
    id: `o${n}`,
    subscriptionId: subId,
    status: "wartet",
    periodStart: WOCHE.start,
    periodEnd: WOCHE.end,
    quantity: 10,
    autoRenew: false,
    lieferWochen: null,
    createdAt: new Date("2026-12-20T10:00:00Z"),
    stripeInvoiceId: null,
    ...over,
  };
  s.orders.push(o);
  return o;
}

beforeEach(() => {
  s.orders = [];
  s.subs = {};
  s.charges = [];
  s.chargeFail = false;
  s.hasPm = false;
  s.offer = null;
  s.mails = [];
  s.audits = [];
  s.push = [];
  s.placed = [];
  process.env.PG_BANK_IBAN = "DE89370400440532013000";
  process.env.PG_BANK_INHABER = "Performance Growth GmbH";
});

describe("perRechnungMoeglich", () => {
  it("Versicherungssparte erst nach Registerprüfung, Kindersparplan und steuerpflichtige Produkte ohne", () => {
    expect(perRechnungMoeglich({ status: "wartet", productKey: "Privatschutz", zahlerGeprueftAt: null })).toEqual({ ok: false, grund: ERST_REGISTER_PRUEFEN });
    expect(perRechnungMoeglich({ status: "wartet", productKey: "Privatschutz", zahlerGeprueftAt: new Date() })).toEqual({ ok: true });
    expect(perRechnungMoeglich({ status: "wartet", productKey: "Kindersparplan", zahlerGeprueftAt: null })).toEqual({ ok: true });
    expect(perRechnungMoeglich({ status: "wartet", productKey: "Privatschutz", steuer: "steuerpflichtig", zahlerGeprueftAt: null })).toEqual({ ok: true });
    expect(perRechnungMoeglich({ status: "paid", productKey: "Kindersparplan" }).ok).toBe(false);
  });
  it("vergangene Startwoche rückt auf die laufende, spätere bleibt", () => {
    const alt = new Date(WOCHE.start.getTime() - 14 * 86_400_000);
    expect(rechnungsWoche(alt, NOW)).toMatchObject({ start: WOCHE.start, verschoben: true });
    const spaeter = weekRange(NOW, 2).start;
    expect(rechnungsWoche(spaeter, NOW)).toMatchObject({ start: spaeter, verschoben: false });
  });
});

describe("wartendePerRechnung", () => {
  it("Privatschutz, geprüft: steuerfreie Rechnung mit Zahlungsziel, Stand „ueberweisung“, Mail mit Bankverbindung, Audit", async () => {
    const o = anlegen("Privatschutz", kunde("arag", { vermittlerGeprueftAt: new Date("2026-12-21T10:00:00Z") }));
    const r = await wartendePerRechnung(o.id, { role: "ADMIN" }, NOW);
    expect(r).toEqual({ ok: true, erstellt: true });
    expect(s.charges).toHaveLength(1);
    const c = s.charges[0];
    expect(c.rechnung).toEqual({ tage: 14 });
    expect(c.steuer).toBe("steuerfrei_4_11");
    expect(c.stripeCustomerId).toBe("cus_arag");
    expect(c.idempotencyKey).toBe(`ppl-rechnung-${o.id}`);
    expect(c.metadata).toMatchObject({ kind: "ppl_order", order_id: o.id });
    expect(c.lines).toEqual([{ description: expect.stringContaining("10 Leads Privatschutz, Woche"), amountEur: 250 }]);
    expect(o).toMatchObject({ status: "ueberweisung", stripeInvoiceId: "in_1", invoiceNumber: "PGR-021", invoiceTotal: 250, amount: 250, steuer: "steuerfrei_4_11" });
    expect(o.zahlungHinweisAt).toEqual(NOW);
    expect(s.mails).toHaveLength(1);
    expect(s.mails[0].to).toEqual(["arag@example.de"]);
    expect(s.mails[0].list).toContain("IBAN: DE89 3704 0044 0532 0130 00");
    expect(s.mails[0].list).toContain("Verwendungszweck: PGR-021");
    expect(s.audits.map((a) => a.action)).toEqual(["ppl.order.rechnung"]);
    expect(s.audits[0].details).toMatchObject({ brutto: 250, zahlungsziel: 14, steuer: "steuerfrei_4_11" });
  });

  it("Kindersparplan ohne Prüfung: 19 % USt.", async () => {
    const o = anlegen("Kindersparplan", kunde("valt"), {}, 20);
    const r = await wartendePerRechnung(o.id, undefined, NOW);
    expect(r.ok).toBe(true);
    expect(s.charges[0].steuer).toBe("steuerpflichtig");
    expect(o.invoiceTotal).toBe(238);
    expect(o.amount).toBe(200);
  });

  it("Versicherungssparte ohne Prüfung: keine Rechnung, klare Meldung", async () => {
    const o = anlegen("Privatschutz", kunde("arag"));
    expect(await wartendePerRechnung(o.id, undefined, NOW)).toEqual({ ok: false, error: ERST_REGISTER_PRUEFEN });
    expect(s.charges).toHaveLength(0);
    expect(o.status).toBe("wartet");
  });

  it("Doppelklick und gleichzeitige Aufrufe: genau eine Rechnung", async () => {
    const o = anlegen("Kindersparplan", kunde("valt"));
    const [a, b] = await Promise.all([wartendePerRechnung(o.id, undefined, NOW), wartendePerRechnung(o.id, undefined, NOW)]);
    const c = await wartendePerRechnung(o.id, undefined, NOW);
    expect(s.charges).toHaveLength(1);
    expect([a, b, c].filter((x) => x.ok && x.erstellt)).toHaveLength(1);
    expect([a, b, c].filter((x) => !x.ok)).toEqual([]);
    expect(s.mails).toHaveLength(1);
  });

  it("Stripe-Fehler: Bestellung wartet weiter (alte Woche), Meldung, erneuter Versuch klappt", async () => {
    const alt = new Date(WOCHE.start.getTime() - 7 * 86_400_000);
    const o = anlegen("Kindersparplan", kunde("valt"), { periodStart: alt, periodEnd: new Date(alt.getTime() + 7 * 86_400_000 - 1) });
    s.chargeFail = true;
    const r = await wartendePerRechnung(o.id, undefined, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("Stripe nicht erreichbar");
    expect(o.status).toBe("wartet");
    expect(o.periodStart).toEqual(alt);
    s.chargeFail = false;
    expect((await wartendePerRechnung(o.id, undefined, NOW)).ok).toBe(true);
    expect(o.status).toBe("ueberweisung");
    expect(o.periodStart).toEqual(WOCHE.start);
  });

  it("ohne Bankverbindung: keine Rechnung", async () => {
    delete process.env.PG_BANK_IBAN;
    const o = anlegen("Kindersparplan", kunde("valt"));
    const r = await wartendePerRechnung(o.id, undefined, NOW);
    expect(r.ok).toBe(false);
    expect(s.charges).toHaveLength(0);
  });

  it("Bestellkonto: Rechnung, Zahlungsziel und Prüfung beim Hauptkunden, Positionstext nennt den Partner", async () => {
    const haupt = kunde("haupt", { vermittlerGeprueftAt: new Date(), bankTransferDays: 30, users: [{ email: "haupt@example.de" }] });
    const partner = kunde("partner", { name: "Partner Müller", stripeCustomerId: null, vermittlerGeprueftAt: null, bestelltUeber: haupt });
    const o = anlegen("Privatschutz", partner);
    const r = await wartendePerRechnung(o.id, undefined, NOW);
    expect(r.ok).toBe(true);
    expect(s.charges[0]).toMatchObject({ stripeCustomerId: "cus_haupt", steuer: "steuerfrei_4_11", rechnung: { tage: 30 } });
    expect(s.charges[0].lines[0].description).toContain("für Partner Müller");
    expect(s.mails[0].to).toEqual(["haupt@example.de"]);
  });
});

describe("rechnungsMail", () => {
  it("Sie-Form, ohne Gedankenstriche, mit Zahlungsziel und Verwendungszweck", () => {
    const m = rechnungsMail({ greeting: "Guten Tag,", quantity: 10, periodStart: WOCHE.start, rechnungsNr: "PGR-0200", betrag: 238, tage: 14, bank: bankVerbindung()!, rechnungUrl: "https://x", appUrl: "https://app" });
    const text = [m.subject, ...m.paragraphs, ...(m.list ?? [])].join("\n");
    expect(hatGedankenstrich(text)).toBe(false);
    expect(text).toContain("innerhalb von 14 Tagen");
    expect(text).toContain("Verwendungszweck: PGR-0200");
    expect(text).not.toMatch(/\bdu\b|\bdein/i);
  });
});

describe("wartendeFreigeben mit gewählter Überweisung", () => {
  it("ohne Zahlungsart: Kindersparplan sofort per Rechnung, ungeprüfte Versicherungssparte wartet", async () => {
    s.offer = { number: "PG-2026-0189", bankTransferDays: 21 };
    const k = kunde("valt");
    const spar = anlegen("Kindersparplan", k);
    const priv = anlegen("Privatschutz", k, { periodStart: weekRange(NOW, 1).start, periodEnd: weekRange(NOW, 1).end });
    const r = await wartendeFreigeben("valt", { role: "system" }, NOW);
    expect(r).toEqual({ released: 1, waiting: 1, failed: 0, reason: "Registernummer noch nicht geprüft" });
    expect(spar.status).toBe("ueberweisung");
    expect(priv.status).toBe("wartet");
    expect(s.charges[0].rechnung).toEqual({ tage: 21 });
    expect(s.placed).toHaveLength(0);
    // Zweiter Lauf (Cron): nichts doppelt
    await wartendeFreigeben("valt", { role: "system" }, NOW);
    expect(s.charges).toHaveLength(1);
  });

  it("nach der Registerprüfung: Versicherungssparte per Rechnung", async () => {
    const k = kunde("arag", { vermittlerGeprueftAt: new Date("2026-12-22T09:00:00Z") });
    const o = anlegen("Privatschutz", k);
    const r = await wartendeFreigeben("arag", { role: "system" }, NOW);
    expect(r.released).toBe(1);
    expect(o.status).toBe("ueberweisung");
    expect(s.charges[0].steuer).toBe("steuerfrei_4_11");
  });

  it("Zahlungsart vorhanden: Abbuchung wie bisher, keine Rechnung", async () => {
    s.hasPm = true;
    const k = kunde("arag", { vermittlerGeprueftAt: new Date() });
    anlegen("Privatschutz", k);
    await wartendeFreigeben("arag", { role: "system" }, NOW);
    expect(s.charges).toHaveLength(0);
    expect(s.placed).toHaveLength(1);
  });

  it("keine Überweisung gewählt und keine Zahlungsart: wartet wie bisher", async () => {
    const k = kunde("x", { zahltPerUeberweisung: false, vermittlerGeprueftAt: new Date() });
    const o = anlegen("Privatschutz", k);
    const r = await wartendeFreigeben("x", { role: "system" }, NOW);
    expect(r.reason).toBe("Zahlungsart fehlt");
    expect(o.status).toBe("wartet");
    expect(s.charges).toHaveLength(0);
  });
});
