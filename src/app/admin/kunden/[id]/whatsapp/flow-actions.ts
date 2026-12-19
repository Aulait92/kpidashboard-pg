"use server";

// Admin: Weg zum WhatsApp-Verbinden (Einladung von 360dialog oder Meta-Fenster bei uns), je Kunde und als Standard.
// Wirkt nur, wenn die Meta-Umgebungsvariablen gesetzt sind (lib/whatsapp/meta-signup.ts metaSignupConfig).

import { revalidatePath } from "next/cache";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { parseFlow } from "@/lib/whatsapp/meta-signup-shared";

async function admin() {
  const s = await getCurrentSession();
  return s && s.role === "ADMIN" ? s : null;
}

/** Je Kunde: „einladung“, „meta_fenster“ oder leer (= Standard). */
export async function setKundeFlowAction(fd: FormData): Promise<void> {
  const s = await admin();
  if (!s) return;
  const customerId = String(fd.get("customerId") ?? "");
  const flow = parseFlow(String(fd.get("flow") ?? ""));
  if (!customerId) return;
  await prisma.customer.update({ where: { id: customerId }, data: { waConnectFlow: flow } });
  await audit("whatsapp.connect_flow", { entity: "Customer", entityId: customerId, customerId, details: { flow: flow ?? "standard" }, actor: { id: s.userId, email: s.email, role: "ADMIN" } });
  revalidatePath(`/admin/neu/kunden/${customerId}/whatsapp`);
  revalidatePath("/buyer/einrichtung");
}

/** Standard für alle Kunden ohne eigene Einstellung. */
export async function setStandardFlowAction(fd: FormData): Promise<void> {
  const s = await admin();
  if (!s) return;
  const flow = parseFlow(String(fd.get("flow") ?? "")) ?? "einladung";
  await prisma.setupSettings.upsert({ where: { id: "default" }, create: { id: "default", waConnectFlow: flow }, update: { waConnectFlow: flow } });
  await audit("whatsapp.connect_flow", { entity: "SetupSettings", entityId: "default", details: { flow, standard: true }, actor: { id: s.userId, email: s.email, role: "ADMIN" } });
  revalidatePath("/admin/neu/einstellungen/whatsapp");
  revalidatePath("/buyer/einrichtung");
}
