// Fall Lohmann, Sonntag 29.11.2026 (Ole, dringend): Kfz-Lead bucht sonntags 09:23 für Montag 10:00, bekommt 09:27 die
// Komplettcheck-Frage mit Knöpfen und tippt 09:29 frei: „Ich kenne mich aber nicht so aus. (Technik).Anruf über Whats App.
// Immo über Allianz versichert“. Danach kam keine Antwort mehr (bot-stumm meldete den Lead).
//   1. Freitext auf den Komplettcheck, sonntags: es kommt immer eine Antwort (Assistent bzw. nächste Strecken-Nachricht)
//   2. Sicherheitsnetz: bleibt eine Lead-Nachricht trotzdem ohne Antwort, greift der Nachholer (bot-stumm) auch sonntags
// Aufbau wie tests/integration/kfz-bitte-reihenfolge.test.ts (WhatsApp, Kalender, Policen-Modul und LLM simuliert).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

type Block = { type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input: unknown };
// bremse: der nächste KI-Aufruf wartet darauf (langsamer Zug, Fall Zosel)
const st: { ai: number; queue: Block[][]; reqs: unknown[]; bremse: Promise<void> | null } = { ai: 0, queue: [], reqs: [], bremse: null };
const waSend = vi.fn();
vi.mock("@/lib/whatsapp/dialog360", async (orig) => {
  const real = await orig<typeof import("@/lib/whatsapp/dialog360")>();
  return {
    ...real,
    sendText: (...a: unknown[]) => waSend("text", ...a),
    sendTemplate: (...a: unknown[]) => waSend("template", ...a),
    sendButtons: (...a: unknown[]) => waSend("buttons", ...a),
    sendList: (...a: unknown[]) => waSend("list", ...a),
    sendDocument: (...a: unknown[]) => waSend("document", ...a),
  };
});
vi.mock("@/lib/push", () => {
  const rec = async () => ({ sent: 1, removed: 0, errors: [] });
  return { sendToAdmins: rec, sendToBuyersOfCustomer: rec, sendToUser: rec };
});
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      create: async (req: unknown) => {
        st.ai++;
        st.reqs.push(req);
        const content = st.queue.shift() ?? [{ type: "text", text: "Alles klar." }];
        if (st.bremse) {
          const b = st.bremse;
          st.bremse = null;
          await b;
        }
        return { content, stop_reason: "end_turn" };
      },
    };
  },
}));
vi.mock("@/lib/whatsapp/erstinfo-pdf", () => ({ sendErstinfoPdf: async () => "already", sendErstinfo: async () => "already" }));
// Kalender: freie Zeiten relativ zu slotBase, Buchung legt nur den Termin an
const cal = { base: Date.now(), busy: new Set<string>(), langBelegt: false, verlegt: [] as [string, string][] };
// Mails an den Lead (lib/calendar/lead-email.ts): Art, Adresse (Chat) und Ende des Termins beim Versand
const mails: { id: string; kind: string; ende: string; an?: string | null }[] = [];
// Policen-Modul (lib/policen/server.ts): Bitte nur mit Schalter, Erinnern nur mit Opt-in; Antwort auf die Einwilligung
const policenModul = { an: true, optIn: new Set<string>() };
vi.mock("@/lib/policen/server", async (orig) => {
  const real = await orig<typeof import("@/lib/policen/server")>();
  return {
    ...real,
    policenBitteFuerChat: async () => {
      if (!policenModul.an) return null;
      const { policenBitte } = await import("@/lib/policen/bitte");
      return policenBitte({ an: "sie", vermittler: { nom: "Herr Kannapinn", dat: "Herrn Kannapinn", anrede: "Herr" }, kfz: true });
    },
    darfPolicenErinnern: async (leadId: string) => policenModul.an && policenModul.optIn.has(leadId),
    // Satz am Vortag: ohne Opt-in (A8 a), aber nur mit eingeschalteter Funktion
    darfPolicenVortagSatz: async (leadId: string, now?: Date) => policenModul.an && real.darfPolicenVortagSatz(leadId, now),
    handlePolicenAntwort: async (conversationId: string, o: { payload?: string | null }) => {
      if (o.payload !== "policen:ja" && o.payload !== "policen:nein") return { handled: false };
      const { prisma } = await import("@/lib/prisma");
      const { sendWhatsAppMessage } = await import("@/lib/whatsapp/gateway");
      const c = await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId }, select: { customerId: true, contactPhone: true } });
      const { lieberNichtText, nachEinwilligungText } = await import("@/lib/policen/bitte");
      await sendWhatsAppMessage({ customerId: c.customerId, to: c.contactPhone, body: o.payload === "policen:ja" ? nachEinwilligungText("sie") : lieberNichtText("sie"), sentBy: "bot" });
      return { handled: true };
    },
  };
});
vi.mock("@/lib/calendar/lead-email", async (orig) => {
  const real = await orig<typeof import("@/lib/calendar/lead-email")>();
  const { prisma } = await import("@/lib/prisma");
  return {
    ...real,
    sendLeadEmail: async (id: string, kind: string) => {
      const t = await prisma.appointment.findUniqueOrThrow({ where: { id }, select: { conversationId: true, startsAt: true, endsAt: true } });
      const conv = t.conversationId ? await prisma.conversation.findUnique({ where: { id: t.conversationId }, select: { contactEmail: true } }) : null;
      if (!conv?.contactEmail) return { sent: false, reason: "no_email" };
      mails.push({ id, kind, ende: (t.endsAt ?? new Date(t.startsAt.getTime() + 30 * 60_000)).toISOString(), an: conv.contactEmail });
      return { sent: true, to: conv.contactEmail };
    },
  };
});
const slotsAb = (base: number) => {
  const iso = (h: number) => new Date(Math.ceil(base / 3600_000) * 3600_000 + h * 3600_000).toISOString();
  return [iso(3), iso(4), iso(26), iso(27), iso(50)].filter((s) => !cal.busy.has(s)).map((s) => ({ start: s, end: new Date(new Date(s).getTime() + 30 * 60_000).toISOString() }));
};
vi.mock("@/lib/calendar", async (orig) => {
  const real = await orig<typeof import("@/lib/calendar")>();
  const { prisma } = await import("@/lib/prisma");
  return {
    ...real,
    bookingDurationMin: async () => 30,
    bookingPausedUntil: async () => null,
    suggestSlots: async () => slotsAb(cal.base),
    adapterFor: async () => ({
      getBusy: async (min: Date, max: Date) => (cal.langBelegt ? [{ start: min, end: max }] : []),
      updateEventEnd: async () => {},
      updateEventTime: async (id: string, start: Date) => {
        cal.verlegt.push([id, start.toISOString()]);
      },
    }),
    bookAppointment: async (o: { customerId: string; leadId: string | null; conversationId: string; start: string; mode: string }) => {
      if (cal.busy.has(o.start)) throw new real.SlotBusyError();
      const a = await prisma.appointment.create({ data: { customerId: o.customerId, leadId: o.leadId, conversationId: o.conversationId, startsAt: new Date(o.start), mode: o.mode, meetUrl: "https://meet.google.com/abc-defg-hij", status: "booked", calendarEventId: "ev1" } });
      return { appointmentId: a.id, meetUrl: a.meetUrl, start: o.start, manageUrl: "https://x/manage" };
    },
    // Verschieben durch den Assistenten (Splittest termin_zusage, „Lieber andere Zeit“): neuer Termin, alter abgesagt
    rescheduleAppointment: async (o: { appointmentId: string; start: string }) => {
      const alt = await prisma.appointment.findUniqueOrThrow({ where: { id: o.appointmentId } });
      const neu = await prisma.appointment.create({ data: { customerId: alt.customerId, leadId: alt.leadId, conversationId: alt.conversationId, startsAt: new Date(o.start), mode: alt.mode, meetUrl: alt.meetUrl, status: "booked", calendarEventId: "ev2" } });
      await prisma.appointment.update({ where: { id: alt.id }, data: { status: "cancelled" } });
      return { appointmentId: neu.id, meetUrl: neu.meetUrl, start: o.start, manageUrl: "https://x/manage" };
    },
  };
});

import { prisma } from "@/lib/prisma";
import { encryptSecret } from "@/lib/encryption";
import { handleInboundPayload, sendWhatsAppMessage } from "@/lib/whatsapp/gateway";
import { runBotStumm } from "@/lib/whatsapp/bot-stumm";
import { runStreckeAbschliessen } from "@/lib/whatsapp/termin-strecke";
import { KOMPLETTCHECK_RE } from "@/lib/whatsapp/gespraech";
import { cleanupCustomer, makeBuyer, makeCustomer, ohneSplittest, requireTestDb } from "./db";

ohneSplittest("termin_zusage");
ohneSplittest("partner_vor_termin", "termin_gebucht");

const uid = () => Math.random().toString(36).slice(2, 10);
let seq = 0;
const newPhone = () => `4917${String(Date.now()).slice(-6)}${String(++seq).padStart(3, "0")}`;
const HOUR = 3600_000;
const MIN = 60_000;
/** Sonntag, 29.11.2026, 09:23 Berlin (08:23 UTC): Buchung im Chat */
const SONNTAG_0923 = new Date("2026-11-29T08:23:00Z");
const FREITEXT = "Ich kenne mich aber nicht so aus. (Technik).Anruf über Whats App. Immo über Allianz versichert";

const gesendet = (): string[] => waSend.mock.calls.map((c) => String(c[3] ?? ""));

describe("Freitext auf den Komplettcheck am Sonntag (Fall Lohmann, 29.11.2026)", () => {
  let customerId = "";
  const pnid = `pnid-kcs-${uid()}`;
  const value = (extra: Record<string, unknown>) => ({ messaging_product: "whatsapp", metadata: { phone_number_id: pnid, display_phone_number: "4930123456789" }, ...extra });
  const inbound = (from: string, m: Record<string, unknown>) =>
    handleInboundPayload({ entry: [{ changes: [{ field: "messages", value: value({ contacts: [{ profile: { name: "Detlef" } }], messages: [{ from, id: `wamid.in-${uid()}`, ...m }] }) }] }] });
  const text = (from: string, body: string) => inbound(from, { type: "text", text: { body } });
  const knopf = (from: string, id: string, title: string) => inbound(from, { type: "interactive", interactive: { type: "button_reply", button_reply: { id, title } } });

  beforeAll(async () => {
    Object.assign(process.env, {
      POLICEN_S3_ENDPOINT: "https://test123.eu.r2.cloudflarestorage.com",
      POLICEN_S3_BUCKET: "pg-policen-eu",
      POLICEN_S3_ACCESS_KEY_ID: "id",
      POLICEN_S3_SECRET_ACCESS_KEY: "secret",
      POLICEN_SCHLUESSEL: Buffer.alloc(32, 11).toString("base64"),
    });
    requireTestDb();
    process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
    process.env.ANTHROPIC_API_KEY ||= "test";
    const c = await makeCustomer({ name: `Agentur Kannapinn ${uid()}`, leadAddress: "sie" });
    customerId = c.id;
    await makeBuyer(customerId, "owner");
    await prisma.erstinformation.create({ data: { customerId, token: `tok-${uid()}`, name: "Ole Kannapinn", anrede: "Herr" } });
    await prisma.agentConfig.create({ data: { customerId, active: true, outreachEnabled: false, followUpSequencesEnabled: true, systemPrompt: "Test" } });
    await prisma.whatsAppAccount.create({ data: { customerId, status: "connected", phoneNumberId: pnid, apiKeyEnc: encryptSecret("k") } });
  });
  afterAll(() => cleanupCustomer(customerId));
  beforeEach(() => {
    process.env.VORBEREITUNG_FRAGEN = "1";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SONNTAG_0923);
    st.ai = 0;
    st.queue = [];
    st.bremse = null;
    cal.base = Date.now();
    policenModul.an = true;
    waSend.mockReset();
    waSend.mockImplementation(async () => ({ messageId: `wamid.out-${uid()}`, raw: {} }));
  });
  afterEach(() => vi.useRealTimers());

  /** Kfz-Lead schreibt sonntags, bucht per Knopf für Montag; danach steht die Komplettcheck-Frage offen. */
  async function gebuchtKomplettcheckOffen(o: { entscheidungOffen?: boolean } = {}) {
    const now = new Date();
    const phone = newPhone();
    const lead = await prisma.lead.create({
      data: { customerId, name: "Detlef Zosel", phone, email: "detlef@example.com", source: "Kfz-Versicherung", status: "Im Gespräch", reached: true, outreachAt: new Date(now.getTime() - 3 * HOUR), formData: [{ label: "Postleitzahl", value: "80331" }] },
    });
    const conv = await prisma.conversation.create({
      data: {
        customerId, leadId: lead.id, contactPhone: phone, contactName: "Detlef", botActive: true, qualified: true,
        windowExpiresAt: new Date(now.getTime() + 23 * HOUR), lastMessageAt: now,
        qualificationData: { ...(o.entscheidungOffen ? {} : { entscheidung: "Entscheidet allein" }), geburt: "14.05.1965", beruf: "nicht im öffentlichen Dienst", kfzVertrag: "Wechsel; Vollkasko; keine Schäden", kfzFahrer: "privat, Führerschein 1985, nur ich", kfzDetails: "12.000 km, bezahlt" },
        messages: { create: [{ direction: "outbound", body: "Hallo, danke für Ihre Anfrage zur Kfz-Versicherung!", sentBy: "system", createdAt: new Date(now.getTime() - 3 * HOUR) }, { direction: "inbound", body: "Hallo", createdAt: new Date(now.getTime() - 2 * MIN) }] },
      },
    });
    const start = slotsAb(cal.base)[2].start; // Montag
    await knopf(phone, `slot:${start}`, "Mo 10 Uhr");
    const appt = await prisma.appointment.findFirstOrThrow({ where: { leadId: lead.id, status: "booked" } });
    // Fragen der Terminvorbereitung (Fragen-Engine, im Betrieb an) bis zur Komplettcheck-Frage beantworten
    for (let i = 0; i < 12 && !KOMPLETTCHECK_RE.test(gesendet().at(-1) ?? ""); i++) {
      const last = waSend.mock.calls.at(-1)!;
      const opt = last[0] === "list" ? (last[4] as { zeilen: { id: string; title: string }[] }).zeilen[0] : last[0] === "buttons" ? (last[4] as { id: string; title: string }[])[0] : null;
      vi.setSystemTime(new Date(Date.now() + 20_000));
      if (opt) await inbound(phone, { type: "interactive", interactive: { type: last[0] === "list" ? "list_reply" : "button_reply", [last[0] === "list" ? "list_reply" : "button_reply"]: { id: opt.id, title: opt.title } } });
      else await text(phone, /Fahrzeug aktuell versichert/.test(gesendet().at(-1)!) ? "HUK bis 12/2026" : /Jahr/.test(gesendet().at(-1)!) ? "2005" : "ja");
    }
    expect(gesendet().at(-1)).toMatch(KOMPLETTCHECK_RE);
    vi.setSystemTime(new Date(SONNTAG_0923.getTime() + 6 * MIN)); // 09:29
    return { lead, conv, phone, appt };
  }

  const komplett = (ja: boolean) => ({ type: "tool_use" as const, id: `k-${uid()}`, name: "komplettcheck", input: { ja } });

  const komplettcheckGemerkt = async (convId: string) => (await prisma.message.count({ where: { conversationId: convId, direction: "internal", kind: "komplettcheck" } })) > 0;

  it("Assistent wertet den Freitext als Nein (Werkzeug komplettcheck): die nächste Nachricht kommt sofort, auch sonntags", async () => {
    const { phone, conv } = await gebuchtKomplettcheckOffen();
    st.queue.push([komplett(false)], [{ type: "text", text: "" }]);
    const ab = gesendet().length;
    await text(phone, FREITEXT);
    expect(gesendet().slice(ab)).toHaveLength(2); // Policen-Bitte (Kfz) und Einwilligung
    expect(gesendet()[ab]).toMatch(/^Alles klar\. Damit Herr Kannapinn Ihren Beitrag vorab rechnen kann/);
    expect(await komplettcheckGemerkt(conv.id)).toBe(true);
  });

  it("Assistent wertet den Freitext als Ja: die Vertragsfrage kommt sofort, auch sonntags", async () => {
    const { phone } = await gebuchtKomplettcheckOffen();
    st.queue.push([komplett(true)], [{ type: "text", text: "" }]);
    const ab = gesendet().length;
    await text(phone, FREITEXT);
    expect(gesendet().slice(ab)).toHaveLength(1);
    expect(gesendet()[ab]).toMatch(/Welche Versicherungen haben Sie heute schon\?/);
  });

  it("Assistent antwortet frei (Rückfrage): die Antwort geht raus", async () => {
    const { phone } = await gebuchtKomplettcheckOffen();
    const antwort = "Kein Problem, das schaut sich Herr Kannapinn im Termin mit Ihnen an. Soll er dabei auch kurz über Ihre anderen Versicherungen schauen?";
    st.queue.push([{ type: "text", text: antwort }]);
    const ab = gesendet().length;
    await text(phone, FREITEXT);
    expect(gesendet().slice(ab)).toEqual([antwort]);
  });

  // Ursache im Fall Lohmann: Der Prompt sagte bei offenem Komplettcheck „Die App schickt dann die nächste Nachricht
  // selbst: schreib nichts dazu“. War die Antwort weder klar Ja noch Nein, rief der Assistent das Werkzeug nicht auf und
  // schrieb nichts (auch im Rückfall ohne Werkzeuge nicht): kein Fehler, keine Nachricht.
  it("Assistent schreibt nichts (auch im Rückfall): die App fragt einmal mit Knöpfen nach, sofort, auch sonntags", async () => {
    const { phone, conv } = await gebuchtKomplettcheckOffen();
    st.queue.push([{ type: "text", text: "" }], [{ type: "text", text: "" }]);
    const ab = gesendet().length;
    await text(phone, FREITEXT);
    const neu = waSend.mock.calls.slice(ab);
    expect(neu).toHaveLength(1);
    expect(neu[0][0]).toBe("buttons");
    expect(String(neu[0][3])).toMatch(KOMPLETTCHECK_RE);
    expect(String(neu[0][3])).not.toMatch(/[–—]/);
    expect((neu[0][4] as { id: string }[]).map((b) => b.id)).toEqual(["komplettcheck:ja", "komplettcheck:nein"]);
    // Nachfrage nur einmal: schweigt der Assistent wieder, kommt die kurze Antwort mit Aufgabe für den Vermittler
    st.queue.push([{ type: "text", text: "" }], [{ type: "text", text: "" }]);
    vi.setSystemTime(new Date(Date.now() + MIN));
    await text(phone, "Weiß ich nicht");
    expect(gesendet().slice(ab + 1)).toEqual(["Danke, ich habe es notiert. Herr Kannapinn meldet sich dazu."]);
    const c = await prisma.conversation.findUniqueOrThrow({ where: { id: conv.id }, select: { needsAttention: true } });
    expect(c.needsAttention).toBe(true);
    // Das Sicherheitsnetz im Cron (bot-stumm) hat danach nichts mehr zu tun
    vi.setSystemTime(new Date(Date.now() + 5 * MIN));
    await runBotStumm();
    expect(gesendet().slice(ab + 2)).toEqual([]);
  });

  // Versandruhe nur für unaufgeforderte Nachrichten: Hat der Lead auf eine Frage der Strecke geschrieben (Rückfrage, die
  // der Assistent beantwortet hat), geht es nach einer Stunde auch sonntags weiter (im offenen 24-Std.-Fenster).
  it("Rückfrage zu „Entscheidet noch jemand mit?“ am Sonntag: nach einer Stunde der nächste Schritt, nicht erst am Montag", async () => {
    const { phone } = await gebuchtKomplettcheckOffen({ entscheidungOffen: true });
    await knopf(phone, "komplettcheck:nein", "Nein, danke");
    expect(waSend.mock.calls.at(-1)![4]).toEqual(expect.arrayContaining([expect.objectContaining({ id: expect.stringMatching(/^partner:/) })]));
    st.queue.push([{ type: "text", text: "Damit beide beim Termin dabei sein können, falls Sie gemeinsam entscheiden." }]);
    vi.setSystemTime(new Date(Date.now() + MIN));
    await text(phone, "Wieso fragen Sie das?");
    const ab = gesendet().length;
    vi.setSystemTime(new Date(Date.now() + 61 * MIN)); // Sonntag 10:31
    expect((await runStreckeAbschliessen()).gesendet).toBe(1);
    expect(gesendet()[ab]).toMatch(/Fahrzeugschein/);
  });

  it("ohne Nachricht des Leads seit der Frage: sonntags weiter Ruhe (unaufgefordert)", async () => {
    await gebuchtKomplettcheckOffen();
    const ab = gesendet().length;
    vi.setSystemTime(new Date(Date.now() + 61 * MIN));
    expect((await runStreckeAbschliessen()).gesendet).toBe(0);
    expect(gesendet().slice(ab)).toEqual([]);
  });

  // Fall Zosel (Ole, 29.11.2026): „Der Bot hat dann doch noch geantwortet. Am Ende aber wieder 2x das gleiche
  // geschrieben.“ Der erste Zug brauchte länger als 2 Min., der Nachholer (bot-stumm) startete einen zweiten.
  describe("höchstens eine Antwort je Lead-Nachricht", () => {
    const bremsen = () => {
      let los!: () => void;
      st.bremse = new Promise<void>((r) => (los = r));
      return () => los();
    };
    const bisKiAufruf = async (n: number) => {
      for (let i = 0; i < 400 && st.ai < n; i++) await new Promise((r) => setTimeout(r, 10));
      expect(st.ai).toBe(n);
    };

    it("langsamer erster Zug: der Nachholer wartet, genau eine Antwort", async () => {
      const { phone } = await gebuchtKomplettcheckOffen();
      st.ai = 0;
      const los = bremsen();
      st.queue.push([{ type: "text", text: "Etwa eine halbe Stunde. Soll Herr Kannapinn dabei auch über Ihre anderen Versicherungen schauen?" }]);
      const ab = gesendet().length;
      const zug = text(phone, "Wie lange geht das?");
      await bisKiAufruf(1);
      vi.setSystemTime(new Date(Date.now() + 3 * MIN));
      await runBotStumm();
      expect(st.ai).toBe(1); // kein zweiter Zug, solange der erste läuft
      expect(gesendet().slice(ab)).toEqual([]);
      los();
      await zug;
      expect(gesendet().slice(ab)).toHaveLength(1);
      vi.setSystemTime(new Date(Date.now() + 3 * MIN));
      await runBotStumm();
      expect(gesendet().slice(ab)).toHaveLength(1);
    });

    it("erster Zug hängt über 5 Min.: der Nachholer antwortet, der späte erste Zug schickt nichts mehr", async () => {
      const { phone } = await gebuchtKomplettcheckOffen();
      st.ai = 0;
      const los = bremsen();
      st.queue.push([{ type: "text", text: "Antwort aus dem ersten Zug" }], [{ type: "text", text: "Antwort aus dem zweiten Versuch" }]);
      const ab = gesendet().length;
      const zug = text(phone, "Wie lange geht das?");
      await bisKiAufruf(1);
      vi.setSystemTime(new Date(Date.now() + 6 * MIN));
      await runBotStumm();
      expect(gesendet().slice(ab)).toEqual(["Antwort aus dem zweiten Versuch"]);
      los();
      await zug;
      expect(gesendet().slice(ab)).toEqual(["Antwort aus dem zweiten Versuch"]);
    });

    it("gleicher Text wie eine der letzten 3 ausgehenden Nachrichten: nicht noch einmal, auch nach einer Nachricht des Leads", async () => {
      const { phone } = await gebuchtKomplettcheckOffen();
      const ab = gesendet().length;
      const body = "Danke, ich habe es notiert. Herr Kannapinn meldet sich dazu.";
      await sendWhatsAppMessage({ customerId, to: phone, body, sentBy: "bot" });
      const zweite = await sendWhatsAppMessage({ customerId, to: phone, body: `${body} `, sentBy: "bot" });
      expect(zweite.messageId).toBeNull();
      await sendWhatsAppMessage({ customerId, to: phone, body: "Bis morgen!", sentBy: "bot" });
      vi.setSystemTime(new Date(Date.now() + MIN));
      await prisma.message.create({ data: { conversation: { connect: { customerId_contactPhone: { customerId, contactPhone: phone } } }, direction: "inbound", body: "Ok" } });
      vi.setSystemTime(new Date(Date.now() + MIN));
      expect((await sendWhatsAppMessage({ customerId, to: phone, body, sentBy: "system" })).messageId).toBeNull();
      expect(gesendet().slice(ab)).toEqual([body, "Bis morgen!"]);
      // von Hand (Vermittler) immer
      await sendWhatsAppMessage({ customerId, to: phone, body, sentBy: "agent" });
      expect(gesendet().slice(ab)).toHaveLength(3);
    });
  });

  // Fall Zosel, Korrektur Ole: Bot antwortete, Lead schrieb „Danke“, der Bot wiederholte seine vorige Nachricht.
  describe("„Danke“ nach der Antwort: nie dieselbe Nachricht noch einmal", () => {
    const antwort = "Kein Problem, das schaut sich Herr Kannapinn im Termin mit Ihnen an. Soll er dabei auch kurz über Ihre anderen Versicherungen schauen?";

    it("Assistent antwortet frei, Lead „Danke“, Assistent wiederholt sich: nichts geht raus, kein Sicherheitsnetz", async () => {
      const { phone } = await gebuchtKomplettcheckOffen();
      st.queue.push([{ type: "text", text: antwort }]);
      const ab = gesendet().length;
      await text(phone, FREITEXT);
      expect(gesendet().slice(ab)).toEqual([antwort]);
      for (const dank of ["Danke", "Danke!", "ok danke", "👍"]) {
        st.queue.push([{ type: "text", text: antwort }]);
        vi.setSystemTime(new Date(Date.now() + MIN));
        await text(phone, dank);
      }
      vi.setSystemTime(new Date(Date.now() + 6 * MIN));
      await runBotStumm();
      expect(gesendet().slice(ab)).toEqual([antwort]);
    });

    it("Nachfrage der App mit Knöpfen, dann „Danke!“: keine zweite Nachfrage, keine kurze Antwort, Ruhe", async () => {
      const { phone } = await gebuchtKomplettcheckOffen();
      st.queue.push([{ type: "text", text: "" }], [{ type: "text", text: "" }]);
      const ab = gesendet().length;
      await text(phone, FREITEXT);
      expect(gesendet().slice(ab)).toHaveLength(1);
      expect(gesendet()[ab]).toMatch(KOMPLETTCHECK_RE);
      st.queue.push([{ type: "text", text: "" }]);
      vi.setSystemTime(new Date(Date.now() + MIN));
      await text(phone, "Danke!");
      vi.setSystemTime(new Date(Date.now() + 6 * MIN));
      await runBotStumm();
      expect(gesendet().slice(ab)).toHaveLength(1);
    });

    it("Assistent stellt auf „Danke“ eine (umformulierte) Frage: entfällt; ein kurzes „Gern!“ geht einmal raus", async () => {
      const { phone } = await gebuchtKomplettcheckOffen();
      st.queue.push([{ type: "text", text: antwort }]);
      const ab = gesendet().length;
      await text(phone, FREITEXT);
      st.queue.push([{ type: "text", text: "Gern! Darf Herr Kannapinn auch Ihre übrigen Verträge anschauen?" }]);
      vi.setSystemTime(new Date(Date.now() + MIN));
      await text(phone, "Danke");
      st.queue.push([{ type: "text", text: "Gern!" }]);
      vi.setSystemTime(new Date(Date.now() + MIN));
      await text(phone, "ok");
      st.queue.push([{ type: "text", text: "Gern!" }]);
      vi.setSystemTime(new Date(Date.now() + MIN));
      await text(phone, "Danke nochmal");
      expect(gesendet().slice(ab)).toEqual([antwort, "Gern!"]);
    });
  });
});
