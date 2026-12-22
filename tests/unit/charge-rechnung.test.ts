// chargeNow im Modus „Rechnung per Überweisung“ (Ole, 22.12.2026, lib/ppl/erste-woche-rechnung.ts): send_invoice mit
// Zahlungsziel, kein Einzug, Bezahlseite nur Karte, Bankverbindung im Rechnungsfuß. Stripe gemockt.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({
  invoices: [] as Record<string, unknown>[],
  finalize: [] as unknown[][],
  pays: 0,
}));

vi.mock("stripe", () => {
  class FakeStripe {
    products = { search: async () => ({ data: [] }), create: async (p: { metadata: { pg_key: string } }) => ({ id: `prod_${p.metadata.pg_key}` }) };
    tax = { registrations: { list: async () => ({ data: [{ id: "taxreg_1" }] }) } };
    accounts = { retrieveCurrent: async () => ({ settings: { invoices: { default_account_tax_ids: ["txi_pg"] } } }) };
    taxIds = { list: async () => ({ data: [] }) };
    invoices = {
      create: async (params: Record<string, unknown>) => (s.invoices.push(params), { id: "in_r1" }),
      finalizeInvoice: async (...args: unknown[]) => (s.finalize.push(args), { id: "in_r1", status: "open", total: 23800, number: "PGR-0200", hosted_invoice_url: "https://invoice.stripe.com/i/r1" }),
      pay: async () => (s.pays++, { id: "in_r1", status: "paid" }),
    };
    invoiceItems = { create: async () => ({ id: "ii_1" }) };
  }
  return { default: FakeStripe };
});
vi.mock("@/lib/prisma", () => ({ prisma: { invoiceSettings: { findUnique: async () => null } } }));

import { chargeNow } from "@/lib/billing";

beforeAll(() => {
  process.env.STRIPE_SECRET_KEY = "sk_test_mock";
  process.env.PG_BANK_IBAN = "DE89370400440532013000";
});
afterAll(() => {
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.PG_BANK_IBAN;
});
beforeEach(() => {
  s.invoices = [];
  s.finalize = [];
  s.pays = 0;
});

describe("chargeNow mit rechnung", () => {
  it("send_invoice mit Zahlungsziel, ohne Einzug, Karte als Bezahlweg, Bankverbindung im Fuß", async () => {
    const r = await chargeNow({
      stripeCustomerId: "cus_x",
      lines: [{ description: "10 Leads Kindersparplan", amountEur: 200 }],
      description: "Bestellung",
      idempotencyKey: "ppl-rechnung-o1",
      metadata: { kind: "ppl_order", order_id: "o1" },
      steuer: "steuerpflichtig",
      rechnung: { tage: 14 },
    });
    expect(r).toEqual({ invoiceId: "in_r1", status: "open", totalEur: 238, number: "PGR-0200", hostedUrl: "https://invoice.stripe.com/i/r1" });
    const inv = s.invoices[0];
    expect(inv).toMatchObject({ collection_method: "send_invoice", days_until_due: 14, auto_advance: false, payment_settings: { payment_method_types: ["card"] } });
    expect(String(inv.footer)).toContain("IBAN DE89 3704 0044 0532 0130 00");
    expect(s.finalize[0][1]).toEqual({ auto_advance: false });
    expect(s.pays).toBe(0);
  });

  it("ohne rechnung: Abbuchung wie bisher", async () => {
    const r = await chargeNow({ stripeCustomerId: "cus_x", lines: [{ description: "10 Leads", amountEur: 200 }], description: "B", idempotencyKey: "k2", metadata: {} });
    expect(s.invoices[0]).toMatchObject({ collection_method: "charge_automatically", auto_advance: true });
    expect(s.invoices[0]).not.toHaveProperty("days_until_due");
    expect(s.pays).toBe(1);
    expect(r.status).toBe("paid");
  });
});
