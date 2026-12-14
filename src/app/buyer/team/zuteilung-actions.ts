"use server";

import { revalidatePath } from "next/cache";
import { einstellungenKontext } from "@/lib/buyer-context";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { TAGE_AUSWAHL, istTageAuswahl, uhrzeitZuMin } from "@/lib/zuteilung-uhrzeit";

// Zuteilung nach Uhrzeit (Ole, 01.12.2026, lib/zuteilung-uhrzeit.ts): Regeln anlegen und entfernen, nur der Inhaber.
// Eigene Datei neben actions.ts, damit die Team-Verwaltung unberührt bleibt.

export type ZuteilungState = { ok?: boolean; error?: string };

async function requireOwner() {
  const ctx = await einstellungenKontext();
  if (!ctx || ctx.preview || !ctx.userId) throw new Error("In der Vorschau nicht möglich.");
  if (ctx.teamRole !== "owner") throw new Error("Nur der Inhaber kann das Team verwalten.");
  return ctx;
}

export async function addZuteilungsRegelAction(_prev: ZuteilungState, fd: FormData): Promise<ZuteilungState> {
  try {
    const ctx = await requireOwner();
    const userId = String(fd.get("userId") ?? "");
    const von = uhrzeitZuMin(String(fd.get("von") ?? ""));
    const bis = uhrzeitZuMin(String(fd.get("bis") ?? ""));
    const tage = String(fd.get("tage") ?? "alle");
    if (von == null || bis == null) return { error: "Bitte Uhrzeiten wie 08:00 eingeben." };
    if (!istTageAuswahl(tage)) return { error: "Bitte die Tage wählen." };
    const member = await prisma.user.findFirst({
      where: { id: userId, customerId: ctx.customerId, role: "BUYER" },
      select: { id: true, email: true },
    });
    if (!member) return { error: "Bitte eine Person wählen." };
    const count = await prisma.leadZuteilungsRegel.count({
      where: { customerId: ctx.customerId },
    });
    if (count >= 20) return { error: "Höchstens 20 Regeln." };
    await prisma.leadZuteilungsRegel.create({
      data: {
        customerId: ctx.customerId,
        userId: member.id,
        vonMin: von,
        bisMin: bis,
        wochentage: [...TAGE_AUSWAHL[tage]],
      },
    });
    await audit("team.zuteilung.add", {
      entity: "LeadZuteilungsRegel",
      customerId: ctx.customerId,
      details: { to: member.email, von, bis, tage },
    });
    revalidatePath("/buyer/team");
    return { ok: true };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Das hat nicht geklappt.",
    };
  }
}

export async function removeZuteilungsRegelAction(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const ctx = await requireOwner();
    const res = await prisma.leadZuteilungsRegel.deleteMany({
      where: { id, customerId: ctx.customerId },
    });
    if (res.count)
      await audit("team.zuteilung.remove", {
        entity: "LeadZuteilungsRegel",
        entityId: id,
        customerId: ctx.customerId,
      });
    revalidatePath("/buyer/team");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Das hat nicht geklappt.",
    };
  }
}
