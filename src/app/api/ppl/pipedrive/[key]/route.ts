import { limitResponse } from "@/lib/rate-limit";
import { reportError } from "@/lib/monitoring";

// Pipedrive-Webhook „deal updated“ aus dem Pipedrive eines Pay-per-Lead-Käufers (lib/ppl/pipedrive.ts):
// POST /api/ppl/pipedrive/<schlüssel>. Der Schlüssel steht bei uns nur als SHA-256. Den Inhalt glauben wir nicht:
// Steht der Deal laut Pipedrive-API in der Stufe „Reklamation“, legen wir eine Reklamation zur Prüfung an.
// Antwort immer schnell und ohne Details (Pipedrive wiederholt bei Fehlern; der stündliche Abgleich ist das Netz).
export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const limited = limitResponse("webhook", "ppl-pipedrive");
  if (limited) return limited;
  const { key } = await ctx.params;
  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  try {
    const { webhookEingang } = await import("@/lib/ppl/pipedrive");
    const r = await webhookEingang(key, body);
    return Response.json({ ok: r.status === 200 }, { status: r.status });
  } catch (err) {
    reportError(err, "ppl-pipedrive-webhook");
    return Response.json({ ok: false }, { status: 500 });
  }
}
