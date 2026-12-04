// Videolink beim „Termin buchen“ (Ole, 04.12.2026): Google Meet oder Microsoft Teams, Kalender bleibt Google.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { box, prismaMock } = vi.hoisted(() => {
  const box: { current: Record<string, unknown> | null } = { current: null };
  return {
    box,
    prismaMock: {
      adminMailbox: {
        findUnique: vi.fn(async () => box.current),
        update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => Object.assign(box.current ?? {}, data)),
        updateMany: vi.fn(async () => ({ count: 1 })),
        upsert: vi.fn(async () => ({})),
      },
      calendarConnection: { findUnique: vi.fn(async () => ({ provider: "google", status: "connected" })) },
    },
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/encryption", async (orig) => ({
  ...(await orig<typeof import("@/lib/encryption")>()),
  encryptNullable: (v: string | null | undefined) => (v == null ? null : `enc:${v}`),
  decryptNullable: (v: string | null | undefined) => (v == null ? null : v.replace(/^enc:/, "")),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import { gewaehlterVideoAnbieter, istTeamsLink, videoDienst, videocallLabel, videoWahl } from "@/lib/vertrieb/videolink";
import { createTeamsMeeting, isTeamsState, onlineMeetingRequest, teamsState, userFromTeamsState, vertriebVideoWahl } from "@/lib/vertrieb/teams-meeting";
import { googleEventRequest } from "@/lib/calendar/google";
import { gastBeschreibung, inviteeMailContent, teamsLinkFuer } from "@/lib/vertrieb/buchung";
import { terminArt } from "@/lib/vertrieb/termin-whatsapp";
import { TerminForm, zeigtVideoWahl } from "@/components/termin/admin-termin";

const TEAMS = "https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc%40thread.v2/0";

describe("Wahl des Videolinks", () => {
  it("nur beim Google-Kalender mit verbundenem Teams, Standard bleibt Meet", () => {
    expect(videoWahl({ kalender: "google", teamsVerbunden: true })).toEqual({ optionen: ["google", "microsoft"], standard: "google" });
    expect(videoWahl({ kalender: "google", teamsVerbunden: false })).toBeNull();
    expect(videoWahl({ kalender: "microsoft", teamsVerbunden: true })).toBeNull();
    expect(videoWahl({ kalender: null, teamsVerbunden: true })).toBeNull();
  });
  it("Formularwert wird geprüft: Unbekanntes fällt auf den Standard zurück, ohne Wahl null", () => {
    const w = videoWahl({ kalender: "google", teamsVerbunden: true });
    expect(gewaehlterVideoAnbieter("microsoft", w)).toBe("microsoft");
    expect(gewaehlterVideoAnbieter("zoom", w)).toBe("google");
    expect(gewaehlterVideoAnbieter("microsoft", null)).toBeNull();
  });
  it("Wahl für den Dialog aus Kalender und Teams-Verbindung", async () => {
    box.current = null;
    expect(await vertriebVideoWahl()).toBeNull();
    box.current = { email: "ole@firma.de", status: "ok", refreshTokenEnc: "enc:r", accessTokenEnc: null };
    expect(await vertriebVideoWahl()).toEqual({ optionen: ["google", "microsoft"], standard: "google" });
  });
  it("Teams-Link für den Termin: neu bei Wahl Teams, übernommen beim Verschieben, sonst Kalender wie bisher", async () => {
    const anlegen = vi.fn(async () => TEAMS);
    expect(await teamsLinkFuer({ mode: "video", provider: "google", video: "microsoft" }, anlegen)).toBe(TEAMS);
    expect(anlegen).toHaveBeenCalledTimes(1);
    expect(await teamsLinkFuer({ mode: "video", provider: "google", video: "google" }, anlegen)).toBeNull();
    expect(await teamsLinkFuer({ mode: "video", provider: "google", video: null }, anlegen)).toBeNull();
    expect(await teamsLinkFuer({ mode: "video", provider: "microsoft", video: "microsoft" }, anlegen)).toBeNull();
    expect(await teamsLinkFuer({ mode: "phone", provider: "google", video: "microsoft" }, anlegen)).toBeNull();
    expect(await teamsLinkFuer({ mode: "video", provider: "google", bestehend: TEAMS }, anlegen)).toBe(TEAMS);
    expect(await teamsLinkFuer({ mode: "video", provider: "google", bestehend: "https://meet.google.com/abc-defg-hij" }, anlegen)).toBeNull();
    expect(anlegen).toHaveBeenCalledTimes(1);
  });
});

describe("Google-Termin mit Teams-Link", () => {
  const ev = { start: new Date("2026-12-07T09:00:00Z"), end: new Date("2026-12-07T09:45:00Z"), summary: "Sales-Call", description: "Text", attendeeEmails: ["lead@example.de"], video: true };
  it("ohne conferenceData, Link als Ort, Einladung an alle", () => {
    const { body, qs } = googleEventRequest({ ...ev, videoUrl: TEAMS });
    expect(body.conferenceData).toBeUndefined();
    expect(body.location).toBe(TEAMS);
    expect(body.attendees).toEqual([{ email: "lead@example.de" }]);
    expect(qs).toContain("sendUpdates=all");
  });
  it("ohne fertigen Link wie bisher mit Meet", () => {
    const { body } = googleEventRequest(ev);
    expect(body.conferenceData).toMatchObject({ createRequest: { conferenceSolutionKey: { type: "hangoutsMeet" } } });
    expect(body.location).toBeUndefined();
  });
});

describe("Teams-Besprechung über Microsoft Graph", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    box.current = { id: "mb1", accessTokenEnc: "enc:tok", refreshTokenEnc: "enc:ref", expiresAt: new Date(Date.now() + 3600_000) };
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });
  it("Anfrage: POST /me/onlineMeetings mit Betreff und Zeit (UTC)", () => {
    const r = onlineMeetingRequest({ subject: "Sales-Call: Max", start: new Date("2026-12-07T09:00:00Z"), end: new Date("2026-12-07T09:45:00Z") });
    expect(r.url).toBe("https://graph.microsoft.com/v1.0/me/onlineMeetings");
    expect(JSON.parse(r.body)).toEqual({ subject: "Sales-Call: Max", startDateTime: "2026-12-07T09:00:00.000Z", endDateTime: "2026-12-07T09:45:00.000Z" });
  });
  it("liefert joinWebUrl, Token aus der Ablage", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: "m1", joinWebUrl: TEAMS }), { status: 201 }));
    const m = await createTeamsMeeting({ subject: "x", start: new Date(), end: new Date() });
    expect(m).toEqual({ id: "m1", joinUrl: TEAMS });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://graph.microsoft.com/v1.0/me/onlineMeetings");
    expect((init as RequestInit).headers).toMatchObject({ Authorization: "Bearer tok" });
  });
  it("Fehler von Graph: TeamsError, Buchung bricht ab", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { message: "Forbidden" } }), { status: 403 }));
    await expect(createTeamsMeeting({ subject: "x", start: new Date(), end: new Date() })).rejects.toMatchObject({ name: "TeamsError" });
  });
  it("state ist an den Admin gebunden und signiert", () => {
    const s = teamsState("user_1");
    expect(isTeamsState(s)).toBe(true);
    expect(userFromTeamsState(s)).toBe("user_1");
    expect(userFromTeamsState(s.replace("user_1", "user_2"))).toBeNull();
  });
});

describe("Texte an Gäste nennen den Dienst", () => {
  it("Teams, Meet oder neutral", () => {
    expect(istTeamsLink(TEAMS)).toBe(true);
    expect(istTeamsLink("https://teams.live.com/meet/123")).toBe(true);
    expect(istTeamsLink("https://evil.example/teams.microsoft.com")).toBe(false);
    expect(videoDienst("https://meet.google.com/abc-defg-hij")).toBe("Google Meet");
    expect(videocallLabel(TEAMS)).toBe("Videocall (Microsoft Teams)");
    expect(videocallLabel("https://zoom.us/j/1")).toBe("Videocall");
  });
  it("Einladung, Bestätigungsmail und WhatsApp", () => {
    const d = gastBeschreibung({ name: "Max Muster", mode: "video", videoUrl: TEAMS, phone: null, manageUrl: "https://app.example/termin/verwalten/x" });
    expect(d).toContain(`Videocall (Microsoft Teams): ${TEAMS}`);
    expect(d).not.toMatch(/[–—]/);
    const mail = inviteeMailContent("booked", { title: "Sales-Call", startAt: new Date("2026-12-07T09:00:00Z"), joinUrl: TEAMS, inviteeName: "Max Muster", manageToken: "tok" });
    expect(mail.paragraphs.join(" ")).toContain(`Den Videocall (Microsoft Teams) starten Sie über diesen Link: ${TEAMS}`);
    expect(terminArt({ type: "video", join_url: TEAMS })).toBe(`per Video (Microsoft Teams): ${TEAMS}`);
    expect(terminArt({ type: "zoom", join_url: "https://zoom.us/j/1" })).toBe("per Video: https://zoom.us/j/1");
  });
});

describe("Dialog „Termin buchen“", () => {
  const types = [
    { slug: "sales-call", title: "Sales-Call mit Ole", durationMin: 45, mode: "video" },
    { slug: "telefon", title: "Telefonat", durationMin: 15, mode: "phone" },
  ];
  const wahl = { optionen: ["google", "microsoft"] as ("google" | "microsoft")[], standard: "google" as const };
  const render = (art: string, videoWahl: typeof wahl | null) =>
    renderToStaticMarkup(
      createElement(TerminForm, {
        action: async () => ({}),
        hidden: { contactId: "c1" },
        types,
        defaultType: art,
        videoWahl,
        email: "lead@example.de",
        defaultDate: "2026-12-07",
        defaultTime: "10:00",
        submitLabel: "Termin buchen",
        forceLabel: "Trotzdem buchen",
        onDone: () => {},
      }),
    );
  it("Wahl nur bei Videoterminen mit zwei Anbietern", () => {
    expect(zeigtVideoWahl(wahl, types[0])).toBe(true);
    expect(zeigtVideoWahl(wahl, types[1])).toBe(false);
    expect(zeigtVideoWahl(null, types[0])).toBe(false);
    expect(zeigtVideoWahl({ optionen: ["google"], standard: "google" }, types[0])).toBe(false);
  });
  it("vorausgewählt ist Google Meet (Anbieter des Kalenders)", () => {
    const html = render("sales-call", wahl);
    expect(html).toContain("data-admin-termin-videolink");
    expect(html).toMatch(/<option value="google" selected="">Google Meet<\/option>/);
    expect(html).toContain("Microsoft Teams");
  });
  it("ohne Teams bzw. beim Telefonat nichts Neues", () => {
    expect(render("sales-call", null)).not.toContain("Videolink");
    expect(render("telefon", wahl)).not.toContain("Videolink");
  });
});
