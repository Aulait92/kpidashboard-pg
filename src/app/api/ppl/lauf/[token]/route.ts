import { laufCsv, laufTokenPruefen, laufZeilen } from "@/lib/ppl/lauf-export";
import { checkLimit, clientIp } from "@/lib/rate-limit";

// Lauf eines Bezugs als CSV für Google Sheets (=IMPORTDATA), Ole 10.12.2026. Geheimer HMAC-Token im Pfad.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await params;
  const subId = laufTokenPruefen(decodeURIComponent(token).replace(/\.csv$/, ""));
  if (!subId || !checkLimit("offerAccept", clientIp(req.headers)).ok) return new Response("Nicht gefunden", { status: 404 });
  const csv = laufCsv(await laufZeilen(subId));
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
