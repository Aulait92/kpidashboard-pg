"use server";

// Pipedrive verbinden (Pay-per-Lead, Ole 01.12.2026, lib/ppl/pipedrive.ts): nur der Inhaber, nicht in der Vorschau, nur
// mit einem Bezug „Lieferung in Pipedrive“. Der Token wird verschlüsselt gespeichert und nie wieder angezeigt.

import { revalidatePath } from "next/cache";
import { getBuyerContext } from "@/lib/buyer-context";
import { prisma } from "@/lib/prisma";

export type PipedriveState = { ok?: boolean; error?: string; message?: string };

async function inhaber() {
  const ctx = await getBuyerContext();
  if (!ctx || ctx.preview || !ctx.userId) return { error: "In der Vorschau nicht möglich." } as const;
  if (ctx.teamRole !== "owner") return { error: "Das kann nur der Inhaber des Kontos." } as const;
  const hatBezug = await prisma.leadSubscription.count({ where: { customerId: ctx.customerId, delivery: "pipedrive" } });
  if (!hatBezug) return { error: "Für Ihr Konto ist keine Lieferung in Pipedrive eingerichtet." } as const;
  return { ctx } as const;
}

export async function pipedriveVerbindenAction(_prev: PipedriveState, fd: FormData): Promise<PipedriveState> {
  const i = await inhaber();
  if ("error" in i) return { error: i.error };
  const { verbinden } = await import("@/lib/ppl/pipedrive");
  const r = await verbinden(i.ctx.customerId, String(fd.get("token") ?? ""), { id: i.ctx.userId, email: i.ctx.email, role: "buyer" });
  revalidatePath("/buyer/bestellen");
  return r.ok ? { ok: true, message: r.hinweis ?? "Verbunden. Neue Leads landen jetzt in Ihrem Pipedrive." } : { error: r.error };
}

export async function pipedriveTestenAction(): Promise<PipedriveState> {
  const i = await inhaber();
  if ("error" in i) return { error: i.error };
  const { testen } = await import("@/lib/ppl/pipedrive");
  const r = await testen(i.ctx.customerId);
  revalidatePath("/buyer/bestellen");
  return r.ok ? { ok: true, message: r.hinweis ?? "Verbindung funktioniert." } : { error: r.error };
}

export async function pipedriveTrennenAction(): Promise<PipedriveState> {
  const i = await inhaber();
  if ("error" in i) return { error: i.error };
  const { trennen } = await import("@/lib/ppl/pipedrive");
  await trennen(i.ctx.customerId, { id: i.ctx.userId, email: i.ctx.email, role: "buyer" });
  revalidatePath("/buyer/bestellen");
  return { ok: true, message: "Getrennt. Bis Sie neu verbinden, liefern wir keine Leads." };
}
