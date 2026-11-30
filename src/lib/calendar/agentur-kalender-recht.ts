// Wer darf den Agentur-Kalender (CalendarConnection des Kundenkontos) trennen und neu verbinden? (Ole, 30.11.2026)
// Der Inhaber immer; ein Berater, wenn der Kalender über sein Konto läuft: connectedByUserId = seine Login-ID
// (gesetzt beim Verbinden bzw. Trennen), bei älteren Verbindungen ohne connectedByUserId, wenn die Konto-Adresse
// des Kalenders seiner Login-Adresse entspricht. Admin-Vorschau/Support (readOnly) nie.

import { prisma } from "@/lib/prisma";

export type KalenderPerson = { teamRole: "owner" | "advisor"; userId: string | null; email: string | null; preview?: boolean };
export type AgenturVerbindung = { provider?: string | null; accountEmail?: string | null; connectedByUserId?: string | null } | null;

const gleich = (a?: string | null, b?: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Läuft der Agentur-Kalender über das Konto dieser Person? */
export function verbundenUeber(person: { userId: string | null; email: string | null }, conn: AgenturVerbindung): boolean {
  if (!conn || !person.userId) return false;
  if (conn.connectedByUserId) return conn.connectedByUserId === person.userId;
  return gleich(conn.accountEmail, person.email);
}

/** Darf die Person den Agentur-Kalender trennen bzw. (Google ↔ Outlook) neu verbinden? */
export function darfAgenturKalenderWechseln(person: KalenderPerson, conn: AgenturVerbindung): boolean {
  if (person.preview) return false;
  if (person.teamRole === "owner") return true;
  // App-Kalender („ohne Online-Kalender“) richtet nur der Inhaber ein.
  if (conn?.provider && conn.provider !== "google" && conn.provider !== "microsoft") return false;
  return verbundenUeber(person, conn);
}

/** Dasselbe aus der Datenbank (OAuth-Routen, Server Actions). */
export async function darfAgenturKalenderWechselnFuer(customerId: string, userId: string): Promise<boolean> {
  const [user, conn] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { customerId: true, teamRole: true, email: true } }),
    prisma.calendarConnection.findUnique({ where: { customerId }, select: { provider: true, accountEmail: true, connectedByUserId: true } }),
  ]);
  if (!user || user.customerId !== customerId) return false;
  return darfAgenturKalenderWechseln({ teamRole: user.teamRole === "advisor" ? "advisor" : "owner", userId, email: user.email }, conn);
}

/** Für die Diagnose: über wessen Konto läuft der Agentur-Kalender? Ohne volle Adressen. */
export function verbundenVon(
  conn: AgenturVerbindung,
  team: { id: string; email: string; displayName: string | null; teamRole: string | null }[],
): string {
  if (!conn) return "unbekannt";
  const u = team.find((t) => verbundenUeber({ userId: t.id, email: t.email }, conn));
  if (!u) return "unbekannt";
  return u.teamRole === "advisor" ? `berater:${u.displayName ?? "ohne Namen"}` : "inhaber";
}
