// Microsoft Teams für Einladungen aus dem Google-Vertriebskalender (Ole, 04.12.2026).
//
// Der Vertriebskalender bleibt Google (freie Zeiten, Einladung mit sendUpdates=all). Wählt Ole beim „Termin buchen“
// Microsoft Teams (lib/vertrieb/videolink.ts), legt die App über Microsoft Graph ein Teams-Meeting an
// (POST /me/onlineMeetings, delegiert, Recht OnlineMeetings.ReadWrite) und trägt dessen joinUrl als Ort und in der
// Beschreibung des Google-Termins ein (ohne conferenceData, also ohne Meet). Verschieben legt einen neuen
// Google-Termin mit demselben Teams-Link an; das Teams-Meeting bleibt gültig, Absagen löscht nur den Google-Termin.
//
// Verbinden: Einstellungen → Buchungsseiten → Kalender → „Microsoft Teams für Einladungen verbinden“
// (/api/admin/vertrieb-teams/verbinden). Rücksprung über die bestehende MICROSOFT_REDIRECT_URI (state „vtteams:…“),
// Callback api/microsoft/callback. Speicherung wie die anderen Admin-Postfächer (AdminMailbox, purpose
// „vertrieb-teams“, Tokens verschlüsselt). Keine neue Umgebungsvariable.

import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { decryptNullable, encryptNullable } from "@/lib/encryption";
import { microsoft, postForm } from "@/lib/ppl/hvk-mail";
import { VERTRIEB_CUSTOMER_ID } from "@/lib/vertrieb/buchung";
import { videoWahl, type VideoWahl } from "@/lib/vertrieb/videolink";

export const TEAMS_PURPOSE = "vertrieb-teams";
export const TEAMS_SCOPE = "offline_access User.Read OnlineMeetings.ReadWrite";
const GRAPH = "https://graph.microsoft.com/v1.0";

/** Fehler beim Anlegen der Teams-Besprechung (name „TeamsError“, damit die Buchung ihn ohne Import erkennt). */
export class TeamsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TeamsError";
  }
}

// ─── state: an den Admin-Login gebunden und signiert ────────────────────

const secret = () => process.env.AUTH_SECRET ?? "dev-secret";
const sig = (v: string) => crypto.createHmac("sha256", secret()).update(`vtteams:${v}`).digest("base64url").slice(0, 32);
export const teamsState = (userId: string) => `vtteams:${userId}.${sig(userId)}`;
export const isTeamsState = (state: string | null | undefined) => !!state && state.startsWith("vtteams:");
export function userFromTeamsState(state: string): string | null {
  const m = /^vtteams:([^.]+)\.(.+)$/.exec(state);
  if (!m) return null;
  const a = Buffer.from(sig(m[1]));
  const b = Buffer.from(m[2]);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? m[1] : null;
}

export function teamsAuthUrl(userId: string): string {
  const m = microsoft();
  const p = new URLSearchParams({
    client_id: m.clientId,
    redirect_uri: m.redirectUri,
    response_type: "code",
    response_mode: "query",
    scope: TEAMS_SCOPE,
    prompt: "select_account",
    state: teamsState(userId),
  });
  return `${m.authorizeUrl}?${p}`;
}

/** Hat Microsoft das Recht erteilt? Liste ggf. mit „https://graph.microsoft.com/“ davor. */
export const hatRecht = (granted: string | null | undefined, recht: string) =>
  (granted ?? "").split(/\s+/).some((s) => s.split("/").pop()?.toLowerCase() === recht.toLowerCase());

/** Code tauschen, Recht prüfen (OnlineMeetings.ReadWrite), Tokens verschlüsselt speichern. */
export async function teamsExchange(code: string, userId: string): Promise<void> {
  const m = microsoft();
  const t = await postForm(m.tokenUrl, { code, client_id: m.clientId, client_secret: m.clientSecret, redirect_uri: m.redirectUri, grant_type: "authorization_code", scope: TEAMS_SCOPE });
  if (!hatRecht(t.scope, "OnlineMeetings.ReadWrite")) throw new Error("Bitte beim Anmelden das Anlegen von Teams-Besprechungen erlauben (OnlineMeetings.ReadWrite).");
  const me = (await (await fetch(`${GRAPH}/me?$select=mail,userPrincipalName`, { headers: { Authorization: `Bearer ${t.access_token}` } })).json().catch(() => ({}))) as {
    mail?: string | null;
    userPrincipalName?: string;
  };
  const email = (me.mail || me.userPrincipalName || "").toLowerCase();
  if (!email) throw new Error("Konto unbekannt (Microsoft hat keine Adresse geliefert).");
  const data = {
    provider: "microsoft",
    email,
    accessTokenEnc: encryptNullable(t.access_token),
    refreshTokenEnc: encryptNullable(t.refresh_token),
    expiresAt: new Date(Date.now() + (t.expires_in ?? 3600) * 1000 - 60_000),
    scope: t.scope || TEAMS_SCOPE,
    status: "ok",
    lastError: null,
    connectedById: userId,
  };
  await prisma.adminMailbox.upsert({ where: { purpose: TEAMS_PURPOSE }, create: { purpose: TEAMS_PURPOSE, ...data }, update: data });
}

/** Stand für die Einstellungen: Konto, Fehler. */
export async function teamsStatus() {
  return prisma.adminMailbox
    .findUnique({ where: { purpose: TEAMS_PURPOSE }, select: { email: true, status: true, lastError: true, refreshTokenEnc: true, accessTokenEnc: true } })
    .then((c) => (c && (c.refreshTokenEnc || c.accessTokenEnc) ? { email: c.email, status: c.status, lastError: c.lastError } : null))
    .catch(() => null);
}

/** Teams trennen (Tokens löschen). */
export async function teamsTrennen(): Promise<void> {
  await prisma.adminMailbox.deleteMany({ where: { purpose: TEAMS_PURPOSE } });
}

/** Wahl Meet/Teams für den Dialog „Termin buchen“ (null = keine Wahl, bisheriges Verhalten). Wirft nicht. */
export async function vertriebVideoWahl(): Promise<VideoWahl | null> {
  const [conn, teams] = await Promise.all([
    prisma.calendarConnection.findUnique({ where: { customerId: VERTRIEB_CUSTOMER_ID }, select: { provider: true, status: true } }).catch(() => null),
    teamsStatus(),
  ]);
  return videoWahl({ kalender: conn?.status === "connected" ? conn.provider : null, teamsVerbunden: !!teams });
}

async function accessToken(force = false): Promise<string> {
  const c = await prisma.adminMailbox.findUnique({ where: { purpose: TEAMS_PURPOSE } });
  if (!c) throw new TeamsError("Microsoft Teams ist nicht verbunden.");
  const current = decryptNullable(c.accessTokenEnc);
  if (!force && current && c.expiresAt && c.expiresAt.getTime() > Date.now()) return current;
  const refresh = decryptNullable(c.refreshTokenEnc);
  if (!refresh) throw new TeamsError("Microsoft Teams bitte neu verbinden.");
  const m = microsoft();
  try {
    const t = await postForm(m.tokenUrl, { refresh_token: refresh, client_id: m.clientId, client_secret: m.clientSecret, grant_type: "refresh_token", scope: TEAMS_SCOPE });
    await prisma.adminMailbox.update({
      where: { id: c.id },
      data: {
        accessTokenEnc: encryptNullable(t.access_token),
        ...(t.refresh_token ? { refreshTokenEnc: encryptNullable(t.refresh_token) } : {}),
        expiresAt: new Date(Date.now() + (t.expires_in ?? 3600) * 1000 - 60_000),
        status: "ok",
        lastError: null,
      },
    });
    return t.access_token!;
  } catch (err) {
    await markError(err);
    throw new TeamsError(err instanceof Error ? err.message : String(err));
  }
}

async function markError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  await prisma.adminMailbox.updateMany({ where: { purpose: TEAMS_PURPOSE }, data: { status: "error", lastError: msg.slice(0, 300) } }).catch(() => {});
}

/** Anfrage an Graph (rein, getestet): Teams-Besprechung mit Betreff und Zeit. */
export function onlineMeetingRequest(o: { subject: string; start: Date; end: Date }): { url: string; body: string } {
  return {
    url: `${GRAPH}/me/onlineMeetings`,
    body: JSON.stringify({ subject: o.subject, startDateTime: o.start.toISOString(), endDateTime: o.end.toISOString() }),
  };
}

/** Teams-Besprechung anlegen; liefert den Teilnahme-Link. Wirft bei Fehlern (Buchung bricht dann ab). */
export async function createTeamsMeeting(o: { subject: string; start: Date; end: Date }): Promise<{ id: string; joinUrl: string }> {
  const req = onlineMeetingRequest(o);
  const send = async (force: boolean) =>
    fetch(req.url, { method: "POST", headers: { Authorization: `Bearer ${await accessToken(force)}`, "Content-Type": "application/json" }, body: req.body });
  let res = await send(false);
  if (res.status === 401) res = await send(true);
  const json = (await res.json().catch(() => ({}))) as { id?: string; joinWebUrl?: string; joinUrl?: string; error?: { message?: string } };
  const joinUrl = json.joinWebUrl ?? json.joinUrl;
  if (!res.ok || !json.id || !joinUrl) {
    const err = new TeamsError(`Teams-Besprechung fehlgeschlagen (${res.status}): ${(json.error?.message ?? "").slice(0, 200)}`);
    await markError(err);
    throw err;
  }
  return { id: json.id, joinUrl };
}
