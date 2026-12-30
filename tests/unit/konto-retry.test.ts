// Neuer Versuch nach vorübergehendem Kontofehler (Ole, 30.12.2026, Fall Valtureon: Meta 131031 „Business Account locked“,
// das Erstanschreiben an einen Kindersparplan-Lead ging nie raus). Regeln rein (lib/whatsapp/konto-retry.ts) und der
// Ablauf je Lead mit nachgebauter Datenbank (lib/whatsapp/konto-retry-server.ts). Sendet nichts.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KONTO_RETRY_CODES, kontoRetryCode, retryAktion, retryBis, retryFaellig, type RetryLage } from "@/lib/whatsapp/konto-retry";
import { artOf } from "@/lib/whatsapp/zustellfehler";

const h = vi.hoisted(() => ({
  lead: null as Record<string, unknown> | null,
  leadUpdates: [] as Record<string, unknown>[],
  leadUpdateMany: [] as { where: Record<string, unknown>; data: Record<string, unknown> }[],
  termin: null as Record<string, unknown> | null,
  inbound: 0,
  erstOk: 0,
  bestaetigungOk: 0,
  outreach: vi.fn(async () => ({ customers: 1, candidates: 1, sent: 1, skipped: 0, failed: 0, errors: [] as string[] })),
  bestaetigung: vi.fn(async () => undefined),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    lead: {
      findUnique: async () => h.lead,
      findMany: async () => (h.lead ? [{ id: h.lead.id }] : []),
      update: async (a: { data: Record<string, unknown> }) => {
        h.leadUpdates.push(a.data);
        return {};
      },
      updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        h.leadUpdateMany.push(a);
        return { count: 1 };
      },
    },
    conversation: { findMany: async () => [{ id: "conv1" }], findUnique: async () => ({ contactPhone: "+4915100000000" }) },
    appointment: { findFirst: async () => h.termin },
    message: {
      count: async (a: { where: { direction?: string; purpose?: unknown } }) =>
        a.where.direction === "inbound" ? h.inbound : JSON.stringify(a.where.purpose).includes("booking_confirmation") ? h.bestaetigungOk : h.erstOk,
    },
  },
}));
vi.mock("@/lib/monitoring", () => ({ reportError: () => {} }));
vi.mock("@/lib/whatsapp/outreach", () => ({ runOutreach: h.outreach }));
vi.mock("@/lib/whatsapp/reminders", () => ({ sendBookingConfirmation: h.bestaetigung }));

import { kontoRetryLead, kontoRetryVormerken, runKontoRetry } from "@/lib/whatsapp/konto-retry-server";

// 30.12.2026 ist ein Mittwoch; Berlin = UTC+1
const MI_10 = new Date("2026-12-30T09:00:00Z"); // 10 Uhr
const EINGANG = new Date("2026-12-30T08:35:00Z");

describe("Welche Fehler einen neuen Versuch auslösen", () => {
  it("131031 (Konto gesperrt) aus Meta-Code, Status und Fehlermeldung beim Senden", () => {
    expect(kontoRetryCode(131031)).toBe(131031);
    expect(kontoRetryCode("failed: Meta 131031")).toBe(131031);
    expect(kontoRetryCode('failed: 360dialog 400: {"error":{"message":"(#131031) Business Account locked","code":131031}}')).toBe(131031);
    for (const c of [131042, 131057, 133010, 130429, 131056]) expect(kontoRetryCode(`failed: Meta ${c}`)).toBe(c);
  });

  it("nicht bei „kein WhatsApp“, Abmeldung, Vorlagen- oder Empfängerfehlern und nicht innerhalb einer Telefonnummer", () => {
    for (const c of [131026, 1013, 131050, 132001, 131047, 131049, 131000]) expect(kontoRetryCode(c), String(c)).toBeNull();
    expect(kontoRetryCode("failed: Meta 131026")).toBeNull();
    expect(kontoRetryCode("failed: 360dialog 400: recipient +4917131031999 invalid")).toBeNull();
    expect(kontoRetryCode(null)).toBeNull();
    // Kein Code gehört zu „kein WhatsApp“
    for (const c of KONTO_RETRY_CODES) expect(artOf(c)).not.toBe("kein_whatsapp");
  });
});

describe("Wann neu versucht wird", () => {
  const l = (o: Partial<{ waRetryUntil: Date | null; waRetryAt: Date | null }> = {}) => ({ waRetryUntil: retryBis(EINGANG), waRetryAt: null, ...o });

  it("bis 72 Stunden nach Eingang, alle 2 Stunden", () => {
    expect(retryBis(EINGANG).toISOString()).toBe("2027-01-02T08:35:00.000Z");
    expect(retryFaellig(l(), MI_10)).toBe(true);
    expect(retryFaellig(l({ waRetryAt: new Date(MI_10.getTime() - 119 * 60_000) }), MI_10)).toBe(false);
    expect(retryFaellig(l({ waRetryAt: new Date(MI_10.getTime() - 120 * 60_000) }), MI_10)).toBe(true);
    expect(retryFaellig(l({ waRetryUntil: null }), MI_10)).toBe(false);
    expect(retryFaellig(l({ waRetryUntil: new Date(MI_10.getTime() - 1) }), MI_10)).toBe(false);
  });

  it("nur Mo bis Sa 8 bis 20 Uhr (Berlin), nicht an Sonn- und bundesweiten Feiertagen", () => {
    const lang = { waRetryUntil: new Date("2027-02-01T00:00:00Z"), waRetryAt: null };
    expect(retryFaellig(lang, new Date("2026-12-30T06:59:00Z"))).toBe(false); // 7:59
    expect(retryFaellig(lang, new Date("2026-12-30T07:00:00Z"))).toBe(true); // 8:00
    expect(retryFaellig(lang, new Date("2026-12-30T18:59:00Z"))).toBe(true); // 19:59
    expect(retryFaellig(lang, new Date("2026-12-30T19:00:00Z"))).toBe(false); // 20:00
    expect(retryFaellig(lang, new Date("2027-01-02T10:00:00Z"))).toBe(true); // Samstag
    expect(retryFaellig(lang, new Date("2027-01-03T10:00:00Z"))).toBe(false); // Sonntag
    expect(retryFaellig(lang, new Date("2027-01-01T10:00:00Z"))).toBe(false); // Neujahr
  });
});

describe("Was der neue Versuch tut", () => {
  const lage = (o: Partial<RetryLage> = {}): RetryLage => ({ status: "Neuer Lead", antwort: false, termin: false, erstOk: false, bestaetigungOk: false, ...o });

  it("neuer Lead ohne Antwort und ohne Termin: Erstanschreiben", () => {
    expect(retryAktion(lage())).toEqual({ aktion: "erstanschreiben" });
    expect(retryAktion(lage({ status: null }))).toEqual({ aktion: "erstanschreiben" });
  });

  it("inzwischen Termin: Terminbestätigung statt Erstanschreiben, einmal", () => {
    expect(retryAktion(lage({ termin: true }))).toEqual({ aktion: "termin" });
    expect(retryAktion(lage({ termin: true, status: "Termin vereinbart" }))).toEqual({ aktion: "termin" });
    expect(retryAktion(lage({ termin: true, bestaetigungOk: true }))).toMatchObject({ aktion: "fertig", grund: "zugestellt" });
  });

  it("geantwortet, nicht mehr neu oder schon angekommen: kein Versuch mehr", () => {
    expect(retryAktion(lage({ antwort: true }))).toMatchObject({ aktion: "fertig", grund: "antwort" });
    expect(retryAktion(lage({ status: "Nicht erreicht" }))).toMatchObject({ aktion: "fertig", grund: "status" });
    expect(retryAktion(lage({ status: "Termin vereinbart" }))).toMatchObject({ aktion: "fertig", grund: "status" });
    expect(retryAktion(lage({ erstOk: true }))).toMatchObject({ aktion: "fertig", grund: "zugestellt" });
  });
});

describe("Ablauf je Lead (nachgebaute Datenbank)", () => {
  beforeEach(() => {
    h.lead = { id: "lead1", customerId: "kunde1", name: "Erika Mustermann", phone: "+4915100000000", status: "Neuer Lead", createdAt: EINGANG, erasedAt: null, waUnavailableAt: null, nachrichtenPausiertAt: null, outreachAt: MI_10, outreachStatus: "failed: Meta 131031", waRetryUntil: retryBis(EINGANG), waRetryAt: null };
    h.leadUpdates = [];
    h.leadUpdateMany = [];
    h.termin = null;
    h.inbound = 0;
    h.erstOk = 0;
    h.bestaetigungOk = 0;
    h.outreach.mockClear();
    h.bestaetigung.mockClear();
  });

  it("vormerken nur bei Kontofehler und innerhalb von 72 Stunden ab Eingang", async () => {
    expect(await kontoRetryVormerken("lead1", "failed: Meta 131026", MI_10)).toBe(false);
    expect(await kontoRetryVormerken("lead1", 131031, MI_10)).toBe(true);
    expect(h.leadUpdates.at(-1)).toEqual({ waRetryUntil: retryBis(EINGANG), waRetryAt: MI_10 });
    expect(await kontoRetryVormerken("lead1", 131031, new Date(retryBis(EINGANG).getTime() + 1))).toBe(false);
  });

  it("Erstanschreiben über den normalen Ablauf (runOutreach nur für diesen Lead)", async () => {
    expect(await kontoRetryLead("lead1", MI_10)).toEqual({ leadId: "lead1", ergebnis: "erstanschreiben" });
    expect(h.leadUpdates[0]).toEqual({ outreachAt: null });
    expect(h.outreach).toHaveBeenCalledWith("kunde1", { leadIds: ["lead1"] });
    expect(h.bestaetigung).not.toHaveBeenCalled();
  });

  it("mit Termin: Terminbestätigung statt Erstanschreiben", async () => {
    h.termin = { id: "t1", createdAt: MI_10, startsAt: new Date("2026-12-31T10:00:00Z"), mode: "phone", meetUrl: null, ort: null, conversationId: "conv1" };
    h.lead!.status = "Termin vereinbart";
    expect(await kontoRetryLead("lead1", MI_10)).toEqual({ leadId: "lead1", ergebnis: "termin" });
    expect(h.bestaetigung).toHaveBeenCalledWith(expect.objectContaining({ customerId: "kunde1", leadId: "lead1", appointmentId: "t1", to: "+4915100000000" }));
    expect(h.outreach).not.toHaveBeenCalled();
  });

  it("Lead hat inzwischen geantwortet bzw. Nachricht ist angekommen: Vormerkung endet, nichts gesendet", async () => {
    h.inbound = 1;
    expect(await kontoRetryLead("lead1", MI_10)).toMatchObject({ ergebnis: "fertig", grund: "antwort" });
    expect(h.leadUpdates).toEqual([{ waRetryUntil: null }]);
    h.inbound = 0;
    h.erstOk = 1;
    expect(await kontoRetryLead("lead1", MI_10)).toMatchObject({ ergebnis: "fertig", grund: "zugestellt" });
    expect(h.outreach).not.toHaveBeenCalled();
  });

  it("Erstanschreiben aus bzw. Konto nicht verbunden: bisheriges Ergebnis zurück, bleibt vorgemerkt", async () => {
    h.outreach.mockResolvedValueOnce({ customers: 0, candidates: 0, sent: 0, skipped: 0, failed: 0, errors: [] });
    expect(await kontoRetryLead("lead1", MI_10)).toMatchObject({ ergebnis: "fehler", grund: "erstanschreiben_aus" });
    expect(h.leadUpdateMany.at(-1)).toEqual({ where: { id: "lead1", outreachAt: null, outreachStatus: "failed: Meta 131031" }, data: { outreachAt: MI_10 } });
    expect(h.leadUpdates.some((d) => "waRetryUntil" in d)).toBe(false);
  });

  it("Cron: außerhalb 8 bis 20 Uhr nichts, sonst je Lead beansprucht und versucht", async () => {
    expect(await runKontoRetry(new Date("2026-12-30T05:00:00Z"))).toEqual([]);
    const r = await runKontoRetry(MI_10);
    expect(r).toEqual([{ leadId: "lead1", ergebnis: "erstanschreiben" }]);
    expect(h.leadUpdateMany[0].data).toEqual({ waRetryAt: MI_10 });
  });
});
