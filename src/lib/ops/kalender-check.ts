// Diagnose q=kalender-check&kunde=<id> (Ole, 25.11.2026): warum zeigt die Buchungsseite keine freien Zeiten?
// Nur lesend. Zeigt je Buchungs-Kalender Quelle, Lead-Zeiten, Allianz-Verbindung (ohne Zugangsdaten),
// belegte Zeiten der nächsten 14 Tage und die Zeiten, die suggestSlots daraus vorschlägt.
import { prisma } from "@/lib/prisma";
import { adapterFor, bookingKeys, suggestSlots } from "@/lib/calendar";
import { loadLeadTimes } from "@/lib/calendar/lead-times";
import { decodeAllianzCalendar, fetchFreeSlots } from "@/lib/calendar/allianz-online";
import { verbundenVon } from "@/lib/calendar/agentur-kalender-recht";

const fmt = (d: Date) => d.toLocaleString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export async function kalenderCheckDiagnose(p: URLSearchParams) {
  const customerId = p.get("kunde") ?? "";
  if (!customerId) return { error: "kunde=<Kunden-ID> fehlt" };
  const now = new Date();
  const max = new Date(now.getTime() + 14 * 86_400_000);
  const [conn, agent, keys] = await Promise.all([
    prisma.calendarConnection.findUnique({ where: { customerId }, select: { provider: true, status: true, accountEmail: true, connectedByUserId: true } }),
    prisma.agentConfig.findUnique({
      where: { customerId },
      select: { allianzCalendarEnc: true, allianzConsentAt: true, allianzLastOkAt: true, allianzLastError: true, availabilityIcsUrlEnc: true },
    }),
    bookingKeys(customerId),
  ]);
  const cal = decodeAllianzCalendar(agent?.allianzCalendarEnc);
  let allianzFrei: { anzahl: number; erste: string[] } | { fehler: string } | null = null;
  if (cal) {
    try {
      const ts = await fetchFreeSlots(cal, now, max);
      allianzFrei = { anzahl: ts.length, erste: ts.slice(0, 12).map((t) => fmt(new Date(t))) };
    } catch (e) {
      allianzFrei = { fehler: e instanceof Error ? e.message : String(e) };
    }
  }
  // Alle Termin-Arten, je einmal für alle Personen und je Person (findet, wo die Allianz wirklich frei ist)
  const jeTerminArt: { terminArt: string; person: string; frei: number | string }[] = [];
  if (cal && p.get("alle") === "1") {
    for (const t of cal.templates) {
      for (const r of [null, ...cal.resources]) {
        const c = { ...cal, templateId: t.id, durationMin: t.durationMin, resourceId: r?.id ?? null };
        const frei = await fetchFreeSlots(c, now, max).then((x) => x.length).catch((e: unknown) => (e instanceof Error ? e.message : "Fehler"));
        jeTerminArt.push({ terminArt: t.name, person: r?.name ?? "alle", frei });
      }
    }
  }
  const kalender = [];
  for (const key of keys) {
    const lt = await loadLeadTimes(key).catch(() => null);
    let busy: { anzahl: number; beispiele: string[] } | { fehler: string };
    try {
      const b = await (await adapterFor(key)).getBusy(now, max);
      busy = { anzahl: b.length, beispiele: b.slice(0, 15).map((x) => `${fmt(new Date(x.start))} bis ${fmt(new Date(x.end))}`) };
    } catch (e) {
      busy = { fehler: e instanceof Error ? e.message : String(e) };
    }
    kalender.push({ key: key === customerId ? "Agentur" : key, leadZeiten: lt, belegt: busy });
  }
  let vorschlaege: string[] | { fehler: string };
  try {
    vorschlaege = (await suggestSlots(customerId, 30, 24, "lead", 14)).map((s) => fmt(new Date(s.start)));
  } catch (e) {
    vorschlaege = { fehler: e instanceof Error ? e.message : String(e) };
  }
  // Über wessen Konto läuft der Agentur-Kalender (Ole, 30.11.2026)? inhaber | berater:<Name> | unbekannt, ohne Adressen
  const teamFuerKalender = conn ? await prisma.user.findMany({ where: { customerId }, select: { id: true, email: true, displayName: true, teamRole: true } }) : [];
  return {
    verbindung: conn ? { provider: conn.provider, status: conn.status, verbundenVon: verbundenVon(conn, teamFuerKalender) } : null,
    allianz: cal
      ? {
          zustimmung: !!agent?.allianzConsentAt,
          terminArt: cal.templateName,
          dauerMin: cal.durationMin,
          vorlaufMin: cal.leadTimeMin,
          nachlaufMin: cal.followupMin,
          fruehesterBuchungstag: cal.bookingDayEarliest,
          nurPerson: cal.resourceId ? (cal.resources.find((r) => r.id === cal.resourceId)?.name ?? cal.resourceId) : null,
          terminArten: cal.templates.map((t) => `${t.name} (${t.durationMin} Min.)`),
          zuletztOk: agent?.allianzLastOkAt,
          letzterFehler: agent?.allianzLastError,
          freieSlotsAllianz14Tage: allianzFrei,
        }
      : null,
    jeTerminArt,
    ics: !!agent?.availabilityIcsUrlEnc,
    // Team und eigene Kalender je Login (Ole, 26.11.2026: „hat Lisa schon ihren Kalender verbunden?“); E-Mail gekürzt
    team: await prisma.user
      .findMany({
        where: { customerId },
        orderBy: { createdAt: "asc" },
        select: { displayName: true, email: true, teamRole: true, receivesLeads: true, lastLoginAt: true, advisorCalendar: { select: { provider: true, status: true } } },
      })
      .then((us) =>
        us.map((u) => ({
          name: u.displayName,
          email: `${u.email.slice(0, 3)}…@${u.email.split("@")[1] ?? ""}`,
          rolle: u.teamRole,
          bekommtLeads: u.receivesLeads,
          zuletztEingeloggt: u.lastLoginAt,
          eigenerKalender: u.advisorCalendar ? `${u.advisorCalendar.provider} / ${u.advisorCalendar.status}` : null,
        })),
      )
      .catch((e) => ({ fehler: e instanceof Error ? e.message.slice(0, 120) : "Fehler" })),
    agenturKalender: conn ? `${conn.provider} / ${conn.status}` : null,
    buchungsKalender: kalender,
    vorschlaegeBuchungsseite: vorschlaege,
  };
}
