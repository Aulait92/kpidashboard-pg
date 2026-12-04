// Google-Kalender-Adapter (OAuth2, freeBusy, Events mit Google Meet).

import {
  cachedAccessToken,
  loadConnection,
  refreshTokenOf,
  saveConnection,
  updateTokens,
  userIdOfKey,
  type Busy,
  type CreatedEvent,
  type NewEvent,
} from "@/lib/calendar/tokens";

import { belegtAusFreeBusy, kontoAdresseAusSummary } from "@/lib/calendar/belegt-weitere";
import { prisma } from "@/lib/prisma";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CAL_BASE = "https://www.googleapis.com/calendar/v3";
// calendar.events: Termine anlegen; calendar.freebusy: belegte Zeiten lesen
// (ohne Termininhalte — datensparsam). freeBusy funktioniert NICHT mit
// calendar.events allein.
export const GOOGLE_SCOPE = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.freebusy",
].join(" ");

export function googleHasRequiredScopes(scope: string | null | undefined): boolean {
  const have = new Set((scope ?? "").split(/\s+/));
  return GOOGLE_SCOPE.split(" ").every((s) => have.has(s));
}

function clientConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      "Google-OAuth-Env fehlt (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REDIRECT_URI).",
    );
  }
  return { clientId, clientSecret, redirectUri };
}

export function googleAuthUrl(customerId: string): string {
  const { clientId, redirectUri } = clientConfig();
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: GOOGLE_SCOPE,
    state: customerId,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`;
}

export async function googleExchangeCode(code: string, customerId: string): Promise<void> {
  const { clientId, clientSecret, redirectUri } = clientConfig();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const json = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!res.ok || !json.access_token) {
    throw new Error(`Google-Token-Tausch fehlgeschlagen (${res.status}).`);
  }
  await saveConnection({
    customerId,
    provider: "google",
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? null,
    expiresInSec: json.expires_in,
    scope: GOOGLE_SCOPE,
    // Ole, 18.11.2026: Adresse des Kontos fehlte nach dem Neu-Verbinden (wurde nie gelesen und dabei auf leer gesetzt)
    accountEmail: await googleKontoAdresse(json.access_token),
  });
}

/**
 * Adresse des verbundenen Google-Kontos ohne zusätzliche Berechtigung: Der Hauptkalender heißt wie das Konto, und
 * events.list (calendar.events) liefert seinen Namen als summary. null, wenn nicht ermittelbar.
 */
export async function googleKontoAdresse(token: string): Promise<string | null> {
  try {
    const res = await fetch(`${CAL_BASE}/calendars/primary/events?maxResults=1&fields=summary`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return kontoAdresseAusSummary(((await res.json()) as { summary?: unknown }).summary);
  } catch {
    return null;
  }
}

/** Nicht lesbare weitere Kalender höchstens einmal je Stunde und Kalender-Satz protokollieren. */
const unlesbarGeloggt = new Map<string, number>();

async function accessToken(customerId: string): Promise<string> {
  const conn = await loadConnection(customerId);
  const cached = cachedAccessToken(conn);
  if (cached) return cached;
  const { clientId, clientSecret } = clientConfig();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshTokenOf(conn),
      grant_type: "refresh_token",
    }),
  });
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!res.ok || !json.access_token) {
    throw new Error(`Google-Token-Refresh fehlgeschlagen (${res.status}).`);
  }
  await updateTokens(customerId, json.access_token, json.expires_in);
  return json.access_token;
}

/** Belegte Zeiten. Wirft bei jedem Fehler — nie still „alles frei". */
export async function googleGetBusy(customerId: string, min: Date, max: Date): Promise<Busy[]> {
  const token = await accessToken(customerId);
  // Weitere freigegebene Kalender nur für „belegt“ (lib/calendar/belegt-weitere.ts); nicht bei Berater-Kalendern
  const conn = userIdOfKey(customerId)
    ? null
    : await prisma.calendarConnection.findUnique({ where: { customerId }, select: { busyCalendarIds: true, busyCalendarErrors: true, accountEmail: true } });
  const weitere = conn?.busyCalendarIds ?? [];
  // Adresse des Kontos nachtragen, falls sie fehlt (ältere Verbindungen)
  if (conn && !conn.accountEmail) {
    const adresse = await googleKontoAdresse(token);
    if (adresse) await prisma.calendarConnection.updateMany({ where: { customerId, accountEmail: null }, data: { accountEmail: adresse } }).catch(() => {});
  }
  const res = await fetch(`${CAL_BASE}/freeBusy`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      timeMin: min.toISOString(),
      timeMax: max.toISOString(),
      items: [{ id: "primary" }, ...weitere.map((id) => ({ id }))],
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google-Verfügbarkeit nicht abrufbar (${res.status}). Kalender ggf. neu verbinden.`);
  const { busy, unlesbar } = belegtAusFreeBusy(json, weitere);
  // Nicht lesbare weitere Kalender überspringen (Hauptkalender zählt weiter), merken für den Hinweis in den Einstellungen
  const ids = unlesbar.map((u) => u.id);
  if (conn && ids.join(",") !== (conn.busyCalendarErrors ?? []).join(",")) {
    await prisma.calendarConnection.updateMany({ where: { customerId }, data: { busyCalendarErrors: ids } }).catch(() => {});
  }
  if (unlesbar.length) {
    const key = `${customerId}:${ids.join(",")}`;
    if (Date.now() - (unlesbarGeloggt.get(key) ?? 0) > 60 * 60 * 1000) {
      unlesbarGeloggt.set(key, Date.now());
      console.warn("[google freeBusy] weitere Kalender übersprungen", { customerId, kalender: unlesbar.map((u) => `${u.id} (${u.grund})`) });
    }
  }
  return busy;
}

/**
 * Anfrage für einen neuen Termin (rein, getestet). Mit fertigem Videolink (ev.videoUrl, z. B. Teams) entsteht kein
 * Meet: Der Link steht als Ort im Termin, Google verschickt die Einladung wie sonst.
 */
export function googleEventRequest(ev: NewEvent): { body: Record<string, unknown>; qs: string } {
  const body: Record<string, unknown> = {
    summary: ev.summary,
    description: ev.description,
    start: { dateTime: ev.start.toISOString() },
    end: { dateTime: ev.end.toISOString() },
  };
  if (ev.attendeeEmails.length) body.attendees = ev.attendeeEmails.map((email) => ({ email }));
  if (ev.location) body.location = ev.location;
  else if (ev.videoUrl) body.location = ev.videoUrl;
  if (ev.video && !ev.videoUrl) {
    body.conferenceData = {
      createRequest: {
        requestId: `wa-${Date.now()}`,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }
  // sendUpdates=all: Google mailt den Teilnehmern die Einladung (inkl. Video-Link)
  // — als echte Kalendereinladung, die auch Outlook/Exchange direkt einträgt.
  const qs = `conferenceDataVersion=1${ev.attendeeEmails.length ? "&sendUpdates=all" : ""}`;
  return { body, qs };
}

export async function googleCreateEvent(customerId: string, ev: NewEvent): Promise<CreatedEvent> {
  const token = await accessToken(customerId);
  const { body, qs } = googleEventRequest(ev);
  const res = await fetch(`${CAL_BASE}/calendars/primary/events?${qs}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    id?: string;
    hangoutLink?: string;
    conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
  };
  if (!res.ok || !json.id) throw new Error(`Google-Event fehlgeschlagen (${res.status}).`);
  const videoUrl =
    ev.videoUrl ??
    json.hangoutLink ??
    json.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")?.uri ??
    null;
  return { eventId: json.id, videoUrl };
}

/** Ende eines Termins ändern (Komplettcheck: 45 Min.); Google schickt den Teilnehmern die Aktualisierung. */
export async function googleUpdateEventEnd(customerId: string, eventId: string, end: Date): Promise<void> {
  const token = await accessToken(customerId);
  const res = await fetch(`${CAL_BASE}/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ end: { dateTime: end.toISOString() } }),
  });
  if (!res.ok) throw new Error(`Google-Termin konnte nicht geändert werden (${res.status}).`);
}

/** Termin auf eine andere Zeit legen (Komplettcheck mit längerer Dauer, lib/komplettcheck-dauer.ts). */
export async function googleUpdateEventTime(customerId: string, eventId: string, start: Date, end: Date): Promise<void> {
  const token = await accessToken(customerId);
  const res = await fetch(`${CAL_BASE}/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() } }),
  });
  if (!res.ok) throw new Error(`Google-Termin konnte nicht geändert werden (${res.status}).`);
}

/** Termin löschen; Google schickt den Teilnehmern eine Absage. 404/410 = schon weg. */
export async function googleDeleteEvent(customerId: string, eventId: string): Promise<void> {
  const token = await accessToken(customerId);
  const res = await fetch(
    `${CAL_BASE}/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`,
    { method: "DELETE", headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok && res.status !== 404 && res.status !== 410) {
    throw new Error(`Google-Termin konnte nicht gelöscht werden (${res.status}).`);
  }
}

/** Antworten der Teilnehmer (Einladung angenommen/abgelehnt). */
export async function googleGetResponses(
  customerId: string,
  eventId: string,
): Promise<import("@/lib/calendar/tokens").AttendeeResponses> {
  const token = await accessToken(customerId);
  const res = await fetch(`${CAL_BASE}/calendars/primary/events/${encodeURIComponent(eventId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404 || res.status === 410) return { gone: true, responses: new Map() };
  if (!res.ok) throw new Error(`Google-Termin nicht abrufbar (${res.status}).`);
  const json = (await res.json()) as {
    status?: string;
    attendees?: { email?: string; responseStatus?: string }[];
  };
  if (json.status === "cancelled") return { gone: true, responses: new Map() };
  const map = new Map<string, "accepted" | "declined" | "tentative" | "none">();
  for (const a of json.attendees ?? []) {
    if (!a.email) continue;
    const r = a.responseStatus;
    map.set(
      a.email.toLowerCase(),
      r === "accepted" ? "accepted" : r === "declined" ? "declined" : r === "tentative" ? "tentative" : "none",
    );
  }
  return { gone: false, responses: map };
}
