"use server";

// Antworten im geführten Kalender- und Postfach-Schritt (Ole, 19.12.2026): jede Antwort sofort gespeichert (additiv in
// Onboarding.questionnaire), danach direkt der nächste Bildschirm. Wiedereinstieg: lib/kalender-ablauf.ts bzw.
// lib/postfach-ablauf.ts.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { einstellungenKontext } from "@/lib/buyer-context";
import { prisma } from "@/lib/prisma";
import { schrittHref } from "@/lib/einrichtung-ablauf";
import { asKalenderTeil, asKalenderWeg } from "@/lib/kalender-ablauf";
import { asPostfachProgramm, programmVerbindbar } from "@/lib/postfach-ablauf";
import { googleMailFreigegeben, microsoftMailAvailable } from "@/lib/mail/postfach";
import { ohnePostfachMerken } from "@/lib/mail/ohne-postfach";

export type AblaufState = { error?: string };

async function onboardingFuerAntwort() {
  const ctx = await einstellungenKontext();
  if (!ctx || ctx.preview) throw new Error("In der Vorschau nicht möglich.");
  if (ctx.teamRole === "advisor") throw new Error("Nur der Inhaber kann das ändern.");
  const ob = await prisma.onboarding.findUnique({ where: { customerId: ctx.customerId }, select: { id: true, customerId: true, questionnaire: true } });
  if (!ob) throw new Error("Kein Onboarding gefunden.");
  return ob;
}

async function merke(ob: { id: string; questionnaire: unknown }, werte: Record<string, unknown>) {
  const prev = (ob.questionnaire && typeof ob.questionnaire === "object" ? ob.questionnaire : {}) as Record<string, unknown>;
  await prisma.onboarding.update({ where: { id: ob.id }, data: { questionnaire: { ...prev, ...werte } as object } });
}

const fehler = (e: unknown): AblaufState => ({ error: e instanceof Error ? e.message : "Nicht möglich." });

/** „Welchen Kalender nutzen Sie?“ beantworten, weiter zum Verbinden. */
export async function kalenderWegAction(_prev: AblaufState, fd: FormData): Promise<AblaufState> {
  const weg = asKalenderWeg(fd.get("weg"));
  if (!weg) return { error: "Bitte eine Antwort wählen." };
  try {
    await merke(await onboardingFuerAntwort(), { kalenderWeg: weg });
  } catch (e) {
    return fehler(e);
  }
  revalidatePath("/buyer/einrichtung");
  redirect(schrittHref("calendar", "verbinden"));
}

/** „Wann dürfen Leads buchen?“ mit „Stimmt so“ bestätigen, weiter zum nächsten Bildschirm (bzw. zur Übersicht). */
export async function kalenderZeitenOkAction(_prev: AblaufState, fd: FormData): Promise<AblaufState> {
  try {
    await merke(await onboardingFuerAntwort(), { kalenderZeitenOk: true });
  } catch (e) {
    return fehler(e);
  }
  revalidatePath("/buyer", "layout");
  const weiter = asKalenderTeil(fd.get("weiter"));
  redirect(weiter ? schrittHref("calendar", weiter) : schrittHref(null));
}

/** „Welches E-Mail-Programm nutzen Sie?“ beantworten: Google/Outlook zum Verbinden, sonst ohne Postfach. */
export async function postfachProgrammAction(_prev: AblaufState, fd: FormData): Promise<AblaufState> {
  const programm = asPostfachProgramm(fd.get("programm"));
  if (!programm) return { error: "Bitte eine Antwort wählen." };
  try {
    await merke(await onboardingFuerAntwort(), { postfachProgramm: programm });
  } catch (e) {
    return fehler(e);
  }
  revalidatePath("/buyer/einrichtung");
  const verbindbar = programmVerbindbar(programm, { googleMoeglich: googleMailFreigegeben(), microsoftMoeglich: microsoftMailAvailable() });
  redirect(schrittHref("mailbox", verbindbar ? "verbinden" : "ohne"));
}

/** Ohne Postfach weiterarbeiten: nur der Schritt gilt als erledigt, Service-Mails laufen weiter (lib/mail/ohne-postfach.ts). */
export async function ohnePostfachAction(): Promise<AblaufState> {
  try {
    const ob = await onboardingFuerAntwort();
    await ohnePostfachMerken(ob.customerId);
  } catch (e) {
    return fehler(e);
  }
  revalidatePath("/buyer", "layout");
  redirect(schrittHref(null));
}
