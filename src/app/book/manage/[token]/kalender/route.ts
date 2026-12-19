import { NextResponse } from "next/server";
import { checkLimit } from "@/lib/rate-limit";
import { customerEventByToken, googleCalendarUrl } from "@/lib/calendar/add-to-calendar";
import { kalenderKlick } from "@/lib/whatsapp/buchung-whatsapp";

// „In meinen Kalender eintragen“ am Ende der Erfolgsseite (Ole, 19.12.2026): Klick messen (einmal je Termin) und weiter
// zur Kalenderdatei (Apple, Outlook) bzw. zu Google Kalender. Nur über den geheimen Verwaltungs-Token erreichbar.
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await ctx.params;
  const ziel = new URL(req.url).searchParams.get("ziel") === "google" ? "google" : "ics";
  const ics = new URL(`/book/manage/${encodeURIComponent(token)}/ics`, req.url);
  if (checkLimit("publicBooking", `kal:${token}`).ok) await kalenderKlick(token).catch(() => null);
  if (ziel === "ics") return NextResponse.redirect(ics, 303);
  const ev = await customerEventByToken(token);
  return NextResponse.redirect(ev ? googleCalendarUrl(ev) : ics, 303);
}
