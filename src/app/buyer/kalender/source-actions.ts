"use server";

import { revalidatePath } from "next/cache";
import { getBuyerContext } from "@/lib/buyer-context";
import { userCalendarKey } from "@/lib/calendar/tokens";
import { prisma } from "@/lib/prisma";
import { sendToAdmins } from "@/lib/push";
import { audit } from "@/lib/audit";
import { adoptOwnCalendar, remindAdvisorCalendar } from "@/lib/calendar/team";
import { beraterAllianzSetzen } from "@/lib/calendar/berater-allianz";
import { beraterPflegtAgenturZeiten, darfAgenturKalenderWechselnFuer } from "@/lib/calendar/agentur-kalender-recht";
import {
  addBlock,
  connectAllianz,
  deleteBlock,
  disconnectAllianz,
  ohneOnlineKalenderEinschalten,
  removeIcsLink,
  saveIcsLink,
  updateLeadTimes,
  type SourceResult,
} from "@/lib/calendar/sources";

// Verfügbarkeit im Kundenbereich: Inhaber stellt den Agentur-Kalender ein,
// ein Berater seinen eigenen (Lead-Zeiten und „Zeit blockieren").
// Ausnahme (Ole, 30.11.2026): Berater ohne eigenen Kalender, über dessen Konto der Agentur-Kalender läuft,
// pflegt dessen Zeiten und Kalender-Link (lib/calendar/agentur-kalender-recht.ts beraterPflegtAgenturZeiten).

/** ownerOnly: nur Inhaber; agenturBerater: zusätzlich der Berater, der die Agentur-Zeiten pflegt. */
async function ctxOrError(ownerOnly: boolean, agenturBerater = false) {
  const ctx = await getBuyerContext();
  if (!ctx) return { error: "In der Vorschau nicht möglich." } as const;
  // Admin in der Vorschau: Kalender-Einrichtung wie der Inhaber (Ole, 14.12.2026, lib/buyer-write.ts)
  if (ctx.preview) {
    const { adminVorschauKalender } = await import("@/lib/buyer-write");
    if (!(await adminVorschauKalender())) return { error: "In der Vorschau nicht möglich." } as const;
    return { ctx: { ...ctx, teamRole: "owner" as const }, key: ctx.customerId } as const;
  }
  // Inhaber → Agentur-Kalender
  if (ctx.teamRole === "owner") return { ctx, key: ctx.customerId } as const;
  const fuerAgentur = !!ctx.userId && (await beraterPflegtAgenturZeiten(ctx.customerId, ctx.userId));
  if (ownerOnly && !(agenturBerater && fuerAgentur)) return { error: "Nur der Inhaber kann das ändern." } as const;
  // Berater → eigener Kalender, bzw. Agentur-Kalender, wenn er dessen Zeiten pflegt
  const key = !ctx.userId || fuerAgentur ? ctx.customerId : userCalendarKey(ctx.userId);
  return { ctx, key } as const;
}

function refresh() {
  revalidatePath("/buyer/kalender");
  revalidatePath("/buyer/einrichtung");
  revalidatePath("/buyer", "layout");
}

/** Ohne Buchungskalender kann noch nichts eingetragen werden → wir verbinden ihn. */
async function nudgeBookingCalendar(customerId: string, what: string) {
  const [conn, customer] = await Promise.all([
    prisma.calendarConnection.findUnique({ where: { customerId }, select: { status: true } }),
    prisma.customer.findUnique({ where: { id: customerId }, select: { name: true } }),
  ]);
  if (conn?.status === "connected") return;
  await sendToAdmins({ title: `📅 ${what}: ${customer?.name ?? "Kunde"}`, body: "Bitte Buchungskalender verbinden (Kundenakte → WhatsApp-Assistent).", url: `/admin/neu/kunden/${customerId}/whatsapp` }).catch(() => {});
}

export async function connectAllianzAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const c = await ctxOrError(true);
  if ("error" in c) return { error: c.error };
  const res = await connectAllianz(c.ctx.customerId, String(fd.get("vertretung") ?? ""), fd.get("consent") === "on");
  if (res.ok) {
    await audit("calendar.allianz_connect", { customerId: c.ctx.customerId, entity: "AgentConfig" });
    await nudgeBookingCalendar(c.ctx.customerId, "Allianz-Online-Kalender verbunden");
    refresh();
  }
  return res;
}

/**
 * Agentur-Kalender (Google/Outlook) trennen, z. B. um auf einen anderen Kalender
 * zu wechseln. Zugangsdaten werden gelöscht; der Buchungslink (Slug) und gebuchte
 * Termine bleiben, damit Links in Leadformularen gültig bleiben.
 * Darf der Inhaber und der Berater, über dessen Konto der Kalender läuft (Ole, 30.11.2026);
 * wer trennt, darf danach neu verbinden (connectedByUserId).
 */
export async function disconnectNativeCalendarAction(): Promise<void> {
  const c = await ctxOrError(false);
  if ("error" in c) return;
  const { ctx } = c;
  if (ctx.teamRole !== "owner" && !(ctx.userId && (await darfAgenturKalenderWechselnFuer(ctx.customerId, ctx.userId)))) return;
  await prisma.calendarConnection.updateMany({
    where: { customerId: ctx.customerId },
    data: { status: "pending", accessTokenEnc: null, refreshTokenEnc: null, tokenExpiresAt: null, accountEmail: null, calendarId: "primary", connectedByUserId: ctx.userId },
  });
  await audit("calendar.disconnect", { customerId: ctx.customerId, entity: "CalendarConnection", details: { by: ctx.teamRole } });
  refresh();
}

export async function disconnectAllianzAction(): Promise<void> {
  const c = await ctxOrError(true);
  if ("error" in c) return;
  await disconnectAllianz(c.ctx.customerId);
  await audit("calendar.allianz_disconnect", { customerId: c.ctx.customerId, entity: "AgentConfig" });
  refresh();
}

export async function saveIcsAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const c = await ctxOrError(true, true);
  if ("error" in c) return { error: c.error };
  const res = await saveIcsLink(c.ctx.customerId, String(fd.get("icsUrl") ?? ""));
  if (res.ok) {
    await audit("calendar.ics_save", { customerId: c.ctx.customerId, entity: "AgentConfig", details: { by: c.ctx.teamRole } });
    await nudgeBookingCalendar(c.ctx.customerId, "Kalender-Link hinterlegt");
    refresh();
  }
  return res;
}

/** „Ich habe keinen Online-Kalender“ (25.11.2026): App-Kalender mit festen Beratungszeiten, Einladung per Mail. */
export async function ohneOnlineKalenderAction(): Promise<SourceResult> {
  const c = await ctxOrError(true);
  if ("error" in c) return { error: c.error };
  const res = await ohneOnlineKalenderEinschalten(c.ctx.customerId);
  if (res.ok) {
    await audit("calendar.ohne_online_kalender", { customerId: c.ctx.customerId, entity: "CalendarConnection" });
    refresh();
  }
  return res;
}

/** Fester Video-Link (z. B. Webex-Raum) für Videotermine, Einrichtung „Kalender und freie Zeiten“ (Ole, 20.11.2026). */
export async function saveVideoRaumAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const c = await ctxOrError(true);
  if ("error" in c) return { error: c.error };
  const { pruefeVideoLink } = await import("@/lib/video-raum");
  const geprueft = pruefeVideoLink(String(fd.get("videoRoomUrl") ?? ""));
  if (!geprueft.ok) return { error: geprueft.error };
  const url = geprueft.url ?? "";
  await prisma.agentConfig.upsert({
    where: { customerId: c.ctx.customerId },
    create: { customerId: c.ctx.customerId, videoRoomUrl: url || null },
    update: { videoRoomUrl: url || null },
  });
  await audit("calendar.video_room", { customerId: c.ctx.customerId, entity: "AgentConfig" });
  const nach = await import("@/lib/video-raum-server").then((m) => m.videoRaumNachtragen(c.ctx.customerId, url || null)).catch(() => 0);
  refresh();
  return { ok: true, info: url ? `Gespeichert. Videotermine bekommen diesen Link${nach ? `, auch ${nach} schon gebuchte` : ""}.` : "Entfernt." };
}

export async function removeIcsAction(): Promise<void> {
  const c = await ctxOrError(true, true);
  if ("error" in c) return;
  await removeIcsLink(c.ctx.customerId);
  await audit("calendar.ics_remove", { customerId: c.ctx.customerId, entity: "AgentConfig", details: { by: c.ctx.teamRole } });
  refresh();
}

export async function saveLeadTimesAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const c = await ctxOrError(false);
  if ("error" in c) return { error: c.error };
  const res = await updateLeadTimes(c.ctx.customerId, c.key, fd);
  if (res.ok) refresh();
  return res;
}

export async function addBlockAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const c = await ctxOrError(false);
  if ("error" in c) return { error: c.error };
  const res = await addBlock(c.ctx.customerId, c.key, fd);
  if (res.ok) refresh();
  return res;
}

export async function deleteBlockAction(fd: FormData): Promise<void> {
  const c = await ctxOrError(false);
  if ("error" in c) return;
  // Nur eigene Blöcke (Berater) bzw. die des Agentur-Kalenders (Inhaber, Berater mit Agentur-Zeiten).
  const id = String(fd.get("id") ?? "");
  const row = await prisma.calendarBlock.findUnique({ where: { id }, select: { calendarKey: true } });
  if (row?.calendarKey !== c.key) return;
  await deleteBlock(c.ctx.customerId, id);
  refresh();
}

/** Inhaber: früher verbundenen „eigenen Kalender“ als seinen Kalender übernehmen. */
export async function adoptOwnCalendarAction(): Promise<void> {
  const c = await ctxOrError(true);
  if ("error" in c || !c.ctx.userId) return;
  const res = await adoptOwnCalendar(c.ctx.customerId, c.ctx.userId);
  if (res.ok) await audit("calendar.adopt_own", { customerId: c.ctx.customerId, entity: "CalendarConnection" });
  refresh();
}

/** Inhaber im Team: Berater per E-Mail ans Kalender-Verbinden erinnern (1× pro Tag). */
export async function remindAdvisorCalendarAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const c = await ctxOrError(true);
  if ("error" in c) return { error: c.error };
  const res = await remindAdvisorCalendar({
    customerId: c.ctx.customerId,
    targetUserId: String(fd.get("userId") ?? ""),
    actor: { id: c.ctx.userId, email: c.ctx.email ?? null },
  });
  if (!res.ok) return { error: res.error };
  refresh();
  return { ok: true, info: "Erinnerung gesendet." };
}

/** Berater: Termine per Einladung an die Allianz-Adresse, Person im Allianz-Online-Kalender der Agentur wählen (21.11.2026). */
export async function saveBeraterAllianzAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const c = await ctxOrError(false);
  if ("error" in c) return { error: c.error };
  if (!c.ctx.userId) return { error: "In der Vorschau nicht möglich." };
  const resourceId = String(fd.get("resourceId") ?? "");
  if (!resourceId) return { error: "Bitte wählen Sie sich in der Liste aus." };
  const res = await beraterAllianzSetzen({ customerId: c.ctx.customerId, userId: c.ctx.userId, resourceId, email: String(fd.get("email") ?? "") });
  if (res.ok) {
    await audit("calendar.berater_allianz", { customerId: c.ctx.customerId, entity: "AdvisorCalendar", entityId: c.ctx.userId });
    refresh();
    revalidatePath("/buyer/team");
  }
  return res;
}
