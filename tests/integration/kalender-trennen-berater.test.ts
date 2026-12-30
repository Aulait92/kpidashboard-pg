import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Agentur-Kalender trennen und wechseln (Ole, 30.11.2026): Inhaber und der Berater, über dessen Konto er läuft;
// fremde Berater und die Admin-Vorschau nicht. Termine und Buchungslink bleiben.
const st = vi.hoisted(() => ({ userId: "" as string | null, customerId: "", email: "", teamRole: "owner" as "owner" | "advisor", preview: false }));
vi.mock("@/lib/auth", async (orig) => ({
  ...(await orig<typeof import("@/lib/auth")>()),
  getCurrentSession: async () => (st.userId ? { userId: st.userId, email: st.email, role: "BUYER", customerId: st.customerId } : null),
}));
vi.mock("@/lib/buyer-context", async () => (await import("./buyer-context-mock")).kontextMock(async () => ({ customerId: st.customerId, email: st.email, preview: st.preview, userId: st.userId, teamRole: st.teamRole })));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { prisma } from "@/lib/prisma";
import { disconnectNativeCalendarAction } from "@/app/buyer/kalender/source-actions";
import { disconnectOwnCalendarAction as disconnectOwn } from "@/app/buyer/kalender/actions";
import { callbackRoute, connectRoute } from "@/lib/calendar/oauth-routes";
import { cleanupCustomer, makeBuyer, makeCustomer, requireTestDb } from "./db";


describe("Agentur-Kalender trennen: wer darf?", () => {
  let customerId = "";
  const users: Record<"inhaber" | "lisa" | "max", { id: string; email: string }> = {} as never;
  const als = (wer: keyof typeof users, extra: Partial<typeof st> = {}) => {
    Object.assign(st, { userId: users[wer].id, email: users[wer].email, customerId, teamRole: wer === "inhaber" ? "owner" : "advisor", preview: false }, extra);
  };
  const verbinde = (data: Record<string, unknown>) =>
    prisma.calendarConnection.update({ where: { customerId }, data: { status: "connected", provider: "google", accessTokenEnc: "enc", refreshTokenEnc: "enc-r", connectedByUserId: null, ...data } });
  const conn = () => prisma.calendarConnection.findUniqueOrThrow({ where: { customerId } });

  beforeAll(async () => {
    requireTestDb();
    customerId = (await makeCustomer()).id;
    for (const [k, rolle] of [["inhaber", "owner"], ["lisa", "advisor"], ["max", "advisor"]] as const) {
      const u = await makeBuyer(customerId, rolle);
      users[k] = { id: u.id, email: u.email };
    }
    await prisma.calendarConnection.create({ data: { customerId, status: "connected", bookingSlug: `slug-${customerId}` } });
    await prisma.appointment.create({ data: { customerId, mode: "video", startsAt: new Date("2031-01-10T10:00:00Z") } });
  });
  beforeEach(() => verbinde({}));
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { customerId } });
    await prisma.appointment.deleteMany({ where: { customerId } });
    await cleanupCustomer(customerId);
  });

  it("Berater, über dessen Login-Adresse der Kalender läuft (Bestand), darf trennen; Termine und Link bleiben", async () => {
    await verbinde({ accountEmail: users.lisa.email.toUpperCase() });
    als("lisa");
    await disconnectNativeCalendarAction();
    const c = await conn();
    expect(c).toMatchObject({ status: "pending", accessTokenEnc: null, refreshTokenEnc: null, accountEmail: null, bookingSlug: `slug-${customerId}`, connectedByUserId: users.lisa.id });
    expect(await prisma.appointment.count({ where: { customerId } })).toBe(1);
  });

  it("nach dem Trennen darf genau diese Beraterin neu verbinden (Google oder Outlook), ein anderer Berater nicht", async () => {
    await prisma.calendarConnection.update({ where: { customerId }, data: { status: "pending", accountEmail: null, connectedByUserId: users.lisa.id } });
    als("lisa");
    const ok = await connectRoute(new Request("https://app.test/api/google/connect?zurueck=kalender"), (key) => `https://accounts.example/auth?state=${key}`);
    expect(ok.status).toBe(302);
    expect(ok.headers.get("Location")).toContain(`state=${customerId}`);
    als("max");
    const nein = await connectRoute(new Request("https://app.test/api/google/connect?zurueck=kalender"), (key) => `https://accounts.example/auth?state=${key}`);
    expect(nein.status).toBe(403);
    // Rückweg: Lisa verbindet Outlook, Merker bleibt bei ihr
    als("lisa");
    const exchange = vi.fn(async () => {
      await prisma.calendarConnection.update({ where: { customerId }, data: { status: "connected", provider: "microsoft", accountEmail: "lisa@outlook.test" } });
    });
    const cb = await callbackRoute(new Request(`https://app.test/api/microsoft/callback?code=abc&state=${customerId}`), exchange, "test");
    expect(cb.status).toBe(302);
    expect(exchange).toHaveBeenCalled();
    expect(await conn()).toMatchObject({ provider: "microsoft", status: "connected", connectedByUserId: users.lisa.id });
    als("max");
    const cbFremd = await callbackRoute(new Request(`https://app.test/api/microsoft/callback?code=abc&state=${customerId}`), exchange, "test");
    expect(cbFremd.status).toBe(403);
  });

  it("Berater, der den Kalender verbunden hat (connectedByUserId), darf trennen, auch mit anderer Kalender-Adresse", async () => {
    await verbinde({ accountEmail: "privat@gmail.test", connectedByUserId: users.lisa.id });
    als("lisa");
    await disconnectNativeCalendarAction();
    expect((await conn()).status).toBe("pending");
  });

  it("fremder Berater darf den Agentur-Kalender nicht trennen", async () => {
    await verbinde({ accountEmail: users.lisa.email });
    als("max");
    await disconnectNativeCalendarAction();
    expect(await conn()).toMatchObject({ status: "connected", accessTokenEnc: "enc" });
  });

  it("Inhaber darf weiterhin, auch wenn der Kalender über eine Beraterin läuft", async () => {
    await verbinde({ accountEmail: users.lisa.email, connectedByUserId: users.lisa.id });
    als("inhaber");
    await disconnectNativeCalendarAction();
    expect(await conn()).toMatchObject({ status: "pending", connectedByUserId: users.inhaber.id, bookingSlug: `slug-${customerId}` });
  });

  it("Vorschau (Admin/Support, schreibgeschützt) trennt nichts", async () => {
    await verbinde({ accountEmail: users.lisa.email });
    als("inhaber", { preview: true, userId: null });
    await disconnectNativeCalendarAction();
    als("lisa", { preview: true });
    await disconnectNativeCalendarAction();
    expect((await conn()).status).toBe("connected");
  });

  it("Berater trennt seinen eigenen Kalender selbst", async () => {
    await prisma.advisorCalendar.create({ data: { userId: users.max.id, customerId, provider: "google", status: "connected", accessTokenEnc: "x" } });
    als("max");
    await disconnectOwn();
    expect(await prisma.advisorCalendar.findUnique({ where: { userId: users.max.id } })).toBeNull();
  });
});
