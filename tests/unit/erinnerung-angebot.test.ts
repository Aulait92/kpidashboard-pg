// Erinnerungen mit Angebot und Nachricht am Termintag (Ole, 20.12.2026, lib/whatsapp/reminders.ts): neue Vorlage, bis zur
// Freigabe bei Meta automatisch die bisherige; ohne vollständige Angaben (bzw. Fassung b) die bisherigen Texte. Morgen-
// Nachricht im Zeitfenster, nicht nach einer Termin-Nachricht der letzten 2 Stunden, Fassung b ohne Nachricht, ohne Vorlage
// kein Ersatz.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  termine: [] as Record<string, unknown>[],
  conv: null as null | Record<string, unknown>,
  wa: vi.fn(),
  angebot: vi.fn(),
  variante: vi.fn(async () => "a"),
  pick: vi.fn(async () => ({ tpl: { name: "pg_termin_morgen_v1_sie" } }) as unknown),
  letzte: null as null | { createdAt: Date },
  ersatz: vi.fn(async () => ({ status: "erledigt", zugestellt: true })),
  mail: vi.fn(async () => ({ sent: true })),
  claims: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    appointment: {
      findMany: async () => h.termine,
      updateMany: async ({ data }: { data: Record<string, unknown> }) => (h.claims.push(data), { count: 1 }),
      update: async () => null,
    },
    conversation: { findUnique: async () => h.conv },
    message: { findFirst: async () => h.letzte },
    lead: { findUnique: async () => ({ source: null, formData: null, name: "Anna Müller", tkvUmfang: null }) },
    customer: { findUnique: async () => ({ leadAddress: "sie", name: "Agentur Schmidt" }) },
  },
}));
vi.mock("@/lib/lead-anrede", () => ({
  ansprechpartner: async () => ({ kontakt: { fullName: "Anna Müller", salutation: "Frau" }, vermittler: { name: "Thomas Schmidt", anrede: "Herr" }, advisor: "Thomas Schmidt", firm: "Agentur Schmidt" }),
}));
vi.mock("@/lib/calendar/lead-email", () => ({ sendLeadEmail: h.mail }));
vi.mock("@/lib/termin-ersatz-server", () => ({ terminZu: async (o: { appointmentId?: string }) => o.appointmentId ?? null, terminErsatz: h.ersatz }));
vi.mock("@/lib/termin-zusage-server", () => ({ angebotFuerErinnerung: h.angebot }));
vi.mock("@/lib/experimente", () => ({ variante: h.variante }));
vi.mock("@/lib/whatsapp/templates", () => {
  class NoTemplateError extends Error {
    constructor(p: string) {
      super(`Keine freigegebene WhatsApp-Vorlage für „${p}“.`);
      this.name = "NoTemplateError";
    }
  }
  return {
    sendWhatsAppNotice: h.wa,
    pickTemplate: h.pick,
    templateVersionOfName: () => 5,
    firstNameOf: (n: string | null) => (n ?? "").split(" ")[0],
    KNOPF: { terminVerschieben: "Termin verschieben" },
    NoTemplateError,
    VORBEREITUNG_PAYLOADS: [],
    DABEI_PAYLOADS: [],
  };
});

import { runMorgenNachricht, runReminders, runSoonReminders } from "@/lib/whatsapp/reminders";
import { NoTemplateError } from "@/lib/whatsapp/templates";

// Montag, 21.12.2026, 11 Uhr Berlin
const START = new Date("2026-12-21T10:00:00Z");
const termin = (extra: Record<string, unknown> = {}) => ({
  id: "t1",
  customerId: "k1",
  conversationId: "c1",
  leadId: "l1",
  mode: "video",
  startsAt: START,
  createdAt: new Date("2026-12-15T10:00:00Z"),
  meetUrl: "https://meet.example.com/abc",
  ort: null,
  komplettcheck: null,
  reminderSentAt: null,
  rescheduleRequestedAt: null,
  status: "booked",
  erinnerungenUebersprungen: [],
  calendarKey: null,
  zugesagtAt: null,
  preparedAt: null,
  morgenNachrichtAt: null,
  ...extra,
});
const zwecke = () => h.wa.mock.calls.map((c) => (c[0] as { purpose: string }).purpose);
const keineVorlage = (purpose: string) => async (o: { purpose: string }) => {
  if (o.purpose === purpose) throw new NoTemplateError(purpose);
  return { mode: "template" };
};

beforeEach(() => {
  h.termine = [termin()];
  h.conv = { contactPhone: "4917612345678", contactName: "Anna Müller", optedOutAt: null, qualificationData: null, windowExpiresAt: null };
  h.wa.mockReset();
  h.wa.mockResolvedValue({ mode: "template" });
  h.angebot.mockReset();
  h.variante.mockReset();
  h.variante.mockResolvedValue("a");
  h.pick.mockReset();
  h.pick.mockResolvedValue({ tpl: { name: "pg_termin_morgen_v1_sie" } });
  h.letzte = null;
  h.claims = [];
});

describe("Vortag mit Angebot", () => {
  const VORTAG = new Date("2026-12-20T10:05:00Z");

  it("Angaben vollständig: neue Vorlage reminder_angebot mit Uhrzeit und Satz, Berater als Platzhalter", async () => {
    h.angebot.mockResolvedValue({ zugesagt: true, vorbereitet: true });
    await runReminders(VORTAG);
    expect(zwecke()).toEqual(["reminder_angebot"]);
    const o = h.wa.mock.calls[0][0] as { params: string[]; text: string; berater: unknown };
    expect(o.params).toEqual(["Anna", "11 Uhr", "Sie haben zugesagt, Herr Schmidt hat alles vorbereitet."]);
    expect(o.text).toBe("Guten Tag Frau Müller, morgen um 11 Uhr bekommen Sie Ihr Angebot von Herrn Schmidt. Sie haben zugesagt, Herr Schmidt hat alles vorbereitet. Passt der Termin weiterhin?");
    expect(o.berater).toBeTruthy();
  });

  it("bis zur Freigabe bei Meta: automatisch die bisherige Erinnerung", async () => {
    h.angebot.mockResolvedValue({ zugesagt: false, vorbereitet: false });
    h.wa.mockImplementation(keineVorlage("reminder_angebot"));
    const r = await runReminders(VORTAG);
    expect(zwecke()).toEqual(["reminder_angebot", "reminder"]);
    expect(r.errors).toEqual([]);
    expect(h.ersatz).not.toHaveBeenCalled();
  });

  it("Angaben unvollständig bzw. Fassung b: nur die bisherige Erinnerung", async () => {
    h.angebot.mockResolvedValue(null);
    await runReminders(VORTAG);
    expect(zwecke()).toEqual(["reminder"]);
  });
});

describe("1 Stunde vorher mit Angebot", () => {
  const SOON = new Date("2026-12-21T09:01:00Z");

  it("neue Vorlage reminder_soon_angebot, mit Zusage „Schön, dass Sie dabei sind.“", async () => {
    h.angebot.mockResolvedValue({ zugesagt: true, vorbereitet: false });
    await runSoonReminders(SOON);
    expect(zwecke()).toEqual(["reminder_soon_angebot"]);
    const o = h.wa.mock.calls[0][0] as { params: string[]; text: string };
    expect(o.params[1]).toBe("einer Stunde");
    expect(o.text).toMatch(/^Guten Tag Frau Müller, in einer Stunde zeigt Ihnen Herr Schmidt Ihr Angebot\. Schön, dass Sie dabei sind\./);
  });

  it("bis zur Freigabe: die bisherige „Kurz vor dem Termin“", async () => {
    h.angebot.mockResolvedValue({ zugesagt: false, vorbereitet: false });
    h.wa.mockImplementation(keineVorlage("reminder_soon_angebot"));
    await runSoonReminders(SOON);
    expect(zwecke()).toEqual(["reminder_soon_angebot", "reminder_soon"]);
  });

  it("ohne vollständige Angaben: wie bisher", async () => {
    h.angebot.mockResolvedValue(null);
    await runSoonReminders(SOON);
    expect(zwecke()).toEqual(["reminder_soon"]);
  });
});

describe("Nachricht am Termintag morgens", () => {
  const MORGEN = new Date("2026-12-21T07:31:00Z");

  it("im Fenster: termin_morgen im Namen des Beraters, beansprucht, ohne Knöpfe", async () => {
    const r = await runMorgenNachricht(MORGEN);
    expect(r.sent).toBe(1);
    expect(zwecke()).toEqual(["termin_morgen"]);
    const o = h.wa.mock.calls[0][0] as { params: string[]; text: string; textButtons: string[] };
    expect(o.params).toEqual(["Anna", "11 Uhr"]);
    expect(o.text).toBe("Guten Morgen Frau Müller, hier ist Thomas Schmidt. Bis später um 11 Uhr, ich freue mich auf unser Gespräch.");
    expect(o.textButtons).toEqual([]);
    expect(h.claims).toEqual([{ morgenNachrichtAt: MORGEN }]);
    expect(h.variante).toHaveBeenCalledWith("termin_morgen", "l1");
  });

  it("vor 8:30 Uhr warten, am Vorabend nie", async () => {
    await runMorgenNachricht(new Date("2026-12-21T07:00:00Z"));
    await runMorgenNachricht(new Date("2026-12-20T19:00:00Z"));
    expect(h.wa).not.toHaveBeenCalled();
    expect(h.claims).toEqual([]);
  });

  it("Termin-Nachricht in den letzten 2 Stunden: nicht senden (noch nicht beansprucht)", async () => {
    h.letzte = { createdAt: new Date("2026-12-21T06:45:00Z") };
    await runMorgenNachricht(MORGEN);
    expect(h.wa).not.toHaveBeenCalled();
    expect(h.claims).toEqual([]);
  });

  it("abgesagt bzw. verschoben: nicht senden", async () => {
    h.termine = [termin({ status: "cancelled" }), termin({ id: "t2", rescheduleRequestedAt: new Date("2026-12-20T10:00:00Z") })];
    await runMorgenNachricht(MORGEN);
    expect(h.wa).not.toHaveBeenCalled();
  });

  it("Fassung b: keine Nachricht, aber beansprucht (einmal)", async () => {
    h.variante.mockResolvedValue("b");
    const r = await runMorgenNachricht(MORGEN);
    expect(h.wa).not.toHaveBeenCalled();
    expect(r.ohneNachricht).toBe(1);
    expect(h.claims).toHaveLength(1);
  });

  it("Vorlage nicht freigegeben und Fenster zu: keine Nachricht, keine Zuteilung, kein Ersatz", async () => {
    h.pick.mockResolvedValue(null);
    const r = await runMorgenNachricht(MORGEN);
    expect(h.wa).not.toHaveBeenCalled();
    expect(h.variante).not.toHaveBeenCalled();
    expect(h.ersatz).not.toHaveBeenCalled();
    expect(r.ohneVorlage).toBe(1);
  });

  it("Fenster offen: Freitext auch ohne Vorlage", async () => {
    h.pick.mockResolvedValue(null);
    h.conv = { ...h.conv!, windowExpiresAt: new Date("2026-12-21T20:00:00Z") };
    const r = await runMorgenNachricht(MORGEN);
    expect(r.sent).toBe(1);
  });
});
