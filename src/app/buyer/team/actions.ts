"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { getBuyerContext, einstellungenKontext } from "@/lib/buyer-context";
import { hashPassword, issuePasswordResetToken } from "@/lib/auth";
import { buildResetUrl, sendCustomerMail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { normalizeLoginEmail } from "@/lib/login-email";
import { reportError } from "@/lib/monitoring";
import { memberName } from "@/lib/team";
import { audit } from "@/lib/audit";
import { syncSeatBilling } from "@/lib/billing";
import { nachZuteilung } from "@/lib/lead-ziehen-server";
import { fremdModus } from "@/lib/lead-ziehen";

// Team-Verwaltung im Kundenbereich: nur der Inhaber (owner), nie in der
// Admin-Vorschau. Berater (advisor) sehen nur die ihnen zugeteilten Leads.

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type TeamFormState = { ok?: boolean; error?: string; message?: string };

async function requireOwner() {
  const ctx = await einstellungenKontext();
  if (!ctx || ctx.preview || !ctx.userId) throw new Error("In der Vorschau nicht möglich.");
  if (ctx.teamRole !== "owner") throw new Error("Nur der Inhaber kann das Team verwalten.");
  return { ...ctx, userId: ctx.userId };
}

async function memberOf(customerId: string, userId: string) {
  return prisma.user.findFirst({
    where: { id: userId, customerId, role: "BUYER" },
    select: { id: true, email: true, displayName: true, teamRole: true, receivesLeads: true },
  });
}

export async function inviteMemberAction(_prev: TeamFormState, fd: FormData): Promise<TeamFormState> {
  try {
    const ctx = await requireOwner();
    const name = String(fd.get("name") ?? "").trim().slice(0, 80);
    const email = normalizeLoginEmail(String(fd.get("email") ?? ""));
    // „bekommt Leads“ beim Einladen wählbar (Standard an); nur aktive Verkäufer kosten (lib/seats.ts)
    const receivesLeads = fd.get("receivesLeads") !== "off";
    if (!name) return { error: "Bitte einen Namen eingeben." };
    if (!EMAIL_RE.test(email)) return { error: "Bitte eine gültige E-Mail-Adresse eingeben." };
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) return { error: "Diese E-Mail-Adresse hat schon einen Zugang. Bitte eine andere verwenden." };
    const count = await prisma.user.count({ where: { customerId: ctx.customerId, role: "BUYER" } });
    if (count >= 10) return { error: "Ab 10 Zugängen gibt es ein individuelles Angebot. Bitte melden Sie sich bei uns." };

    const [customer, owner] = await Promise.all([
      prisma.customer.findUnique({ where: { id: ctx.customerId }, select: { name: true } }),
      prisma.user.findUnique({ where: { id: ctx.userId }, select: { email: true, displayName: true } }),
    ]);
    await prisma.user.create({
      data: {
        email,
        // Unbenutzbares Zufallspasswort, der Berater legt sein eigenes fest.
        passwordHash: await hashPassword(crypto.randomBytes(24).toString("base64url")),
        role: "BUYER",
        customerId: ctx.customerId,
        teamRole: "advisor",
        displayName: name,
        receivesLeads,
      },
    });
    await audit("team.invite", { entity: "User", customerId: ctx.customerId, details: { email, name, receivesLeads } });
    // Aktive Verkäufer über die inklusiven hinaus: Menge im Abo sofort anpassen (tagesgenau)
    await syncSeatBilling(ctx.customerId).catch((err) => reportError(err, "team-seats"));
    const token = await issuePasswordResetToken(email, INVITE_TTL_MS);
    const url = token ? buildResetUrl(token.rawToken) : null;
    const agency = (customer?.name ?? "Ihre Agentur").replace(/^Allianz\s+/i, "");
    const inviter = owner ? memberName(owner) : agency;
    const sent = url
      ? await sendCustomerMail({
          to: email,
          subject: `Ihr Zugang zum Kundenbereich von ${agency}`,
          greeting: `Hallo ${name},`,
          paragraphs: [
            `${inviter} hat Sie in das Team von ${agency} eingeladen. Im Kundenbereich sehen Sie die Leads, die Ihnen zugeteilt werden, die WhatsApp-Gespräche dazu und Ihre Termine.`,
            "Bitte legen Sie über den Button Ihr Passwort fest. Der Link ist 7 Tage gültig.",
            "Tipp: Installieren Sie die Seite danach als App auf Ihrem Handy und erlauben Sie Mitteilungen. Dann erfahren Sie sofort von jedem neuen Lead.",
          ],
          button: { label: "Passwort festlegen", url },
        })
      : { ok: false as const, error: "Kein Link erzeugt." };
    revalidatePath("/buyer/team");
    return sent.ok
      ? { ok: true, message: `Einladung an ${email} ist verschickt.` }
      : { ok: true, message: `Zugang für ${email} ist angelegt. Die E-Mail ging nicht raus, bitte später „Einladung erneut senden“ nutzen.` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Das hat nicht geklappt." };
  }
}

export async function resendInviteAction(fd: FormData): Promise<void> {
  const ctx = await requireOwner();
  const m = await memberOf(ctx.customerId, String(fd.get("userId") ?? ""));
  if (!m || m.teamRole !== "advisor") return;
  const token = await issuePasswordResetToken(m.email, INVITE_TTL_MS);
  if (!token) return;
  await sendCustomerMail({
    to: m.email,
    subject: "Ihr Zugang zum Kundenbereich",
    greeting: `Hallo ${memberName(m)},`,
    paragraphs: ["hier ist Ihr neuer Link, um Ihr Passwort festzulegen. Er ist 7 Tage gültig."],
    button: { label: "Passwort festlegen", url: buildResetUrl(token.rawToken) },
  }).catch((err) => reportError(err, "team-invite"));
  revalidatePath("/buyer/team");
}

export async function toggleReceivesLeadsAction(fd: FormData): Promise<void> {
  const ctx = await requireOwner();
  const m = await memberOf(ctx.customerId, String(fd.get("userId") ?? ""));
  if (!m) return;
  await prisma.user.update({
    where: { id: m.id },
    // Wer wieder einsteigt, reiht sich hinten ein (kein Nachholen verpasster Leads).
    data: { receivesLeads: !m.receivesLeads, ...(!m.receivesLeads ? { lastLeadAssignedAt: new Date() } : {}) },
  });
  await audit("team.receives_leads", { entity: "User", entityId: m.id, customerId: ctx.customerId, details: { receivesLeads: !m.receivesLeads } });
  // Aktive Verkäufer ändern sich: Platz-Menge im Abo tagesgenau anpassen. Wer heute schon Leads
  // bekommen hat, zählt beim Ausschalten bis zum täglichen Abgleich weiter (lib/seats.ts).
  await syncSeatBilling(ctx.customerId).catch((err) => reportError(err, "team-seats"));
  revalidatePath("/buyer/team");
}

export async function renameMemberAction(fd: FormData): Promise<void> {
  const ctx = await requireOwner();
  const m = await memberOf(ctx.customerId, String(fd.get("userId") ?? ""));
  const name = String(fd.get("name") ?? "").trim().slice(0, 80);
  if (!m || !name) return;
  await prisma.user.update({ where: { id: m.id }, data: { displayName: name } });
  revalidatePath("/buyer/team");
}

/** Berater entfernen. Seine offenen Leads gehen zurück an den Inhaber. */
export async function removeMemberAction(fd: FormData): Promise<void> {
  const ctx = await requireOwner();
  const m = await memberOf(ctx.customerId, String(fd.get("userId") ?? ""));
  if (!m || m.teamRole !== "advisor" || m.id === ctx.userId) return;
  await prisma.$transaction([
    prisma.lead.updateMany({ where: { customerId: ctx.customerId, assignedUserId: m.id }, data: { assignedUserId: null } }),
    prisma.user.delete({ where: { id: m.id } }),
  ]);
  await audit("team.remove", { entity: "User", entityId: m.id, customerId: ctx.customerId, details: { email: m.email } });
  await syncSeatBilling(ctx.customerId).catch((err) => reportError(err, "team-seats"));
  revalidatePath("/buyer/team");
}

/** Lead einem anderen Team-Mitglied zuteilen (nur Inhaber). */
/**
 * Zuständigkeit ändern: Inhaber, und Admins auch in der Vorschau (Ole, 27.11.2026: Leads für Kunden umverteilen;
 * sonst bleibt die Vorschau nur lesend). Das Protokoll vermerkt den Admin als Handelnden.
 */
async function requireOwnerOderAdminVorschau() {
  const ctx = await getBuyerContext();
  if (ctx?.preview && !ctx.demo) return { ...ctx, userId: null as string | null, vonAdmin: true };
  return { ...(await requireOwner()), vonAdmin: false };
}

export async function reassignLeadAction(leadId: string, userId: string | null): Promise<{ ok: boolean; error?: string }> {
  try {
    const ctx = await requireOwnerOderAdminVorschau();
    const lead = await prisma.lead.findFirst({ where: { id: leadId, customerId: ctx.customerId }, select: { id: true, name: true } });
    if (!lead) return { ok: false, error: "Lead nicht gefunden." };
    const target = userId ? await memberOf(ctx.customerId, userId) : null;
    if (userId && !target) return { ok: false, error: "Team-Mitglied nicht gefunden." };
    await prisma.lead.update({ where: { id: lead.id }, data: { assignedUserId: target?.id ?? null } });
    await audit("lead.reassign", { entity: "Lead", entityId: lead.id, customerId: ctx.customerId, details: { to: target?.email ?? null, ...(ctx.vonAdmin ? { vonAdmin: true } : {}) } });
    // Gemeinsame Folgen wie beim Selbst-Zuteilen (lib/lead-ziehen-server.ts): aktiver Verkäufer heute, Platz-Abrechnung, Push
    if (target) {
      await nachZuteilung({
        customerId: ctx.customerId,
        lead,
        ziel: target,
        handelnderId: ctx.userId,
        push: {
          title: `Lead an Sie übergeben: ${lead.name ?? "ohne Name"}`,
          body: ctx.vonAdmin ? "Dieser Lead wurde Ihnen zugeteilt." : "Ihr Inhaber hat Ihnen diesen Lead zugeteilt.",
        },
      });
    }
    revalidatePath(`/buyer/leads/${lead.id}`);
    revalidatePath("/buyer/leads");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Das hat nicht geklappt." };
  }
}

/** Inhaber: „Leads selbst übernehmen“ an/aus und Umgang mit Leads anderer Berater (lib/lead-ziehen.ts). */
export async function leadsZiehenEinstellungAction(o: { an?: boolean; fremd?: string }): Promise<{ ok: boolean; error?: string }> {
  try {
    const ctx = await requireOwner();
    const data = {
      ...(typeof o.an === "boolean" ? { leadsSelbstZiehen: o.an } : {}),
      ...(o.fremd !== undefined ? { leadsFremdUebernahme: fremdModus(o.fremd) } : {}),
    };
    if (!Object.keys(data).length) return { ok: true };
    await prisma.customer.update({ where: { id: ctx.customerId }, data });
    await audit("team.leads_ziehen", { entity: "Customer", entityId: ctx.customerId, customerId: ctx.customerId, details: data });
    revalidatePath("/buyer/team");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Das hat nicht geklappt." };
  }
}

/** Inhaber: Person im Allianz-Online-Kalender für ein Mitglied setzen (Termine per Einladung, lib/calendar/berater-allianz.ts). */
export async function setMemberAllianzAction(_prev: { ok?: boolean; error?: string; info?: string }, fd: FormData): Promise<{ ok?: boolean; error?: string; info?: string }> {
  try {
    const ctx = await requireOwner();
    const userId = String(fd.get("userId") ?? "");
    const { beraterAllianzSetzen } = await import("@/lib/calendar/berater-allianz");
    const res = await beraterAllianzSetzen({ customerId: ctx.customerId, userId, resourceId: String(fd.get("resourceId") ?? "") || null, email: String(fd.get("email") ?? "") });
    if (res.ok) {
      await audit("calendar.berater_allianz", { customerId: ctx.customerId, entity: "AdvisorCalendar", entityId: userId, details: { by: "owner" } });
      revalidatePath("/buyer/team");
      revalidatePath("/buyer/kalender");
      // Rückmeldung für den Inhaber, nicht „Sie bekommen …“
      if (res.info?.startsWith("Termine bekommen Sie")) return { ok: true, info: res.info.replace("Termine bekommen Sie als Einladung an", "Termine gehen als Einladung an") };
    }
    return res;
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Das hat nicht geklappt." };
  }
}
