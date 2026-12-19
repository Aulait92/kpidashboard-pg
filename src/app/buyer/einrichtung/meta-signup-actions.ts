"use server";

// WhatsApp verbinden über das Meta-Fenster (lib/whatsapp/meta-signup.ts): Messpunkte und Verarbeitung.
// Nur der Inhaber, nicht in der Vorschau, nur wenn für diesen Kunden der Meta-Weg gilt.

import { revalidatePath } from "next/cache";
import { einstellungenKontext } from "@/lib/buyer-context";
import { reportError } from "@/lib/monitoring";
import { parseConnectPath } from "@/lib/whatsapp/connect-guide";
import { fehlerAusAbbruch, parseSessionInfo, type MetaSignupFehler } from "@/lib/whatsapp/meta-signup-shared";

export type MetaSignupAntwort = { status: "connected" | "pending"; phone?: string | null } | { status: "error"; fehler: MetaSignupFehler; meldung?: string | null };

async function inhaber() {
  const ctx = await einstellungenKontext();
  if (!ctx || ctx.preview || ctx.teamRole !== "owner") return null;
  const { flowFuerKunde } = await import("@/lib/whatsapp/meta-signup");
  if ((await flowFuerKunde(ctx.customerId)) !== "meta_fenster") return null;
  return ctx;
}

/** Messpunkt: Knopf „Mit Facebook verbinden“ gedrückt. */
export async function metaSignupStartAction(weg: string | null): Promise<void> {
  const ctx = await inhaber();
  if (!ctx) return;
  const { metaSignupStart } = await import("@/lib/whatsapp/meta-signup");
  await metaSignupStart(ctx.customerId, ctx.userId ?? null, parseConnectPath(weg)).catch(() => {});
}

/** Fenster ohne Ergebnis geschlossen, Meta meldet einen Fehler oder das SDK lädt nicht. */
export async function metaSignupAbbruchAction(input: { session?: unknown; blockiert?: boolean }): Promise<MetaSignupAntwort> {
  const session = parseSessionInfo(input.session ?? null);
  const fehler: MetaSignupFehler = input.blockiert ? "blockiert" : fehlerAusAbbruch(session);
  const ctx = await inhaber();
  if (ctx) {
    const { metaSignupAbbruch } = await import("@/lib/whatsapp/meta-signup");
    await metaSignupAbbruch(ctx.customerId, ctx.userId ?? null, { session, grund: fehler }).catch(() => {});
  }
  return { status: "error", fehler, meldung: fehler === "meta_abgelehnt" ? session?.errorMessage : null };
}

/** Ergebnis aus dem Fenster (Code und Sitzungsdaten) verarbeiten. */
export async function metaSignupFertigAction(input: { code?: unknown; session?: unknown; weg?: unknown }): Promise<MetaSignupAntwort> {
  const ctx = await inhaber();
  if (!ctx) return { status: "error", fehler: "nicht_verfuegbar" };
  const code = typeof input.code === "string" && input.code.length > 10 && input.code.length < 2000 ? input.code : null;
  const session = parseSessionInfo(input.session ?? null);
  // Ohne Code und ohne fertige Sitzung: das Fenster wurde abgebrochen
  if (!code && (!session || session.event === "CANCEL")) return metaSignupAbbruchAction({ session: input.session });
  try {
    const { processMetaSignup } = await import("@/lib/whatsapp/meta-signup");
    const r = await processMetaSignup({ customerId: ctx.customerId, userId: ctx.userId ?? null, path: parseConnectPath(typeof input.weg === "string" ? input.weg : null), code, session });
    revalidatePath("/buyer/einrichtung");
    return r.status === "error" ? { status: "error", fehler: r.fehler } : { status: r.status, phone: r.phone };
  } catch (err) {
    reportError(err, "meta-signup", { customer: ctx.customerId });
    return { status: "error", fehler: "fehler" };
  }
}
