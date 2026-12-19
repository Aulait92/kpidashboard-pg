// Ersatzkette in den Erinnerungen (Ole, 19.12.2026, Fall Barg, lib/whatsapp/reminders.ts): WhatsApp zugestellt → kein
// Ersatz; WhatsApp scheitert bzw. kein Chat → Ersatz greift, obwohl die 15-Minuten-Erinnerung vorher beansprucht wird.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  termine: [] as Record<string, unknown>[],
  conv: null as null | Record<string, unknown>,
  wa: vi.fn(),
  ersatz: vi.fn(async () => ({ status: "erledigt", mail: "gesendet", sms: "gesendet", zugestellt: true })),
  mail: vi.fn(async () => ({ sent: true })),
  updates: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    appointment: {
      findMany: async () => h.termine,
      updateMany: async () => ({ count: 1 }),
      update: async ({ data }: { data: Record<string, unknown> }) => void h.updates.push(data),
    },
    conversation: { findUnique: async () => h.conv },
    lead: { findUnique: async () => ({ source: null, formData: null, name: "Max Barg", tkvUmfang: null }) },
    customer: { findUnique: async () => ({ leadAddress: "sie", name: "Agentur Barg" }) },
  },
}));
vi.mock("@/lib/lead-anrede", () => ({
  ansprechpartner: async () => ({ kontakt: { fullName: "Max Barg", salutation: "Herr" }, vermittler: { name: "Jan Barg", anrede: "Herr" }, advisor: "Jan Barg", firm: "Agentur Barg" }),
}));
vi.mock("@/lib/calendar/lead-email", () => ({ sendLeadEmail: h.mail }));
vi.mock("@/lib/termin-ersatz-server", () => ({ terminZu: async (o: { appointmentId?: string }) => o.appointmentId ?? null, terminErsatz: h.ersatz }));
vi.mock("@/lib/whatsapp/templates", () => {
  class NoTemplateError extends Error {
    constructor(p: string) {
      super(`Keine freigegebene WhatsApp-Vorlage für „${p}“.`);
      this.name = "NoTemplateError";
    }
  }
  return {
    sendWhatsAppNotice: h.wa,
    firstNameOf: (n: string | null) => (n ?? "").split(" ")[0],
    KNOPF: { terminVerschieben: "Termin verschieben" },
    neuePlatzhalter: () => true,
    NoTemplateError,
    VORBEREITUNG_PAYLOADS: [],
  };
});

import { runReminders, runStartReminders } from "@/lib/whatsapp/reminders";

const START = new Date("2026-12-19T10:00:00Z");
const GLEICH = new Date("2026-12-19T09:46:00Z");
const termin = (extra: Record<string, unknown> = {}) => ({
  id: "t1",
  customerId: "k1",
  conversationId: "c1",
  leadId: "l1",
  mode: "video",
  startsAt: START,
  createdAt: new Date("2026-12-19T08:17:00Z"),
  meetUrl: "https://meet.example.com/abc",
  ort: null,
  komplettcheck: null,
  reminderSentAt: null,
  rescheduleRequestedAt: null,
  status: "booked",
  erinnerungenUebersprungen: [],
  ...extra,
});

beforeEach(() => {
  h.termine = [termin()];
  h.conv = { contactPhone: "4917612345678", contactName: "Max Barg", optedOutAt: null, qualificationData: null };
  h.wa.mockReset();
  h.ersatz.mockClear();
  h.mail.mockClear();
  h.updates = [];
});

describe("15 Minuten vorher", () => {
  it("WhatsApp zugestellt: keine SMS, keine Ersatz-Mail", async () => {
    h.wa.mockResolvedValue({ mode: "template" });
    const r = await runStartReminders(GLEICH);
    expect(r.sent).toBe(1);
    expect(h.ersatz).not.toHaveBeenCalled();
  });

  it("Vorlage fehlt bzw. kein WhatsApp: Ersatz greift trotz vorheriger Beanspruchung", async () => {
    h.wa.mockRejectedValue(Object.assign(new Error("kein WhatsApp"), { name: "WhatsAppUnavailableError" }));
    const r = await runStartReminders(GLEICH);
    expect(h.ersatz).toHaveBeenCalledWith("t1", "gleich", { now: GLEICH, grund: "kein_whatsapp" });
    expect(r.sent).toBe(1);
  });

  it("ohne Chat: Ersatz statt nichts", async () => {
    h.termine = [termin({ conversationId: null })];
    await runStartReminders(GLEICH);
    expect(h.wa).not.toHaveBeenCalled();
    expect(h.ersatz).toHaveBeenCalledWith("t1", "gleich", { now: GLEICH, grund: "kein_chat" });
  });

  it("Kontakt außerhalb der Pipeline: kein Ersatz", async () => {
    h.wa.mockRejectedValue(Object.assign(new Error("kein Lead"), { name: "WhatsAppKeinLeadError" }));
    await runStartReminders(GLEICH);
    expect(h.ersatz).not.toHaveBeenCalled();
  });
});

describe("Vortag", () => {
  const VORTAG = new Date("2026-12-18T10:05:00Z");
  const vortagTermin = () => termin({ createdAt: new Date("2026-12-15T10:00:00Z") });

  it("kein WhatsApp: Vortags-Mail, Ersatz ohne SMS (nicht Termintag), erledigt", async () => {
    h.termine = [vortagTermin()];
    h.wa.mockRejectedValue(Object.assign(new Error("kein WhatsApp"), { name: "WhatsAppUnavailableError" }));
    await runReminders(VORTAG);
    expect(h.mail).toHaveBeenCalledWith("t1", "reminder", { now: VORTAG });
    expect(h.ersatz).toHaveBeenCalledWith("t1", "vortag", { now: VORTAG, grund: "kein_whatsapp" });
    expect(h.updates.some((u) => "reminderSentAt" in u)).toBe(true);
  });

  it("ohne Chat: Vortags-Mail trotzdem", async () => {
    h.termine = [vortagTermin()];
    h.conv = null;
    h.termine[0].conversationId = null;
    await runReminders(VORTAG);
    expect(h.wa).not.toHaveBeenCalled();
    expect(h.mail).toHaveBeenCalledWith("t1", "reminder", { now: VORTAG });
    expect(h.updates.some((u) => "reminderSentAt" in u)).toBe(true);
  });

  it("WhatsApp zugestellt: kein Ersatz", async () => {
    h.termine = [vortagTermin()];
    h.wa.mockResolvedValue({ mode: "template" });
    await runReminders(VORTAG);
    expect(h.ersatz).not.toHaveBeenCalled();
  });
});
