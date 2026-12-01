"use server";

import { revalidatePath } from "next/cache";
import { getCurrentSession } from "@/lib/auth";
import { audit } from "@/lib/audit";
import {
  addBlock,
  changeAllianz,
  connectAllianz,
  deleteBlock,
  disconnectAllianz,
  saveIcsLink,
  updateLeadTimes,
  type SourceResult,
} from "@/lib/calendar/sources";

// Kundenakte → Verfügbarkeit: Admin stellt Allianz-Online-Kalender, Lead-Zeiten
// und Blockierungen des Agentur-Kalenders ein (customerId kommt aus dem Formular).

async function adminCustomer(fd: FormData): Promise<string | null> {
  const session = await getCurrentSession();
  if (!session || session.role !== "ADMIN") return null;
  return String(fd.get("customerId") ?? "") || null;
}

const done = (customerId: string) => {
  revalidatePath(`/admin/neu/kunden/${customerId}/whatsapp`);
  revalidatePath("/admin/neu", "layout"); // neuer Admin (Kundenakte)
};

export async function adminConnectAllianzAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const customerId = await adminCustomer(fd);
  if (!customerId) return { error: "Nicht erlaubt." };
  const res = await connectAllianz(customerId, String(fd.get("vertretung") ?? ""), fd.get("consent") === "on");
  if (res.ok) {
    await audit("calendar.allianz_connect", { customerId, entity: "AgentConfig", details: { by: "admin" } });
    done(customerId);
  }
  return res;
}

/** Kalender-Link (ICS) für den Agentur-Kalender eintragen (Ole, 30.11.2026: Outlook vom Firmen-Admin gesperrt). */
export async function adminSaveIcsAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const customerId = await adminCustomer(fd);
  if (!customerId) return { error: "Nicht erlaubt." };
  const res = await saveIcsLink(customerId, String(fd.get("icsUrl") ?? ""));
  if (res.ok) {
    await audit("calendar.ics_save", { customerId, entity: "AgentConfig", details: { by: "admin" } });
    done(customerId);
  }
  return res;
}

export async function adminChangeAllianzAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const customerId = await adminCustomer(fd);
  if (!customerId) return { error: "Nicht erlaubt." };
  const res = await changeAllianz(customerId, String(fd.get("templateId") ?? ""), String(fd.get("resourceId") ?? "") || null);
  if (res.ok) {
    await audit("calendar.allianz_template", { customerId, entity: "AgentConfig" });
    done(customerId);
  }
  return res;
}

export async function adminDisconnectAllianzAction(fd: FormData): Promise<void> {
  const customerId = await adminCustomer(fd);
  if (!customerId) return;
  await disconnectAllianz(customerId);
  await audit("calendar.allianz_disconnect", { customerId, entity: "AgentConfig", details: { by: "admin" } });
  done(customerId);
}

export async function adminSaveLeadTimesAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const customerId = await adminCustomer(fd);
  if (!customerId) return { error: "Nicht erlaubt." };
  const res = await updateLeadTimes(customerId, customerId, fd);
  if (res.ok) done(customerId);
  return res;
}

export async function adminAddBlockAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const customerId = await adminCustomer(fd);
  if (!customerId) return { error: "Nicht erlaubt." };
  const res = await addBlock(customerId, customerId, fd);
  if (res.ok) done(customerId);
  return res;
}

export async function adminDeleteBlockAction(fd: FormData): Promise<void> {
  const customerId = await adminCustomer(fd);
  if (!customerId) return;
  await deleteBlock(customerId, String(fd.get("id") ?? ""));
  done(customerId);
}

/** Kundenakte: Person im Allianz-Online-Kalender je Team-Mitglied (Termine per Einladung, lib/calendar/berater-allianz.ts). */
export async function adminSetBeraterAllianzAction(_prev: SourceResult, fd: FormData): Promise<SourceResult> {
  const customerId = await adminCustomer(fd);
  if (!customerId) return { error: "Nicht erlaubt." };
  const userId = String(fd.get("userId") ?? "");
  const { beraterAllianzSetzen } = await import("@/lib/calendar/berater-allianz");
  const res = await beraterAllianzSetzen({ customerId, userId, resourceId: String(fd.get("resourceId") ?? "") || null, email: String(fd.get("email") ?? "") });
  if (res.ok) {
    await audit("calendar.berater_allianz", { customerId, entity: "AdvisorCalendar", entityId: userId, details: { by: "admin" } });
    done(customerId);
    return { ok: true, info: res.info?.replace("Termine bekommen Sie als Einladung an", "Einladungen an") };
  }
  return res;
}
