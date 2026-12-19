// Anmelde-Routen fürs eigene Postfach. Start: /api/mail/connect?anbieter=google|microsoft.
// Rücksprung über die Kalender-Callbacks (state „mail:…“) → mailCallback.
// Start aus der Einrichtung (?von=einrichtung, Ole 19.12.2026): kurzlebiger Merker (Cookie), Rücksprung in den
// Postfach-Schritt der Einrichtung. Klappt die Anmeldung nicht, geht es dort ohne Postfach weiter (E-Mail-Funktionen aus,
// wie „Ohne E-Mail-Postfach arbeiten“); klappt sie, sind die E-Mail-Funktionen wieder an. Sonst wie bisher /buyer/postfach.

import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publicOrigin } from "@/lib/calendar/oauth-routes";
import { googleMailExchange, microsoftMailExchange, userFromMailState } from "@/lib/mail/postfach";
import { postfachEinrichtungZiel } from "@/lib/postfach-ablauf";

const BACK = "/buyer/postfach";
export const MAIL_BACK_COOKIE = "pg_mail_back";

/** Merker beim Start setzen (nur „einrichtung“ ist ein gültiges Ziel). */
export function mailBackCookie(von: string | null): string | null {
  return von === "einrichtung" ? `${MAIL_BACK_COOKIE}=einrichtung; Path=/api; Max-Age=900; HttpOnly; Secure; SameSite=Lax` : null;
}

function ausEinrichtung(req: Request): boolean {
  const raw = req.headers.get("cookie") ?? "";
  return raw.split(/;\s*/).some((p) => p === `${MAIL_BACK_COOKIE}=einrichtung`);
}

export async function mailCallback(req: Request, provider: "google" | "microsoft"): Promise<Response> {
  const url = new URL(req.url);
  const einrichtung = ausEinrichtung(req);
  const session = await getCurrentSession();
  const back = async (status: string) => {
    const dest = new URL(einrichtung ? postfachEinrichtungZiel(status) : BACK, publicOrigin(req));
    if (!einrichtung) dest.searchParams.set("postfach", status);
    if (einrichtung && session?.role === "BUYER" && session.customerId) {
      // Fehler: ohne Postfach weiterarbeiten (Schritt erledigt); Erfolg: E-Mail-Funktionen (wieder) an
      await prisma.customer
        .update({ where: { id: session.customerId }, data: { mailFeaturesOff: status !== "connected" } })
        .catch((err) => console.error("[mail callback] mailFeaturesOff", err));
    }
    const headers = new Headers({ Location: dest.toString() });
    if (einrichtung) headers.append("Set-Cookie", `${MAIL_BACK_COOKIE}=; Path=/api; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    return new Response(null, { status: 302, headers });
  };
  const userId = userFromMailState(url.searchParams.get("state") ?? "");
  // Nur der Login, der die Anmeldung gestartet hat
  if (!session || session.role !== "BUYER" || !userId || session.userId !== userId) return back("error");
  if (url.searchParams.get("error")) return back(url.searchParams.get("error")!.includes("consent") ? "consent" : "denied");
  const code = url.searchParams.get("code");
  if (!code) return back("error");
  try {
    await (provider === "google" ? googleMailExchange(code, userId) : microsoftMailExchange(code, userId));
    return back("connected");
  } catch (err) {
    console.error(`[mail ${provider} callback]`, err);
    return back(err instanceof Error && err.message.includes("erlauben") ? "scope" : "error");
  }
}
