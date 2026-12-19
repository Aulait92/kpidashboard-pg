import { NextResponse } from "next/server";
import { appRedirect } from "@/lib/app-redirect";
import { getBuyerContext } from "@/lib/buyer-context";
import { getAppUrl } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { reportError } from "@/lib/monitoring";
import { createPartnerClient, onboardingLink, partnerConfig, signState } from "@/lib/whatsapp/dialog360-partner";
import { parseConnectPath } from "@/lib/whatsapp/connect-guide";

// Kunde (Inhaber) verbindet seine WhatsApp-Nummer über 360dialog.
// Ole, 15.11.2026: Die Registrierung auf der 360dialog-Seite verliert den Partner (Kunde landet direkt bei
// 360dialog, Tarifwahl, kein Rücksprung). Deshalb legen wir das 360dialog-Konto selbst unter unserem Partner an
// und 360dialog schickt eine Einladung (Passwort festlegen). Danach („weiter=1“) geht es angemeldet über den
// Partner-Link zum Meta-Fenster; zurück kommt der Kunde über /api/whatsapp/360dialog/callback.
// Hat die E-Mail schon ein 360dialog-Konto, geht es direkt zur Anmeldung.
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const back = (wa: string) => appRedirect(`/buyer/einrichtung?wa=${wa}#whatsapp`, req);
  const ctx = await getBuyerContext();
  if (!ctx) return appRedirect("/login", req);
  if (ctx.preview || ctx.teamRole !== "owner") return back("forbidden");
  const cfg = partnerConfig();
  if (!cfg) return back("off");
  let base: string;
  try {
    base = getAppUrl();
  } catch {
    return back("error");
  }
  const customer = await prisma.customer.findUnique({ where: { id: ctx.customerId }, select: { name: true, whatsAppAccount: { select: { status: true, dialog360ClientId: true, dialog360InviteEmail: true } } } });
  const acc = customer?.whatsAppAccount;
  const go = (next: "signup" | "login") =>
    NextResponse.redirect(
      onboardingLink(cfg, {
        redirectUrl: `${base}/api/whatsapp/360dialog/callback`,
        state: signState(ctx.customerId, ctx.userId),
        // Andere Einladungs-Adresse (Firmen-Postfach filtert): Anmeldung mit dieser Adresse
        email: acc?.dialog360InviteEmail ?? ctx.email,
        name: customer?.name ?? null,
        customerId: ctx.customerId,
        next,
      }),
    );
  const url = new URL(req.url);
  // Schon eingeladen bzw. Konto vorhanden: angemeldet weiter zum Verbinden
  if (url.searchParams.get("weiter") === "1" || acc?.dialog360ClientId) return go("login");
  // Meta-Fenster bei uns aktiv (lib/whatsapp/meta-signup.ts): kein neues Konto per Einladung, zurück zum Knopf
  const { flowFuerKunde } = await import("@/lib/whatsapp/meta-signup");
  if ((await flowFuerKunde(ctx.customerId)) === "meta_fenster") return appRedirect(`/buyer/einrichtung?schritt=whatsapp#whatsapp`, req);
  // Andere Adresse für die Einladung, vor dem Start gewählt (Ole, 20.11.2026: Firmen-Postfach filtert die Mail)
  const wunsch = (url.searchParams.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const inviteEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wunsch) ? wunsch : ctx.email;
  if (!inviteEmail) return go("signup");
  const andere = inviteEmail !== ctx.email ? inviteEmail : null;

  const created = await createPartnerClient(cfg, { email: inviteEmail, name: customer?.name ?? inviteEmail, customerId: ctx.customerId });
  await audit("whatsapp.d360_invite", { entity: "Customer", entityId: ctx.customerId, customerId: ctx.customerId, details: { result: created.kind, ...(andere ? { andereEmail: true } : {}), ...(created.kind === "error" ? { status: created.status, message: created.message } : {}) }, actor: { id: ctx.userId ?? undefined, email: ctx.email, role: "kunde" } });
  if (created.kind === "exists") {
    if (andere) {
      await prisma.whatsAppAccount.upsert({
        where: { customerId: ctx.customerId },
        create: { customerId: ctx.customerId, provider: "360dialog", status: "invited", dialog360InviteEmail: andere },
        update: { dialog360InviteEmail: andere },
      });
    }
    return NextResponse.redirect(onboardingLink(cfg, { redirectUrl: `${base}/api/whatsapp/360dialog/callback`, state: signState(ctx.customerId, ctx.userId), email: inviteEmail, name: customer?.name ?? null, customerId: ctx.customerId, next: "login" }));
  }
  if (created.kind === "error") {
    reportError(new Error(`360dialog Kunde anlegen: ${created.status} ${created.message}`), "d360-create-client", { customer: ctx.customerId });
    // Rückfall: bisheriger Weg (Registrierung bei 360dialog), „Verbindung prüfen“ hilft danach
    return go("signup");
  }
  await prisma.whatsAppAccount.upsert({
    where: { customerId: ctx.customerId },
    create: { customerId: ctx.customerId, provider: "360dialog", status: "invited", dialog360ClientId: created.clientId, dialog360InviteEmail: andere, connectFlow: "einladung" },
    update: { status: "invited", dialog360ClientId: created.clientId, dialog360InviteEmail: andere, connectFlow: "einladung" },
  });
  // Gewählten Weg mitgeben, damit die Einladungsansicht die passenden nächsten Schritte zeigt
  const weg = parseConnectPath(url.searchParams.get("weg"));
  return appRedirect(`/buyer/einrichtung?wa=invited${weg ? `&weg=${weg}` : ""}#whatsapp`, req);
}
