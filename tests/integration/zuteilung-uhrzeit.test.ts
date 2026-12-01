import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { assignLead } from "@/lib/team";
import { cleanupCustomer, leadBereit, makeBuyer, makeCustomer, requireTestDb } from "./db";

// Zuteilung nach Uhrzeit (Ole, 01.12.2026, Kunde Lohmann): Mo–Fr 00:00–13:59 → Merle, 14:00–23:59 → Frank,
// Sa–So ganztags → Frank. Abwesend → reihum wie bisher; ohne Regel → reihum wie bisher.
describe("Team: Zuteilung nach Uhrzeit", () => {
  let customerId = "";
  let owner = "";
  let merle = "";
  let frank = "";
  let nicole = "";
  beforeAll(async () => {
    requireTestDb();
    const c = await makeCustomer();
    customerId = c.id;
    owner = (await makeBuyer(c.id, "owner")).id;
    const m = await makeBuyer(c.id, "advisor");
    const f = await makeBuyer(c.id, "advisor");
    const n = await makeBuyer(c.id, "advisor");
    for (const u of [m, f, n]) await leadBereit(u);
    merle = m.id;
    frank = f.id;
    nicole = n.id;
    await prisma.user.update({
      where: { id: merle },
      data: { displayName: "Merle Jessen" },
    });
  });
  afterAll(async () => {
    await prisma.leadHistory.deleteMany({ where: { customerId } });
    await prisma.lead.deleteMany({ where: { customerId } });
    await prisma.userAbsence.deleteMany({ where: { customerId } });
    await prisma.user.deleteMany({ where: { customerId } });
    await cleanupCustomer(customerId);
  });

  const lead = async (iso: string) =>
    (
      await prisma.lead.create({
        data: { customerId, name: "L", createdAt: new Date(iso) },
      })
    ).id;

  it("ohne Regel: reihum wie bisher", async () => {
    const got = new Set<string | null>();
    for (let i = 0; i < 4; i++) got.add(await assignLead(await lead("2026-12-01T08:00:00Z")));
    expect(got.size).toBe(4);
  });

  it("mit Regeln: 09:00 → Merle, 15:00 → Frank, Samstag und Sonntag → Frank", async () => {
    await prisma.leadZuteilungsRegel.createMany({
      data: [
        {
          customerId,
          userId: merle,
          vonMin: 0,
          bisMin: 839,
          wochentage: [1, 2, 3, 4, 5],
        },
        {
          customerId,
          userId: frank,
          vonMin: 840,
          bisMin: 1439,
          wochentage: [1, 2, 3, 4, 5],
        },
        {
          customerId,
          userId: frank,
          vonMin: 0,
          bisMin: 1439,
          wochentage: [0, 6],
        },
      ],
    });
    for (let i = 0; i < 3; i++) expect(await assignLead(await lead("2026-12-01T08:00:00Z"))).toBe(merle); // Di 09:00
    for (let i = 0; i < 3; i++) expect(await assignLead(await lead("2026-12-01T14:00:00Z"))).toBe(frank); // Di 15:00
    expect(await assignLead(await lead("2026-12-01T12:59:00Z"))).toBe(merle); // 13:59
    expect(await assignLead(await lead("2026-12-01T13:00:00Z"))).toBe(frank); // 14:00
    expect(await assignLead(await lead("2026-12-05T08:00:00Z"))).toBe(frank); // Sa 09:00
    expect(await assignLead(await lead("2026-12-06T10:00:00Z"))).toBe(frank); // So 11:00
    const id = await lead("2026-12-01T08:00:00Z");
    await assignLead(id);
    const h = await prisma.leadHistory.findFirst({ where: { leadId: id } });
    expect(h?.kind).toBe("zuteilung");
    expect(h?.text).toBe("Zugeteilt nach Uhrzeit an Merle Jessen");
  });

  it("Merle abwesend: Rückfall reihum, ohne Merle", async () => {
    const now = Date.now();
    await prisma.userAbsence.create({
      data: {
        userId: merle,
        customerId,
        kind: "urlaub",
        startsAt: new Date(now - 3600_000),
        endsAt: new Date(now + 3600_000),
      },
    });
    const got = new Set<string | null>();
    for (let i = 0; i < 6; i++) {
      const id = await lead("2026-12-01T08:00:00Z");
      got.add(await assignLead(id));
      expect(await prisma.leadHistory.count({ where: { leadId: id } })).toBe(0);
    }
    expect(got.has(merle)).toBe(false);
    expect([...got].sort()).toEqual([owner, frank, nicole].sort());
    await prisma.userAbsence.deleteMany({ where: { customerId } });
  });

  it("„bekommt Leads“ aus: Rückfall reihum", async () => {
    await prisma.user.update({
      where: { id: frank },
      data: { receivesLeads: false },
    });
    const who = await assignLead(await lead("2026-12-05T08:00:00Z"));
    expect(who).not.toBe(frank);
    expect(who).not.toBeNull();
    await prisma.user.update({
      where: { id: frank },
      data: { receivesLeads: true },
    });
  });

  it("bestehende Zuteilung bleibt", async () => {
    const id = await lead("2026-12-01T08:00:00Z");
    await prisma.lead.update({
      where: { id },
      data: { assignedUserId: nicole },
    });
    expect(await assignLead(id)).toBe(nicole);
  });
});
