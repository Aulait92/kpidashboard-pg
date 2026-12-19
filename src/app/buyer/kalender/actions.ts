"use server";

import { revalidatePath } from "next/cache";
import { einstellungenKontext } from "@/lib/buyer-context";
import { prisma } from "@/lib/prisma";

// Terminart: früher Schalter „Nur Videotermine“ hier, seit 18.11.2026 Einstellungen → Assistent → Termine
// (lib/termin-formate.ts).

/** Persönlichen Kalender (Berater bzw. alter Inhaber-Eintrag) trennen. Termine gehen dann in den Kalender des Inhabers. */
export async function disconnectOwnCalendarAction(): Promise<void> {
  const ctx = await einstellungenKontext();
  if (!ctx || ctx.preview || !ctx.userId) return;
  await prisma.advisorCalendar.deleteMany({ where: { userId: ctx.userId } });
  revalidatePath("/buyer/kalender");
  revalidatePath("/buyer/team");
}

/** Kurzname der Buchungsseite ändern (Ole, 17.11.2026). Nur Inhaber; der alte Link leitet weiter. */
export async function setBookingSlugAction(eingabe: string): Promise<{ ok: boolean; slug?: string; url?: string; error?: string }> {
  const ctx = await einstellungenKontext();
  if (!ctx || ctx.preview) return { ok: false, error: "In der Vorschau nicht möglich." };
  if (ctx.teamRole !== "owner") return { ok: false, error: "Nur der Inhaber kann den Link ändern." };
  const { setzeBuchungsSlug } = await import("@/lib/calendar/buchungslink");
  const r = await setzeBuchungsSlug(ctx.customerId, eingabe);
  if (!r.ok) return { ok: false, error: r.error };
  const { audit } = await import("@/lib/audit");
  await audit("kunde.buchungslink_geaendert", { entity: "Customer", entityId: ctx.customerId, customerId: ctx.customerId, details: { slug: r.slug } });
  const { bookingPageUrl } = await import("@/lib/public-url");
  revalidatePath("/buyer/kalender");
  return { ok: true, slug: r.slug, url: bookingPageUrl(r.slug) ?? `/book/${r.slug}` };
}

/**
 * Anrufnummer für Telefontermine speichern (Ole, 19.12.2026): steht in Bestätigung, Vortag und kurz vorher („Herr Schmidt
 * ruft Sie von … an“). Je Login; leer = der Satz entfällt.
 */
export async function saveAnrufnummerAction(formData: FormData): Promise<void> {
  const ctx = await einstellungenKontext();
  if (!ctx || ctx.preview || !ctx.userId) return;
  const roh = String(formData.get("anrufnummer") ?? "").trim().slice(0, 40);
  const { anrufnummerNorm } = await import("@/lib/termin-strecke-texte");
  const n = roh ? anrufnummerNorm(roh) : null;
  if (roh && !n) return;
  await prisma.user.update({ where: { id: ctx.userId }, data: { anrufnummer: n?.anzeige ?? null } });
  revalidatePath("/buyer/kalender");
}
