import { getBuyerContext } from "@/lib/buyer-context";
import { googleMailAuthUrl, microsoftMailAuthUrl } from "@/lib/mail/postfach";
import { mailBackCookie } from "@/lib/mail/oauth-routes";
import { postfachEinrichtungZiel } from "@/lib/postfach-ablauf";
import { prisma } from "@/lib/prisma";

// Eigenes Postfach verbinden (Kundenbereich): weiter zur Anmeldung bei Google bzw. Microsoft.
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const ctx = await getBuyerContext();
  if (!ctx || ctx.preview || !ctx.userId) return Response.json({ error: "Nicht erlaubt." }, { status: 403 });
  const params = new URL(req.url).searchParams;
  const anbieter = params.get("anbieter");
  try {
    const url = anbieter === "microsoft" ? microsoftMailAuthUrl(ctx.userId, ctx.email) : anbieter === "google" ? googleMailAuthUrl(ctx.userId, ctx.email) : null;
    if (!url) return Response.json({ error: "Unbekannter Anbieter." }, { status: 400 });
    const headers = new Headers({ Location: url });
    // Start aus der Einrichtung: Rücksprung dorthin, bei Fehlern ohne Postfach weiter (lib/mail/oauth-routes.ts)
    const merker = mailBackCookie(params.get("von"));
    if (merker) headers.append("Set-Cookie", merker);
    return new Response(null, { status: 302, headers });
  } catch (err) {
    // Aus der Einrichtung: kein rohes JSON, sondern ohne Postfach weiter (wie ein Fehler bei der Anmeldung)
    if (params.get("von") === "einrichtung") {
      console.error("[mail connect]", err instanceof Error ? err.message.slice(0, 160) : err);
      await prisma.customer.update({ where: { id: ctx.customerId }, data: { mailFeaturesOff: true } }).catch(() => {});
      return new Response(null, { status: 302, headers: { Location: postfachEinrichtungZiel("error") } });
    }
    return Response.json({ error: err instanceof Error ? err.message : "Fehler" }, { status: 500 });
  }
}
