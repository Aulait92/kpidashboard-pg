// Ersatzkette für Termin-Nachrichten (Ole, 19.12.2026, Fall Barg): lib/termin-ersatz.ts (rein), lib/termin-ersatz-server.ts,
// Anbindung in lib/whatsapp/reminders.ts und „kein WhatsApp“ je Nummer (lib/whatsapp/kein-whatsapp-nummer.ts).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  termin: null as null | Record<string, unknown>,
  termine: [] as Record<string, unknown>[],
  lead: null as null | Record<string, unknown>,
  conv: null as null | Record<string, unknown>,
  ersatz: [] as Record<string, unknown>[],
  history: [] as string[],
  sms: vi.fn(async (_to: string, _text: string, _o?: unknown) => ({ status: "sent" as const, id: "sms1" })),
  mail: vi.fn(async (_id: string, _kind: string) => ({ sent: true })),
  einladung: vi.fn(async () => "gesendet"),
  wa: vi.fn(async () => ({ mode: "template", conversationId: "c1", variant: null, documentHeader: false, purpose: "reminder_start", version: 5, pdf: null })),
  ersatzAufruf: vi.fn(),
  apptUpdate: vi.fn(async () => ({})),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    appointment: {
      findUnique: async () => h.termin,
      findFirst: async () => h.termin,
      findMany: async () => h.termine,
      updateMany: async () => ({ count: 1 }),
      update: h.apptUpdate,
    },
    customer: {
      findUnique: async () => ({ leadAddress: "sie", dormantSince: null, archived: false, dataDeletedAt: null, name: "Agentur Barg" }),
      count: async () => 0,
    },
    lead: { findUnique: async () => h.lead },
    conversation: { findUnique: async () => h.conv },
    bestandOptOut: { count: async () => 0 },
    terminErsatz: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (h.ersatz.some((e) => e.appointmentId === data.appointmentId && e.art === data.art && (e.startsAt as Date).getTime() === (data.startsAt as Date).getTime())) {
          throw Object.assign(new Error("unique"), { code: "P2002" });
        }
        const row = { id: `e${h.ersatz.length + 1}`, ...data };
        h.ersatz.push(row);
        return { id: row.id };
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => Object.assign(h.ersatz.find((e) => e.id === where.id)!, data),
      findFirst: async () => null,
      count: async () => 0,
    },
    salesTask: { findFirst: async () => null, create: async () => ({}) },
  },
}));
vi.mock("@/lib/monitoring", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/lead-history", () => ({ logLeadHistory: async (_id: string, _k: string, text: string) => void h.history.push(text) }));
vi.mock("@/lib/telefon-typ", () => ({ istMobil: async (p: string) => /^49(15|16|17)/.test(p.replace(/\D/g, "")) }));
vi.mock("@/lib/dsgvo/server", () => ({ sperreFuer: async () => null }));
vi.mock("@/lib/bestand/links", () => ({ optOutHash: () => "x" }));
vi.mock("@/lib/public-url", () => ({ manageUrlFor: (t: string) => `https://app.example.de/book/manage/${t}` }));
vi.mock("@/lib/lead-anrede", () => ({
  ansprechpartner: async () => ({ kontakt: { fullName: "Max Barg", salutation: "Herr" }, vermittler: { name: "Jan Barg", anrede: "Herr" }, advisor: "Jan Barg", firm: "Agentur Barg" }),
}));
vi.mock("@/lib/calendar/einladung", () => ({ einladungSenden: h.einladung }));
vi.mock("@/lib/calendar/lead-email", () => ({ sendLeadEmail: h.mail }));
vi.mock("@/lib/push", () => ({ sendToAdmins: async () => undefined }));

import { amTermintag, bestaetigungSatz, ersatzArtVonZweck, ersatzGrund, ersatzPlan, ersatzSmsText, smsGuthabenLeer } from "@/lib/termin-ersatz";
import { terminErsatz } from "@/lib/termin-ersatz-server";
import { erstanschreibenNachBuchung, waGesperrtFuer } from "@/lib/whatsapp/kein-whatsapp-nummer";

// 19.12.2026, Berlin = UTC+1: Buchung 09:17 für 11:00
const START = new Date("2026-12-19T10:00:00Z");
const BUCHUNG = new Date("2026-12-19T08:17:00Z");
const GLEICH = new Date("2026-12-19T09:45:00Z");
const VORTAG = new Date("2026-12-18T10:00:00Z");

function barg(extra: Record<string, unknown> = {}) {
  return {
    id: "t1",
    customerId: "k1",
    leadId: "l1",
    conversationId: "c1",
    mode: "video",
    startsAt: START,
    createdAt: BUCHUNG,
    meetUrl: "https://meet.example.com/abc-defg",
    ort: null,
    manageToken: "tok",
    status: "booked",
    einladungAt: null,
    erinnerungenUebersprungen: [],
    komplettcheck: null,
    reminderSentAt: null,
    rescheduleRequestedAt: null,
    ...extra,
  };
}

beforeEach(() => {
  h.termin = barg();
  h.termine = [];
  h.lead = { id: "l1", name: "Max Barg", phone: "4915112345678", email: "max@example.de", erasedAt: null, nachrichtenPausiertAt: null, source: null, formData: null, tkvUmfang: null };
  h.conv = { contactPhone: "4917612345678", contactName: "Max Barg", optedOutAt: null, qualificationData: null };
  h.ersatz = [];
  h.history = [];
  h.sms.mockClear();
  h.mail.mockClear();
  h.einladung.mockClear();
  h.wa.mockClear();
  h.ersatzAufruf.mockClear();
  h.sms.mockImplementation(async () => ({ status: "sent" as const, id: "sms1" }));
});

describe("Regeln (rein)", () => {
  it("SMS nur am Termintag, Vortag nur E-Mail", () => {
    expect(amTermintag(START, BUCHUNG)).toBe(true);
    expect(amTermintag(START, VORTAG)).toBe(false);
    expect(ersatzPlan("bestaetigung", { startsAt: START, now: BUCHUNG })).toEqual({ mail: "einladung", sms: true });
    expect(ersatzPlan("bestaetigung", { startsAt: START, now: VORTAG })).toEqual({ mail: "einladung", sms: false });
    expect(ersatzPlan("vortag", { startsAt: START, now: VORTAG })).toEqual({ mail: "vorhanden", sms: false });
    expect(ersatzPlan("gleich", { startsAt: START, now: GLEICH })).toEqual({ mail: "senden", sms: true });
    expect(ersatzPlan("stunde", { startsAt: START, now: GLEICH })).toEqual({ mail: "senden", sms: true });
    // Kurz nach Mitternacht Berlin ist schon Termintag (UTC noch Vortag)
    expect(amTermintag(new Date("2026-12-19T23:30:00Z"), new Date("2026-12-19T23:05:00Z"))).toBe(true);
  });

  it("Grund aus dem Fehler beim Senden", () => {
    const named = (name: string, msg = "x") => Object.assign(new Error(msg), { name });
    expect(ersatzGrund(named("WhatsAppUnavailableError"))).toBe("kein_whatsapp");
    expect(ersatzGrund(named("NoTemplateError"))).toBe("vorlage");
    expect(ersatzGrund(new Error("Keine freigegebene WhatsApp-Vorlage für „reminder_start“."))).toBe("vorlage");
    expect(ersatzGrund(new Error("Kein verbundenes WhatsApp-Konto für diesen Kunden."))).toBe("kein_konto");
    expect(ersatzGrund(named("WhatsAppOptOutError"))).toBe("abgemeldet");
    expect(ersatzGrund(named("WhatsAppKeinLeadError"))).toBeNull();
    expect(ersatzGrund(new Error("Meta 131049"))).toBe("fehler");
  });

  it("Zweck der WhatsApp → Nachricht", () => {
    expect(ersatzArtVonZweck("reminder_start", { gesendetAt: GLEICH, startsAt: START })).toBe("gleich");
    expect(ersatzArtVonZweck("reminder", { gesendetAt: GLEICH, startsAt: START })).toBe("stunde");
    expect(ersatzArtVonZweck("reminder", { gesendetAt: VORTAG, startsAt: START })).toBe("vortag");
    expect(ersatzArtVonZweck("appt_waiting", { gesendetAt: START, startsAt: START })).toBe("wartet");
    expect(ersatzArtVonZweck("outreach", { gesendetAt: START, startsAt: START })).toBeNull();
  });

  it("SMS-Texte: Sie und Du, Videolink, Verschieben, keine Gedankenstriche", () => {
    const basis = { startsAt: START, now: GLEICH, mode: "video", meetUrl: "https://meet.example.com/abc", manageUrl: "https://app.example.de/book/manage/tok" };
    const sie = ersatzSmsText({ ...basis, art: "gleich", an: "sie", person: { nom: "Herr Barg", dat: "Herrn Barg" } });
    expect(sie).toBe("Gleich geht es los: Herr Barg wartet um 11:00 Uhr im Videoraum auf Sie: https://meet.example.com/abc. Verschieben: https://app.example.de/book/manage/tok");
    const du = ersatzSmsText({ ...basis, art: "gleich", an: "du", person: { nom: "Jan", dat: "Jan" } });
    expect(du).toContain("Jan wartet um 11:00 Uhr im Videoraum auf dich");
    const bestaetigung = ersatzSmsText({ ...basis, now: BUCHUNG, art: "bestaetigung", an: "sie", person: { nom: "Herr Barg", dat: "Herrn Barg" } });
    expect(bestaetigung).toBe("Ihr Termin mit Herrn Barg ist bestätigt: heute, 19.12., um 11:00 Uhr per Video. Videoraum: https://meet.example.com/abc. Verschieben: https://app.example.de/book/manage/tok");
    const telefon = ersatzSmsText({ ...basis, mode: "phone", meetUrl: null, art: "stunde", an: "sie", person: { nom: "Herr Barg", dat: "Herrn Barg" } });
    expect(telefon).toContain("Herr Barg ruft Sie an.");
    for (const t of [sie, du, bestaetigung, telefon]) expect(t).not.toMatch(/[–—]/);
  });

  it("Guthaben leer erkennen (seven.io 500)", () => {
    expect(smsGuthabenLeer({ status: "failed", code: "500", error: "HTTP 200 500" })).toBe(true);
    expect(smsGuthabenLeer({ status: "failed", code: "202", error: "HTTP 200 202" })).toBe(false);
    expect(smsGuthabenLeer({ status: "sent" })).toBe(false);
  });

  it("Erfolgsseite nennt die Kanäle, die wirklich gehen, und die abweichende Nummer", () => {
    expect(bestaetigungSatz("sie", { mode: "video", kanaele: { whatsapp: true, email: true, sms: false } })).toBe("Die Bestätigung mit dem Link zum Videocall bekommen Sie per WhatsApp und E-Mail.");
    expect(bestaetigungSatz("sie", { mode: "video", kanaele: { whatsapp: false, email: true, sms: true }, nummer: "+49 176 12345678" })).toBe(
      "Die Bestätigung mit dem Link zum Videocall bekommen Sie per E-Mail und SMS. Die SMS geht an Ihre Nummer +49 176 12345678.",
    );
    expect(bestaetigungSatz("du", { mode: "phone", kanaele: { whatsapp: false, email: true, sms: false } })).toBe("Wir rufen dich zur vereinbarten Zeit an. Die Bestätigung bekommst du per E-Mail.");
  });
});

describe("Kein WhatsApp je Nummer (Fall Barg)", () => {
  it("abweichende Nummer, alte Nummer ohne WhatsApp: neue Nummer nicht gesperrt", () => {
    const lead = { waUnavailableAt: new Date(), waUnavailablePhone: "4915112345678", phone: "4915112345678" };
    expect(waGesperrtFuer(lead, "4915112345678")).toBe(true);
    expect(waGesperrtFuer(lead, "4917612345678")).toBe(false);
    // Ältere Sperre ohne Nummer gilt für die Formular-Nummer
    expect(waGesperrtFuer({ waUnavailableAt: new Date(), waUnavailablePhone: null, phone: "4915112345678" }, "4917612345678")).toBe(false);
    expect(waGesperrtFuer({ waUnavailableAt: null, phone: "4915112345678" }, "4915112345678")).toBe(false);
  });

  it("nach Buchung mit anderer Nummer kein Erstanschreiben an die Formular-Nummer", () => {
    expect(erstanschreibenNachBuchung({ formPhone: "4915112345678", buchungsNummern: ["4917612345678"] })).toBe("ueberspringen");
    expect(erstanschreibenNachBuchung({ formPhone: "4915112345678", buchungsNummern: ["4915112345678"] })).toBe("senden");
    expect(erstanschreibenNachBuchung({ formPhone: "4915112345678", buchungsNummern: [] })).toBe("senden");
  });
});

describe("Ersatz (Datenbank-Teil)", () => {
  const deps = () => ({ sendSms: h.sms, sendLeadEmail: h.mail as never });

  it("Buchung 09:17 für 11:00, kein WhatsApp, E-Mail da: Bestätigung per Mail und SMS, 15 Minuten per SMS und Mail", async () => {
    const b = await terminErsatz("t1", "bestaetigung", { now: BUCHUNG, grund: "kein_whatsapp", deps: deps() });
    expect(b).toMatchObject({ status: "erledigt", mail: "gesendet", sms: "gesendet", zugestellt: true });
    expect(h.einladung).toHaveBeenCalledTimes(1);
    expect(h.sms).toHaveBeenCalledTimes(1);
    // An die Nummer aus der Buchung (Chat des Termins), nicht an die Formular-Nummer
    expect(h.sms.mock.calls[0][0]).toBe("4917612345678");
    expect(h.sms.mock.calls[0][1]).toContain("heute, 19.12., um 11:00 Uhr per Video");

    const g = await terminErsatz("t1", "gleich", { now: GLEICH, grund: "kein_whatsapp", deps: deps() });
    expect(g).toMatchObject({ status: "erledigt", mail: "gesendet", sms: "gesendet" });
    expect(h.mail).toHaveBeenCalledWith("t1", "gleich", { now: GLEICH });
    expect(h.sms.mock.calls[1][1]).toBe(
      "Gleich geht es los: Herr Barg wartet um 11:00 Uhr im Videoraum auf Sie: https://meet.example.com/abc-defg. Verschieben: https://app.example.de/book/manage/tok",
    );
    // Verlauf: Kanal und Status sichtbar, ohne Links
    expect(h.history.at(-1)).toMatch(/^Erinnerung 15 Minuten vorher: WhatsApp nicht möglich \(kein WhatsApp für diese Nummer\)\. Ersatz: per E-Mail gesendet; per SMS gesendet an \+4917612345678/);
    expect(h.history.at(-1)).not.toContain("https://");
  });

  it("kein Doppelversand: zweiter Auslöser (z. B. Webhook) sendet nichts mehr", async () => {
    await terminErsatz("t1", "gleich", { now: GLEICH, grund: "vorlage", deps: deps() });
    const zweit = await terminErsatz("t1", "gleich", { now: GLEICH, grund: "zustellung", deps: deps() });
    expect(zweit).toEqual({ status: "schon" });
    expect(h.sms).toHaveBeenCalledTimes(1);
    expect(h.mail).toHaveBeenCalledTimes(1);
  });

  it("Vortag, kein WhatsApp: keine SMS (nur die Vortags-Mail)", async () => {
    const r = await terminErsatz("t1", "vortag", { now: VORTAG, grund: "kein_whatsapp", deps: deps() });
    expect(r).toMatchObject({ status: "erledigt", mail: "vorhanden", sms: "nicht_termintag" });
    expect(h.sms).not.toHaveBeenCalled();
    expect(h.mail).not.toHaveBeenCalled();
  });

  it("Bestätigung am Vortag: nur E-Mail", async () => {
    const r = await terminErsatz("t1", "bestaetigung", { now: VORTAG, grund: "kein_whatsapp", deps: deps() });
    expect(r).toMatchObject({ mail: "gesendet", sms: "nicht_termintag" });
    expect(h.sms).not.toHaveBeenCalled();
  });

  it("„STOPP“ bei WhatsApp: nur E-Mail, keine SMS", async () => {
    const r = await terminErsatz("t1", "stunde", { now: GLEICH, grund: "abgemeldet", deps: deps() });
    expect(r).toMatchObject({ mail: "gesendet", sms: "abgemeldet" });
    expect(h.sms).not.toHaveBeenCalled();
  });

  it("Guthaben leer: nur Mail, kein Absturz", async () => {
    h.sms.mockImplementation(async () => ({ status: "failed", code: "500", error: "HTTP 200 500" }) as never);
    const r = await terminErsatz("t1", "gleich", { now: GLEICH, grund: "kein_whatsapp", deps: deps() });
    expect(r).toMatchObject({ status: "erledigt", mail: "gesendet", sms: "guthaben", zugestellt: true });
  });

  it("Festnetz ohne Mail: kein Ersatz, Verlauf sagt „bitte anrufen“", async () => {
    h.conv = { contactPhone: "49301234567", contactName: "Max Barg", optedOutAt: null };
    h.lead = { ...h.lead!, phone: "49301234567" };
    h.mail.mockImplementationOnce(async () => ({ sent: false, reason: "no_email" }));
    const r = await terminErsatz("t1", "gleich", { now: GLEICH, grund: "kein_whatsapp", deps: deps() });
    expect(r).toMatchObject({ zugestellt: false, sms: "keine_handynummer", mail: "keine_adresse" });
    expect(h.history.at(-1)).toContain("bitte anrufen");
  });
});
