// „Ohne Postfach“ in der Einrichtung (Ole, 19.12.2026): nur das eigene Postfach entfällt, Service-Mails und alles, was
// kein eigenes Postfach braucht, laufen weiter (anders als „E-Mail-Funktionen aus“, mailFeaturesOff). Technisch: der
// Schritt mailbox gilt als erledigt (stepSkips.mailbox, Grund „ohne_postfach“). Ohne verbundenes Postfach gehen Mails an
// Leads wie bisher über unsere Versanddomain bzw. per Kopieren und eigenem Mailprogramm (components/mail-wege.tsx).

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { mitOhnePostfach } from "@/lib/postfach-ablauf";

export async function ohnePostfachMerken(customerId: string): Promise<void> {
  const ob = await prisma.onboarding.findUnique({ where: { customerId }, select: { id: true, stepSkips: true } });
  if (!ob) return;
  await prisma.onboarding.update({ where: { id: ob.id }, data: { stepSkips: mitOhnePostfach(ob.stepSkips, new Date()) as Prisma.InputJsonValue } });
}
