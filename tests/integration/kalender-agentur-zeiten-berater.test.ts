import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Zeiten des Agentur-Kalenders als Beraterin pflegen (Ole, 30.11.2026, CL Capital Living): Läuft der Agentur-Kalender über
// ihr Konto und hat sie keinen eigenen, speichert sie Lead-Zeiten, Blockierungen und den Kalender-Link (ICS) am
// Agentur-Kalender (Schlüssel = customerId). Fremde Berater und die Vorschau nicht; der Inhaber wie bisher.
const st = vi.hoisted(() => ({ userId: "" as string | null, customerId: "", email: "", teamRole: "owner" as "owner" | "advisor", preview: false }));
vi.mock("@/lib/buyer-context", async () => (await import("./buyer-context-mock")).kontextMock(async () => ({ customerId: st.customerId, email: st.email, preview: st.preview, userId: st.userId, teamRole: st.teamRole })));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/push", () => ({ sendToAdmins: vi.fn(async () => {}) }));
vi.mock("@/lib/calendar/ics", async (orig) => ({ ...(await orig<typeof import("@/lib/calendar/ics")>()), fetchIcsBusy: vi.fn(async () => []) }));

import { prisma } from "@/lib/prisma";
import { addBlockAction, deleteBlockAction, removeIcsAction, saveIcsAction, saveLeadTimesAction } from "@/app/buyer/kalender/source-actions";
import { userCalendarKey } from "@/lib/calendar/tokens";
import { cleanupCustomer, makeBuyer, makeCustomer, requireTestDb } from "./db";

const zeiten = (tag: number, zeit: string) => {
  const fd = new FormData();
  fd.set(`day_${tag}`, "on");
  fd.set(`time_${zeit}`, "on");
  return fd;
};
const block = () => {
  const fd = new FormData();
  fd.set("date", "2031-03-04");
  fd.set("from", "09:00");
  fd.set("to", "12:00");
  return fd;
};
const ics = () => {
  const fd = new FormData();
  fd.set("icsUrl", "https://outlook.office365.com/owa/calendar/abc/calendar.ics");
  return fd;
};

describe("Agentur-Zeiten als Beraterin pflegen", () => {
  let customerId = "";
  const users: Record<"inhaber" | "lisa" | "max", { id: string; email: string }> = {} as never;
  const als = (wer: keyof typeof users, extra: Partial<typeof st> = {}) => {
    Object.assign(st, { userId: users[wer].id, email: users[wer].email, customerId, teamRole: wer === "inhaber" ? "owner" : "advisor", preview: false }, extra);
  };
  const leadZeiten = (key: string) => prisma.calendarLeadTimes.findUnique({ where: { calendarKey: key } });
  const icsGesetzt = async () => !!(await prisma.agentConfig.findUnique({ where: { customerId } }))?.availabilityIcsUrlEnc;

  beforeAll(async () => {
    requireTestDb();
    process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
    customerId = (await makeCustomer()).id;
    for (const [k, rolle] of [["inhaber", "owner"], ["lisa", "advisor"], ["max", "advisor"]] as const) {
      const u = await makeBuyer(customerId, rolle);
      users[k] = { id: u.id, email: u.email };
    }
  });
  beforeEach(async () => {
    // Getrennt für Lisa (Outlook vom Firmen-Admin gesperrt)
    await prisma.calendarConnection.upsert({
      where: { customerId },
      create: { customerId, provider: "google", status: "pending", connectedByUserId: users.lisa.id, bookingSlug: `slug-${customerId}` },
      update: { provider: "google", status: "pending", connectedByUserId: users.lisa.id },
    });
    await prisma.calendarLeadTimes.deleteMany({ where: { customerId } });
    await prisma.calendarBlock.deleteMany({ where: { customerId } });
    await prisma.agentConfig.deleteMany({ where: { customerId } });
    await prisma.advisorCalendar.deleteMany({ where: { customerId } });
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { customerId } });
    await prisma.calendarLeadTimes.deleteMany({ where: { customerId } });
    await prisma.calendarBlock.deleteMany({ where: { customerId } });
    await cleanupCustomer(customerId);
  });

  it("berechtigte Beraterin speichert Lead-Zeiten und Blockierungen am Agentur-Kalender", async () => {
    als("lisa");
    expect(await saveLeadTimesAction({}, zeiten(2, "10:00"))).toMatchObject({ ok: true });
    expect(await leadZeiten(customerId)).toMatchObject({ weekdays: [2], times: ["10:00"] });
    expect(await leadZeiten(userCalendarKey(users.lisa.id))).toBeNull();

    expect(await addBlockAction({}, block())).toMatchObject({ ok: true });
    const b = await prisma.calendarBlock.findFirstOrThrow({ where: { customerId } });
    expect(b.calendarKey).toBe(customerId);
    const fd = new FormData();
    fd.set("id", b.id);
    await deleteBlockAction(fd);
    expect(await prisma.calendarBlock.count({ where: { customerId } })).toBe(0);
  });

  it("berechtigte Beraterin trägt den Kalender-Link ein und entfernt ihn, auch nachdem er zum App-Kalender wurde", async () => {
    als("lisa");
    expect(await saveIcsAction({}, ics())).toMatchObject({ ok: true });
    expect(await icsGesetzt()).toBe(true);
    // Ohne Google/Outlook wird der Agentur-Kalender zum App-Kalender; Lisa bleibt berechtigt
    expect(await prisma.calendarConnection.findUniqueOrThrow({ where: { customerId } })).toMatchObject({ provider: "app", status: "connected", connectedByUserId: users.lisa.id });
    expect(await saveLeadTimesAction({}, zeiten(3, "14:00"))).toMatchObject({ ok: true });
    expect(await leadZeiten(customerId)).toMatchObject({ weekdays: [3] });
    await removeIcsAction();
    expect(await icsGesetzt()).toBe(false);
  });

  it("mit eigenem verbundenem Kalender bleibt es beim eigenen; Kalender-Link nur für den Inhaber", async () => {
    await prisma.advisorCalendar.create({ data: { userId: users.lisa.id, customerId, provider: "google", status: "connected", accessTokenEnc: "x" } });
    als("lisa");
    expect(await saveLeadTimesAction({}, zeiten(4, "11:00"))).toMatchObject({ ok: true });
    expect(await leadZeiten(userCalendarKey(users.lisa.id))).toMatchObject({ weekdays: [4] });
    expect(await leadZeiten(customerId)).toBeNull();
    expect(await saveIcsAction({}, ics())).toMatchObject({ error: "Nur der Inhaber kann das ändern." });
  });

  it("Berater ohne Recht: eigener Schlüssel, kein Kalender-Link, fremde Blöcke nicht löschbar", async () => {
    await prisma.calendarBlock.create({ data: { customerId, calendarKey: customerId, startsAt: new Date("2031-03-04T08:00:00Z"), endsAt: new Date("2031-03-04T11:00:00Z") } });
    als("max");
    expect(await saveLeadTimesAction({}, zeiten(1, "09:00"))).toMatchObject({ ok: true });
    expect(await leadZeiten(customerId)).toBeNull();
    expect(await leadZeiten(userCalendarKey(users.max.id))).toMatchObject({ weekdays: [1] });
    expect(await saveIcsAction({}, ics())).toMatchObject({ error: "Nur der Inhaber kann das ändern." });
    const b = await prisma.calendarBlock.findFirstOrThrow({ where: { customerId } });
    const fd = new FormData();
    fd.set("id", b.id);
    await deleteBlockAction(fd);
    expect(await prisma.calendarBlock.count({ where: { customerId } })).toBe(1);
    await prisma.agentConfig.create({ data: { customerId, availabilityIcsUrlEnc: "enc" } });
    await removeIcsAction();
    expect(await icsGesetzt()).toBe(true);
  });

  it("Inhaber unverändert: Agentur-Kalender", async () => {
    als("inhaber");
    expect(await saveLeadTimesAction({}, zeiten(5, "15:00"))).toMatchObject({ ok: true });
    expect(await leadZeiten(customerId)).toMatchObject({ weekdays: [5] });
    expect(await saveIcsAction({}, ics())).toMatchObject({ ok: true });
    expect(await icsGesetzt()).toBe(true);
  });

  it("Vorschau speichert nichts", async () => {
    als("lisa", { preview: true });
    expect(await saveLeadTimesAction({}, zeiten(2, "10:00"))).toMatchObject({ error: "In der Vorschau nicht möglich." });
    expect(await saveIcsAction({}, ics())).toMatchObject({ error: "In der Vorschau nicht möglich." });
    expect(await addBlockAction({}, block())).toMatchObject({ error: "In der Vorschau nicht möglich." });
    expect(await leadZeiten(customerId)).toBeNull();
    expect(await icsGesetzt()).toBe(false);
  });
});
