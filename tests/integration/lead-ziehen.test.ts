// Leads selbst übernehmen (Ole, 01.12.2026, lib/lead-ziehen.ts): Berater ziehen freie Leads und Leads des Inhabers,
// fremde nur nach Bestätigung bzw. gar nicht; Einstellung aus → abgelehnt; Verlauf, Push, Sitz-Hinweis, Vorschau.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BuyerContext } from "@/lib/buyer-context";

const st = vi.hoisted(() => ({
  ctx: null as BuyerContext | null,
  push: [] as { userId: string; title: string; body: string }[],
  sync: [] as string[],
}));
vi.mock("@/lib/buyer-context", async () => (await import("./buyer-context-mock")).kontextMock(async () => st.ctx));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/push", () => ({
  sendToUser: async (userId: string, p: { title: string; body: string }) => {
    st.push.push({ userId, title: p.title, body: p.body });
    return { sent: 1 };
  },
  sendToAdmins: async () => ({}),
  sendToBuyersOfCustomer: async () => ({}),
}));
vi.mock("@/lib/billing", () => ({
  syncSeatBilling: async (customerId: string) => {
    st.sync.push(customerId);
    return { ok: true };
  },
}));

import { prisma } from "@/lib/prisma";
import { leadZiehenAction } from "@/app/buyer/lead-ziehen-actions";
import { leadsZiehenEinstellungAction, reassignLeadAction } from "@/app/buyer/team/actions";
import { ziehbareLeads, ziehbarerLead } from "@/lib/lead-ziehen-server";
import { loadLeadHistory } from "@/lib/lead-history";
import { cleanupCustomer, makeBuyer, makeCustomer, requireTestDb } from "./db";

describe("Leads selbst übernehmen", () => {
  let customerId = "";
  let otherCustomerId = "";
  let owner: { id: string; email: string };
  let anna: { id: string; email: string };
  let ben: { id: string; email: string };
  const ctxOf = (u: { id: string; email: string }, teamRole: "owner" | "advisor", extra: Partial<BuyerContext> = {}): BuyerContext => ({
    customerId,
    email: u.email,
    preview: false,
    userId: u.id,
    teamRole,
    ...extra,
  });
  const lead = (assignedUserId: string | null, cid = customerId) =>
    prisma.lead.create({ data: { customerId: cid, name: `Lead ${Math.random().toString(36).slice(2, 6)}`, source: "Kfz", assignedUserId } });

  beforeAll(async () => {
    requireTestDb();
    customerId = (await makeCustomer()).id;
    otherCustomerId = (await makeCustomer()).id;
    owner = await makeBuyer(customerId, "owner");
    anna = await makeBuyer(customerId, "advisor");
    ben = await makeBuyer(customerId, "advisor");
    await prisma.user.update({ where: { id: anna.id }, data: { displayName: "Anna Berger" } });
    await prisma.user.update({ where: { id: ben.id }, data: { displayName: "Ben Krause" } });
  });
  afterAll(async () => {
    await cleanupCustomer(customerId);
    await cleanupCustomer(otherCustomerId);
  });
  beforeEach(async () => {
    st.push = [];
    st.sync = [];
    await prisma.customer.update({ where: { id: customerId }, data: { leadsSelbstZiehen: true, leadsFremdUebernahme: "bestaetigen", seatsIncluded: null, seatMonthly: null } });
  });

  it("Standard für neue Teams: an, fremde nach Rückfrage", async () => {
    const c = await prisma.customer.findUniqueOrThrow({ where: { id: otherCustomerId } });
    expect(c.leadsSelbstZiehen).toBe(true);
    expect(c.leadsFremdUebernahme).toBe("bestaetigen");
  });

  it("Berater zieht einen freien Lead: zugeteilt, Verlauf, aktiver Verkäufer heute, kein Push an sich selbst", async () => {
    const l = await lead(null);
    st.ctx = ctxOf(anna, "advisor");
    expect(await leadZiehenAction(l.id)).toEqual({ ok: true });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).assignedUserId).toBe(anna.id);
    const h = await loadLeadHistory(l.id, owner.id);
    expect(h[0]).toMatchObject({ kind: "zuteilung", text: "Anna Berger hat den Lead übernommen.", author: "Anna" });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: anna.id } })).leadReceivedAt).not.toBeNull();
    expect(st.push).toEqual([]);
    expect(await prisma.auditLog.count({ where: { action: "lead.selbst_zugeteilt", entityId: l.id } })).toBe(1);
  });

  it("Lead beim Inhaber: sofort, ohne Rückfrage", async () => {
    const l = await lead(owner.id);
    st.ctx = ctxOf(anna, "advisor");
    expect(await leadZiehenAction(l.id)).toEqual({ ok: true });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).assignedUserId).toBe(anna.id);
  });

  it("Lead eines anderen Beraters: erst Rückfrage, nach Bestätigung übernommen, Push an den bisherigen Besitzer", async () => {
    const l = await lead(ben.id);
    st.ctx = ctxOf(anna, "advisor");
    expect(await leadZiehenAction(l.id)).toEqual({ ok: false, bestaetigen: "Gehört gerade Ben Krause" });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).assignedUserId).toBe(ben.id);
    expect(await leadZiehenAction(l.id, true)).toEqual({ ok: true });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).assignedUserId).toBe(anna.id);
    expect((await loadLeadHistory(l.id, null))[0].text).toBe("Anna Berger hat den Lead von Ben Krause übernommen.");
    expect(st.push).toEqual([{ userId: ben.id, title: `Lead übernommen: ${l.name}`, body: "Anna Berger hat diesen Lead übernommen." }]);
  });

  it("Übernahme fremder Leads nicht erlaubt: gesperrt, freie gehen weiter", async () => {
    await prisma.customer.update({ where: { id: customerId }, data: { leadsFremdUebernahme: "aus" } });
    const fremd = await lead(ben.id);
    const frei = await lead(null);
    st.ctx = ctxOf(anna, "advisor");
    const r = await leadZiehenAction(fremd.id, true);
    expect(r.ok).toBe(false);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: fremd.id } })).assignedUserId).toBe(ben.id);
    const liste = await ziehbareLeads(st.ctx);
    expect(liste?.leads.some((x) => x.id === fremd.id)).toBe(false);
    expect(liste?.leads.some((x) => x.id === frei.id)).toBe(true);
    expect(await ziehbarerLead(st.ctx, fremd.id)).toBeNull();
  });

  it("Einstellung aus: keine Liste, keine Karte, Aktion lehnt ab", async () => {
    await prisma.customer.update({ where: { id: customerId }, data: { leadsSelbstZiehen: false } });
    const l = await lead(null);
    st.ctx = ctxOf(anna, "advisor");
    expect(await ziehbareLeads(st.ctx)).toBeNull();
    expect(await ziehbarerLead(st.ctx, l.id)).toBeNull();
    expect(await leadZiehenAction(l.id)).toEqual({ ok: false, error: "Ihr Inhaber hat das Übernehmen von Leads ausgeschaltet." });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).assignedUserId).toBeNull();
  });

  it("Liste: freie zuerst, fremde mit Namen, eigene, abgeschlossene und Leads anderer Kunden nicht", async () => {
    const fremd = await lead(ben.id);
    const frei = await lead(null);
    const eigen = await lead(anna.id);
    const zu = await prisma.lead.create({ data: { customerId, name: "Zu", assignedUserId: null, closedAt: new Date() } });
    const anderer = await lead(null, otherCustomerId);
    st.ctx = ctxOf(anna, "advisor");
    const liste = (await ziehbareLeads(st.ctx))!.leads;
    const ids = liste.map((x) => x.id);
    expect(ids).toContain(frei.id);
    expect(ids).toContain(fremd.id);
    expect(ids).not.toContain(eigen.id);
    expect(ids).not.toContain(zu.id);
    expect(ids).not.toContain(anderer.id);
    expect(liste.findIndex((x) => x.lage === "fremd")).toBeGreaterThan(liste.findLastIndex((x) => x.lage === "frei"));
    expect(liste.find((x) => x.id === fremd.id)).toMatchObject({ lage: "fremd", gehoert: "Ben Krause" });
    // Lead eines anderen Kunden: auch nicht per Aktion
    expect(await leadZiehenAction(anderer.id)).toEqual({ ok: false, error: "Lead nicht gefunden." });
  });

  it("Sitz-Hinweis und Platz-Abgleich, wenn das Ziehen einen weiteren aktiven Verkäufer kostet", async () => {
    await prisma.customer.update({ where: { id: customerId }, data: { seatsIncluded: 0, seatMonthly: 49 } });
    await prisma.user.update({ where: { id: ben.id }, data: { receivesLeads: false, leadReceivedAt: null } });
    await lead(null);
    st.ctx = ctxOf(ben, "advisor");
    const liste = await ziehbareLeads(st.ctx);
    expect(liste?.kostenHinweis).toMatch(/^Sie bekommen sonst keine Leads\. Durch das Übernehmen zählen Sie heute als weiterer aktiver Verkäufer Ihrer Agentur \(49\s€ netto im Monat/);
    const l = await lead(null);
    expect(await leadZiehenAction(l.id)).toEqual({ ok: true });
    expect(st.sync).toEqual([customerId]);
    // Jetzt heute aktiv: kein Hinweis mehr
    expect((await ziehbareLeads(st.ctx))?.kostenHinweis).toBeNull();
    await prisma.user.update({ where: { id: ben.id }, data: { receivesLeads: true } });
  });

  it("Vorschau und Inhaber: kein Ziehen", async () => {
    const l = await lead(null);
    st.ctx = { ...ctxOf(anna, "advisor"), preview: true };
    expect(await leadZiehenAction(l.id)).toEqual({ ok: false, error: "In der Vorschau nicht möglich." });
    st.ctx = { customerId, email: "admin@x", preview: true, userId: null, teamRole: "owner" };
    expect((await leadZiehenAction(l.id)).ok).toBe(false);
    expect(await ziehbareLeads(st.ctx)).toBeNull();
    st.ctx = ctxOf(owner, "owner");
    expect((await leadZiehenAction(l.id)).ok).toBe(false);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: l.id } })).assignedUserId).toBeNull();
  });

  it("Einstellung ändert nur der Inhaber", async () => {
    st.ctx = ctxOf(anna, "advisor");
    expect((await leadsZiehenEinstellungAction({ an: false })).ok).toBe(false);
    st.ctx = ctxOf(owner, "owner");
    expect(await leadsZiehenEinstellungAction({ an: false, fremd: "aus" })).toEqual({ ok: true });
    const c = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
    expect([c.leadsSelbstZiehen, c.leadsFremdUebernahme]).toEqual([false, "aus"]);
  });

  it("Zuteilen durch den Inhaber nutzt dieselben Folgen (aktiver Verkäufer, Push an den Berater)", async () => {
    const l = await lead(null);
    await prisma.user.update({ where: { id: ben.id }, data: { leadReceivedAt: null } });
    st.ctx = ctxOf(owner, "owner");
    expect(await reassignLeadAction(l.id, ben.id)).toEqual({ ok: true });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ben.id } })).leadReceivedAt).not.toBeNull();
    expect(st.push).toEqual([{ userId: ben.id, title: `Lead an Sie übergeben: ${l.name}`, body: "Ihr Inhaber hat Ihnen diesen Lead zugeteilt." }]);
  });
});
