"use server";

// Antwortvorschlag in der Karte „Cold Mails“ (Ole, 24.11.2026): Vorschlag laden und „Senden und erledigen“
// (lib/vertrieb/antwortvorschlag-server.ts). Nur Admins (requireAuth in jeder Action).

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/vertrieb/auth";
import { kontaktPfad } from "@/components/admin-neu/vertrieb/listen";
import type { SendenErgebnis, VorschlagDaten } from "@/lib/vertrieb/antwortvorschlag-server";

export async function antwortVorschlagAction(emailId: string): Promise<VorschlagDaten> {
  const session = await requireAuth();
  if (typeof emailId !== "string" || !emailId) return { ok: false, fehler: "Antwort fehlt." };
  const { antwortVorschlagLaden } = await import("@/lib/vertrieb/antwortvorschlag-server");
  return antwortVorschlagLaden(emailId, session);
}

export async function antwortVorschlagSendenAction(input: { contactId: string; emailId: string; betreff: string; text: string }): Promise<SendenErgebnis> {
  const session = await requireAuth();
  if (!input || typeof input.emailId !== "string" || typeof input.text !== "string" || typeof input.betreff !== "string") return { ok: false, fehler: "Ungültige Eingabe." };
  const { antwortVorschlagSenden } = await import("@/lib/vertrieb/antwortvorschlag-server");
  const r = await antwortVorschlagSenden({ emailId: input.emailId, betreff: input.betreff, text: input.text }, session).catch((e) => {
    console.error(e);
    return { ok: false as const, fehler: "Senden hat nicht geklappt. Bitte noch einmal versuchen." };
  });
  if (typeof input.contactId === "string" && input.contactId) revalidatePath(kontaktPfad(input.contactId));
  revalidatePath("/admin/neu/vertrieb", "layout");
  return r;
}
