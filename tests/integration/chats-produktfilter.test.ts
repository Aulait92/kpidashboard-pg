// Produktfilter der Chats (Ole, 08.12.2026): gleicher Filter wie bei den Kontakten (?produkt=), nach dem Produkt des
// zugehörigen Leads. Chats ohne Lead nur ohne Filter sichtbar, kombinierbar mit „Wartet auf Sie“ und Suche,
// Mandantentrennung und Berater-Sicht bleiben.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { chatListeWhere } from "@/lib/chat-liste";
import { ladeProduktFilter } from "@/lib/produkt-filter-server";
import { leadScope, type TeamCtx } from "@/lib/team";
import { cleanupCustomer, makeBuyer, makeCustomer, requireTestDb } from "./db";

const ids: string[] = [];
beforeAll(() => requireTestDb());
afterEach(async () => {
  for (const id of ids.splice(0)) await cleanupCustomer(id);
});

let n = 0;
async function chat(
  customerId: string,
  name: string,
  source: string | null | undefined,
  extra: { needsAttention?: boolean; assignedUserId?: string } = {},
) {
  const phone = `4917${Date.now().toString().slice(-7)}${n++}`;
  const lead =
    source === undefined
      ? null
      : await prisma.lead.create({ data: { customerId, name, source, phone, status: "Neuer Lead", assignedUserId: extra.assignedUserId ?? null } });
  // Ohne Lead nur mit Assistent sichtbar (chatListeScope)
  await prisma.conversation.create({
    data: {
      customerId,
      leadId: lead?.id ?? null,
      contactName: name,
      contactPhone: phone,
      botActive: true,
      needsAttention: extra.needsAttention ?? false,
      lastMessageAt: new Date(),
    },
  });
}

async function namen(team: TeamCtx, opt: { produkt?: string; f?: string; q?: string } = {}) {
  const pf = await ladeProduktFilter(leadScope(team), opt.produkt);
  const rows = await prisma.conversation.findMany({
    where: chatListeWhere(team, { nurWartend: opt.f === "attention", q: opt.q, produkt: pf.aktiv }),
    select: { contactName: true },
  });
  return rows.map((r) => r.contactName).sort();
}

describe("Chats: Produktfilter", () => {
  it("filtert nach Produkt des Leads, Chats ohne Lead nur ohne Filter, kombinierbar mit Wartet und Suche", async () => {
    const c = await makeCustomer();
    const fremd = await makeCustomer();
    ids.push(c.id, fremd.id);
    await chat(c.id, "Kfz Anna", "Kfz-Versicherung", { needsAttention: true });
    await chat(c.id, "Kfz Bernd", "Kfz Wechsel");
    await chat(c.id, "Kfz Carl", "Kfz-Versicherung");
    await chat(c.id, "Privat Clara", "Privatschutz", { needsAttention: true });
    await chat(c.id, "Ohne Produkt", null);
    await chat(c.id, "Ohne Lead", undefined);
    await chat(fremd.id, "Fremd Kfz", "Kfz-Versicherung");
    const team: TeamCtx = { customerId: c.id, userId: null, teamRole: "owner" };

    const pf = await ladeProduktFilter(leadScope(team), undefined);
    expect(pf.optionen.map((o) => o.label)).toEqual(["Kfz-Versicherung", "Privatschutz"]);

    expect(await namen(team)).toEqual(["Kfz Anna", "Kfz Bernd", "Kfz Carl", "Ohne Lead", "Ohne Produkt", "Privat Clara"]);
    expect(await namen(team, { produkt: "Kfz-Versicherung" })).toEqual(["Kfz Anna", "Kfz Bernd", "Kfz Carl"]);
    expect(await namen(team, { produkt: "Privatschutz" })).toEqual(["Privat Clara"]);
    expect(await namen(team, { produkt: "Kfz-Versicherung", f: "attention" })).toEqual(["Kfz Anna"]);
    expect(await namen(team, { produkt: "Kfz-Versicherung", q: "bernd" })).toEqual(["Kfz Bernd"]);
    expect(await namen(team, { produkt: "Privatschutz", q: "bernd" })).toEqual([]);
    // Unbekannter Wert: kein Filter (wie bei den Kontakten)
    expect(await namen(team, { produkt: "Gibt es nicht" })).toHaveLength(6);
  });

  it("bei nur einem Produkt kein Filter, alle Chats bleiben", async () => {
    const c = await makeCustomer();
    ids.push(c.id);
    await chat(c.id, "A", "Kfz-Versicherung");
    await chat(c.id, "B", undefined);
    const team: TeamCtx = { customerId: c.id, userId: null, teamRole: "owner" };
    expect((await ladeProduktFilter(leadScope(team), "Kfz-Versicherung")).optionen).toEqual([]);
    expect(await namen(team, { produkt: "Kfz-Versicherung" })).toEqual(["A", "B"]);
  });

  it("Berater: nur eigene Chats, auch mit Produktfilter und Suche", async () => {
    const c = await makeCustomer();
    ids.push(c.id);
    const berater = await makeBuyer(c.id, "advisor");
    await chat(c.id, "Eigen Kfz", "Kfz-Versicherung", { assignedUserId: berater.id });
    await chat(c.id, "Eigen Privat", "Privatschutz", { assignedUserId: berater.id });
    await chat(c.id, "Fremd Kfz", "Kfz-Versicherung");
    const team: TeamCtx = { customerId: c.id, userId: berater.id, teamRole: "advisor" };
    expect(await namen(team, { produkt: "Kfz-Versicherung" })).toEqual(["Eigen Kfz"]);
    expect(await namen(team, { produkt: "Kfz-Versicherung", q: "kfz" })).toEqual(["Eigen Kfz"]);
  });
});
