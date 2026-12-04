import { getCurrentSession } from "@/lib/auth";
import { teamsAuthUrl } from "@/lib/vertrieb/teams-meeting";
import { neuPfadAusReferer, neuRuecksprungCookie } from "@/lib/admin-neu/ruecksprung";

// Vertrieb: Microsoft Teams für Einladungen aus dem Google-Kalender verbinden (OnlineMeetings.ReadWrite). Weiter zur
// Microsoft-Anmeldung; nur Admins. Rücksprung über api/microsoft/callback (state „vtteams:…“).
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const session = await getCurrentSession();
  if (!session || session.role !== "ADMIN") return new Response("Nicht erlaubt.", { status: 403 });
  try {
    const headers = new Headers({ Location: teamsAuthUrl(session.userId) });
    headers.append("Set-Cookie", neuRuecksprungCookie(neuPfadAusReferer(req.headers.get("referer"))));
    return new Response(null, { status: 302, headers });
  } catch (err) {
    return new Response(err instanceof Error ? err.message : "Fehler", { status: 500 });
  }
}
