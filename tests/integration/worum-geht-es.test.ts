// Erfolgsseite der Buchung (Ole, 19.12.2026): „Worum geht es?“ bei Buchung über den allgemeinen Terminlink (Chat ohne
// Lead, kein Produkt) und Fragen ohne WhatsApp-Chat (Lead mit Produkt, Termin ohne Chat). Echte Test-Datenbank.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/push", () => ({
  sendToUser: vi.fn(async () => {}),
  sendToBuyersOfCustomer: vi.fn(async () => {}),
  sendToAdmins: vi.fn(async () => ({ sent: 0, removed: 0, errors: [] })),
}));

import { prisma } from "@/lib/prisma";
import { NICHT_AUF_SEITE, schrittErledigt, schrittMerken, seiteLaeuft, seitenAntwort, seitenGezeigt, seitenStand, worumGezeigt, worumOffen, worumWahl } from "@/lib/whatsapp/termin-strecke";
import { worumProdukte } from "@/lib/worum-produkte";
import { loadVorabAuswertung } from "@/lib/vorab-auswertung";
import { cleanupCustomer, makeCustomer, requireTestDb } from "./db";

const ENV = process.env.VORBEREITUNG_FRAGEN;
const DAY = 86_400_000;
const ids: string[] = [];
const uid = () => Math.random().toString(36).slice(2, 10);

beforeAll(() => requireTestDb());
beforeEach(() => {
  process.env.VORBEREITUNG_FRAGEN = "1";
});
afterEach(() => {
  process.env.VORBEREITUNG_FRAGEN = ENV;
});
afterAll(async () => {
  for (const id of ids) await cleanupCustomer(id);
});

async function agentur(an: "sie" | "du") {
  const c = await makeCustomer({ leadAddress: an, isTest: false });
  ids.push(c.id);
  for (const p of ["Hausrat", "Zahnzusatzversicherung", "Privathaftpflicht"]) {
    await prisma.leadSource.create({ data: { formId: `f_${uid()}`, customerId: c.id, productKey: p } });
  }
  return c;
}

/** Buchung über den allgemeinen Link: Chat über die Nummer, kein Lead, kein Produkt. */
async function allgemeineBuchung(customerId: string) {
  const conv = await prisma.conversation.create({ data: { customerId, contactPhone: `+49151${Math.floor(Math.random() * 1e8)}`, contactName: "Lena Krause", contactEmail: "lena@example.de" } });
  const t = await prisma.appointment.create({
    data: { customerId, conversationId: conv.id, mode: "video", startsAt: new Date(Date.now() + 2 * DAY), status: "booked", manageToken: `tok_${uid()}_xxxxxxxx` },
  });
  return { conv, t };
}

describe("allgemeiner Terminlink: „Worum geht es?“", () => {
  for (const an of ["sie", "du"] as const) {
    it(`${an}: Produkt Hausrat gewählt, Fragen erscheinen (ohne Adresse) und werden gespeichert`, async () => {
      const c = await agentur(an);
      const { conv, t } = await allgemeineBuchung(c.id);
      // ohne Produkt keine Fragen, aber die Auswahl
      expect(await seitenStand(conv.id, t.id)).toBeNull();
      expect(await worumOffen(conv.id, t.id)).toBe(true);
      // nur Produkte mit Fragen (Zahn nicht)
      expect(await worumProdukte(c.id)).toEqual(["Hausrat", "Privathaftpflicht"]);
      await worumGezeigt(conv.id, t.id, 2);

      expect(await worumWahl(conv.id, t.id, "Hausrat")).toBe(true);
      expect(await worumOffen(conv.id, t.id)).toBe(false);
      const c1 = await prisma.conversation.findUniqueOrThrow({ where: { id: conv.id }, select: { qualificationData: true } });
      expect((c1.qualificationData as { interesse?: string }).interesse).toBe("Hausrat");

      const st = await seitenStand(conv.id, t.id);
      expect(st?.fragen.length).toBeGreaterThan(0);
      expect(st!.fragen.map((f) => f.id)).not.toContain([...NICHT_AUF_SEITE][0]);
      // einfachste zuerst: die erste Frage ist eine Auswahl
      expect(st!.fragen[0].optionen.length).toBeGreaterThan(0);
      // Ansprache
      const texte = st!.fragen.map((f) => f.frage).join(" ");
      if (an === "du") expect(texte).toMatch(/\b(du|dein|deine|dich)\b/i);
      else expect(texte).toMatch(/\b(Sie|Ihr|Ihre)\b/);
      await seitenGezeigt(conv.id, t.id, st!.offenHaupt);

      const f = st!.fragen[0];
      const r = await seitenAntwort(conv.id, t.id, f.id, { option: f.optionen[0].id });
      expect(r?.ok).toBe(true);
      const nachher = await seitenStand(conv.id, t.id);
      expect(nachher!.fragen.map((x) => x.id)).not.toContain(f.id);
      const merker = await prisma.message.findMany({ where: { conversationId: conv.id, direction: "internal" }, select: { kind: true } });
      expect(merker.map((m) => m.kind)).toEqual(expect.arrayContaining(["seite_worum", "seite_worum_wahl", "seite_fragen", "angabe_antwort"]));
    });
  }

  it("„Etwas anderes“: keine Fragen, Auswahl nicht noch einmal", async () => {
    const c = await agentur("du");
    const { conv, t } = await allgemeineBuchung(c.id);
    expect(await worumWahl(conv.id, t.id, null)).toBe(true);
    expect(await worumOffen(conv.id, t.id)).toBe(false);
    expect(await seitenStand(conv.id, t.id)).toBeNull();
    const c1 = await prisma.conversation.findUniqueOrThrow({ where: { id: conv.id }, select: { qualificationData: true } });
    expect(c1.qualificationData).toBeNull();
  });

  it("Lead mit Produkt: keine Auswahl", async () => {
    const c = await agentur("sie");
    const { conv, t } = await allgemeineBuchung(c.id);
    const lead = await prisma.lead.create({ data: { customerId: c.id, name: "Lena Krause", phone: conv.contactPhone, source: "Zahnzusatzversicherung" } });
    await prisma.conversation.update({ where: { id: conv.id }, data: { leadId: lead.id } });
    expect(await worumOffen(conv.id, t.id)).toBe(false);
    // Gesundheitsprodukt: keine Fragen auf der Seite
    expect(await seitenStand(conv.id, t.id)).toBeNull();
  });
});

describe("Lead mit Produkt, Termin ohne WhatsApp-Chat", () => {
  it("Fragen aus dem Produkt des Leads, Antworten am Lead und Merker am Termin, Messung zählt mit", async () => {
    const c = await agentur("sie");
    const lead = await prisma.lead.create({
      data: { customerId: c.id, name: "Jonas Becker", email: "jonas@example.de", source: "Hausrat", formData: [{ label: "Straße und Hausnummer", value: "Lindenweg 3" }] },
    });
    const t = await prisma.appointment.create({
      data: { customerId: c.id, leadId: lead.id, mode: "video", startsAt: new Date(Date.now() + 2 * DAY), status: "booked", manageToken: `tok_${uid()}_yyyyyyyy` },
    });
    expect(await worumOffen("", t.id)).toBe(false);
    const st = await seitenStand("", t.id);
    expect(st?.fragen.length).toBeGreaterThan(0);
    await seitenGezeigt("", t.id, st!.offenHaupt);
    await seitenGezeigt("", t.id, st!.offenHaupt);

    let stand = st!;
    for (let i = 0; i < 20 && stand.fragen.length; i++) {
      const f = stand.fragen[0];
      const e = f.optionen.length ? (f.mehrfach ? { optionen: [f.optionen[0].id] } : { option: f.optionen[0].id }) : { text: /geb/i.test(f.frage) ? "15.03.1988" : /postleitzahl/i.test(f.frage) ? "20095" : "70" };
      const r = await seitenAntwort("", t.id, f.id, e);
      if (r && !r.ok) {
        const r2 = await seitenAntwort("", t.id, f.id, { ...e, zweiter: true });
        expect(r2?.ok).toBe(true);
      }
      stand = (await seitenStand("", t.id)) ?? { ...stand, fragen: [] };
    }
    expect(stand.fragen).toEqual([]);
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id }, select: { needData: true, vorbereitungsAngaben: true } });
    expect(Object.keys(l.needData as object).length).toBeGreaterThan(0);
    expect((l.vorbereitungsAngaben as { werte: object }).werte).toBeTruthy();
    const merker = await prisma.terminMerker.findMany({ where: { appointmentId: t.id }, select: { kind: true } });
    const kinds = merker.map((m) => m.kind);
    expect(kinds.filter((k) => k === "seite_fragen")).toHaveLength(1);
    expect(kinds).toEqual(expect.arrayContaining(["angabe_antwort", "seite_fragen_fertig", "vorbereitung_antwort"]));
    // kein Chat angelegt
    expect(await prisma.conversation.count({ where: { customerId: c.id } })).toBe(0);

    const wege = await loadVorabAuswertung(1);
    const seite = wege.find((w) => w.weg === "seite")!;
    expect(seite.buchungen).toBeGreaterThanOrEqual(1);
    expect(seite.vollstaendig).toBeGreaterThanOrEqual(1);
  });

  it("ohne Chat und ohne Lead: nichts (kein Ort zum Speichern)", async () => {
    const c = await agentur("du");
    const t = await prisma.appointment.create({ data: { customerId: c.id, mode: "video", startsAt: new Date(Date.now() + 2 * DAY), status: "booked" } });
    expect(await seitenStand("", t.id)).toBeNull();
    expect(await worumOffen("", t.id)).toBe(false);
  });
});

describe("Schritt „Police schicken“", () => {
  it("solange offen, bittet der Chat nicht parallel; „Später“ gibt ihn frei; einmal je Termin gemerkt", async () => {
    const c = await agentur("du");
    const { conv, t } = await allgemeineBuchung(c.id);
    expect(await seiteLaeuft(conv.id, t.id)).toBe(false);
    await schrittMerken(conv.id, t.id, "seite_police_gezeigt");
    await schrittMerken(conv.id, t.id, "seite_police_gezeigt");
    expect(await seiteLaeuft(conv.id, t.id)).toBe(true);
    expect(await schrittErledigt(conv.id, t.id, ["wa_police_klick", "seite_police_spaeter"])).toBe(false);
    await schrittMerken(conv.id, t.id, "seite_police_spaeter");
    expect(await seiteLaeuft(conv.id, t.id)).toBe(false);
    expect(await schrittErledigt(conv.id, t.id, ["wa_police_klick", "seite_police_spaeter"])).toBe(true);
    expect(await prisma.message.count({ where: { conversationId: conv.id, kind: "seite_police_gezeigt" } })).toBe(1);
  });
});
