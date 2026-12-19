// „Einrichtung zurücksetzen“ (lib/einrichtung-zuruecksetzen.ts): nur interne Testkunden, setzt genau die Merker zurück,
// die der Ablauf als erledigt wertet, und lässt Verbindungen, Leads und Nachrichten stehen.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { st, rec } = vi.hoisted(() => {
  const st = { calls: [] as { op: string; args: unknown }[], customer: null as Record<string, unknown> | null, audit: [] as unknown[] };
  const rec = (op: string) => (args: unknown) => {
    st.calls.push({ op, args });
    return Promise.resolve({ count: 0 });
  };
  return { st, rec };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    customer: { findUnique: async () => st.customer, update: rec("customer.update") },
    onboarding: { update: rec("onboarding.update") },
    erstinformation: { updateMany: rec("erstinformation.updateMany") },
    agentConfig: { updateMany: rec("agentConfig.updateMany") },
    user: { findMany: async () => [{ id: "u1" }], updateMany: rec("user.updateMany") },
    deviceToken: { deleteMany: rec("deviceToken.deleteMany") },
    pushSubscription: { deleteMany: rec("pushSubscription.deleteMany") },
    offer: { findUnique: async () => null },
    lead: { deleteMany: rec("lead.deleteMany") },
    message: { deleteMany: rec("message.deleteMany") },
    whatsAppAccount: { update: rec("whatsAppAccount.update") },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));
vi.mock("@/lib/audit", () => ({ audit: async (...a: unknown[]) => void st.audit.push(a) }));
vi.mock("@/lib/mail/vorlagen", () => ({ vorlagenAufAnsprache: rec("vorlagenAufAnsprache") }));
vi.mock("@/lib/onboarding", () => ({
  loadOnboarding: async () => ({ offerId: null }),
  onboardingChecklist: () => [],
  customerExtras: async () => ({ appDone: false, provisionDone: false }),
  customerSetupProgress: () => ({
    steps: ["questionnaire", "provision", "erstinfo", "serviceMails", "policenGesundheit", "beratungsdoku", "app", "whatsapp"].map((key) => ({ key, done: key === "whatsapp" })),
  }),
}));

import { darfZuruecksetzen, einrichtungZuruecksetzen, skipsOhneSelbst } from "@/lib/einrichtung-zuruecksetzen";

const kunde = (plan: string) => ({
  name: "Agentur Peter Pan",
  plan,
  leadAddress: "du",
  provisionCheckedAt: new Date(),
  provisionRates: { hausrat: 0.3 },
  vollmachtVersand: "whatsapp",
  mailAblauf: { bestaetigtAt: "2026-12-01T10:00:00.000Z" },
  policenAvvZugestimmtAt: new Date(),
  policenAvvVersion: "b-2026-11-17",
  beratungsdokuAn: true,
  onboarding: {
    id: "ob1",
    liveAt: new Date(),
    status: "live",
    stepSkips: { calendar: { at: "x", reason: "gesellschaft" }, policenGesundheit: { at: "x", reason: "nicht_noetig" }, app: { at: "x", reason: "admin" }, assistent: { at: "x", reason: "gesehen" } },
    questionnaire: { angabenTeile: ["name"] },
    questionnaireAt: new Date(),
    appSkippedAt: new Date(),
  },
});
const daten = (op: string) => (st.calls.find((c) => c.op === op)?.args as { data: Record<string, unknown> } | undefined)?.data;

describe("Einrichtung zurücksetzen", () => {
  beforeEach(() => {
    st.calls = [];
    st.audit = [];
  });

  it("nur interne Testkunden (plan internal)", async () => {
    expect(darfZuruecksetzen({ plan: "internal" })).toBe(true);
    expect(darfZuruecksetzen({ plan: "software" })).toBe(false);
    expect(darfZuruecksetzen(null)).toBe(false);
    st.customer = kunde("software");
    const r = await einrichtungZuruecksetzen("c1", { id: "admin" });
    expect(r.ok).toBe(false);
    expect(st.calls).toEqual([]);
    expect(st.audit).toEqual([]);
  });

  it("Überspringen nur der Selbst-Schritte fällt weg, Kalender und Co. bleiben", () => {
    expect(skipsOhneSelbst({ calendar: 1, whatsapp: 2, calendarEinladung: 3, app: 4, policenGesundheit: 5, provision: 6, einwaende: 7 })).toEqual({ calendar: 1, whatsapp: 2, calendarEinladung: 3 });
    expect(skipsOhneSelbst({ app: 1 })).toBeNull();
    expect(skipsOhneSelbst(null)).toBeNull();
  });

  it("setzt alle Merker der Selbst-Schritte zurück, trennt keine Verbindung, löscht keine Leads", async () => {
    st.customer = kunde("internal");
    const r = await einrichtungZuruecksetzen("c1", { id: "admin", email: "ole@x" });
    expect(r).toMatchObject({ ok: true, offen: 7, gesamt: 7, nochErledigt: [] });

    const ob = daten("onboarding.update")!;
    expect(ob).toMatchObject({ questionnaireAt: null, appSkippedAt: null, liveAt: null, status: "running", stepSkips: { calendar: { at: "x", reason: "gesellschaft" } } });
    expect(ob.questionnaire).toBeDefined();
    expect(ob).not.toHaveProperty("websiteInfo");
    expect(ob).not.toHaveProperty("metaAccessAt");

    expect(daten("customer.update")).toMatchObject({
      provisionCheckedAt: null,
      vollmachtVersand: null,
      policenAvvZugestimmtAt: null,
      policenAvvVersion: null,
      policenAvvSpaeter: 0,
      beratungsdokuAn: false,
      beratungsdokuGefragtAt: null,
    });
    expect(daten("customer.update")).not.toHaveProperty("mailFeaturesOff");
    expect(daten("erstinformation.updateMany")).toMatchObject({ name: null, telefon: null, anschrift: null, registerNummer: null, bestaetigtAt: null, statusAt: null, fileName: null });
    expect(daten("erstinformation.updateMany")).not.toHaveProperty("token");
    expect(daten("agentConfig.updateMany")).toEqual({ allowPhone: true, allowOnsite: false });
    expect(daten("user.updateMany")).toEqual({ appLoginAt: null });
    expect(st.calls.map((c) => c.op)).toContain("deviceToken.deleteMany");
    // Ansprache zurück auf „sie“, Vorlagen ziehen mit
    expect(st.calls.some((c) => c.op === "customer.update" && (c.args as { data: { leadAddress?: string } }).data.leadAddress === "sie")).toBe(true);
    expect(st.calls.map((c) => c.op)).toContain("vorlagenAufAnsprache");
    // Nichts an Leads, Nachrichten, WhatsApp
    expect(st.calls.map((c) => c.op)).not.toEqual(expect.arrayContaining(["lead.deleteMany"]));
    expect(st.calls.filter((c) => /lead|message|whatsApp/.test(c.op))).toEqual([]);
    // Protokoll mit Vorher-Werten
    expect(st.audit[0]).toEqual(["einrichtung.zurueckgesetzt", expect.objectContaining({ customerId: "c1", details: expect.objectContaining({ vorher: expect.objectContaining({ status: "live", leadAddress: "du" }) }) })]);
  });
});
