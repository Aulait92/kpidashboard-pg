// Eigene Buchungsseite für Vertriebstermine (Ole, 16.11.2026): ersetzt später Calendly, läuft parallel.
//
// Architektur: Der interne Mandant „performancegrowth Vertrieb“ (VERTRIEB_CUSTOMER_ID, Plan internal)
// hält nur den Kalender: CalendarConnection (dieselbe Google/Outlook-Anbindung wie bei Kunden),
// Zeiten je Wochentag (CalendarLeadTimes) und Abwesenheiten. Freie Zeiten und der Doppelbuchungs-Check
// kommen aus der Kalender-Engine (suggestSlots, findFreeCalendar). Gebucht wird aber nicht als
// Appointment/Lead (Endkunden-Logik der Vermittler), sondern wie bei Calendly als SalesMeeting am
// Vertriebskontakt: Zuordnung über findOrCreateContact (E-Mail, Telefon, Vor- und Nachname),
// Aufgabe „Termin“, Verlauf, Stufe „Termin“, WhatsApp-Bestätigung (termin-whatsapp.ts),
// „Wie lief der Termin?“ (termin-review.ts).
//
// Später: weitere Termintypen (SalesBookingType, ?art=<slug>) und weitere Admins (calendarKeys mit
// mehreren Kalendern, findFreeCalendar nimmt den ersten freien = Round-Robin nach Reihenfolge).

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { adapterFor, findFreeCalendar, SlotBusyError, suggestSlots, type Slot } from "@/lib/calendar";
import { berlinAt, loadLeadTimes, timesForDay } from "@/lib/calendar/lead-times";
import { addDaysYmd, berlinYmd, weekdayOfYmd } from "@/lib/absence";
import { getAppUrl, sendCustomerMail, type CustomerMailOpts } from "@/lib/email";
import { sendToAdmins } from "@/lib/push";
import { reportError } from "@/lib/monitoring";
import { EMAIL_RE, normalizePhone } from "@/lib/whatsapp/phone";
import { findOrCreateContact, type Invitee } from "@/lib/vertrieb/calendly";
import { Matcher } from "@/lib/vertrieb/linkedin";
import { fmtDateTime } from "@/lib/vertrieb/dates";
import { erinnerungsFenster, vorlaufOk } from "@/lib/vertrieb/termin-erinnerungen";
import { captureFromActivity, captureFromBooking } from "@/lib/vertrieb/kontaktdaten-server";
import { anredeZeileMail as anredeZeile } from "@/lib/ansprache";
import { PROVIDER } from "@/lib/legal-texts";
import { legalUrls } from "@/lib/offers";
import { AB_TERMIN, vorabFrageTermin } from "@/lib/vertrieb/ab-tests";
import { fassung, zuteilungMerken } from "@/lib/vertrieb/ab-tests-server";
import { istTeamsLink, videocallLabel, type VideoAnbieter } from "@/lib/vertrieb/videolink";
import type { SalesBookingType } from "@/generated/prisma/client";

/** Interner Mandant, an dem der Vertriebskalender hängt (Migration 20261118705300). */
export const VERTRIEB_CUSTOMER_ID = "cust_pg_vertrieb";
export const DEFAULT_BOOKING_TYPE = "meta-leads-call";
export const DECISION_BOOKING_TYPE = "entscheidung";
/** Sales-Call nach dem kurzen Telefonat (Setter): nur Ole bucht ihn im Vertriebskontakt (Ole, 19.11.2026). */
export const SALES_CALL_BOOKING_TYPE = "sales-call";

/** Vorbereitungsvideo auf der Danke-Seite: YouTube (Ole, 20.11.2026; neues Video 01.12.2026), eingebettet über youtube-nocookie.com. */
export const PREPARATION_YOUTUBE_ID = "TdW6XWFku4w";
/** Frühere Datei (nicht mehr auf der Danke-Seite). */
export const PREPARATION_VIDEO_URL = process.env.SALES_PREPARATION_VIDEO_URL?.trim() || "/praesentation/vertrieb/assistent.mp4";
/** „Demo ansehen“ auf der Danke-Seite: jetzt die Präsentations-Demo, später die Software-Demo. */
export const DEMO_URL = process.env.SALES_DEMO_URL?.trim() || "/demo";

/** Sichtbare Adresse der Buchungsseite (Lovable-Webseite bettet /termin ein). */
export function publicSalesBookingUrl(): string {
  return (process.env.PUBLIC_SALES_BOOKING_URL ?? "").trim() || "https://performancegrowth.de/termin";
}

/** App-Adresse für Links mit Token (Termin verwalten). Lokal ohne APP_URL: Produktionsadresse. */
export function salesAppUrl(path: string): string {
  let base = "https://app.performancegrowth.de";
  try {
    base = getAppUrl();
  } catch {
    /* Rückfall */
  }
  return `${base.replace(/\/$/, "")}${path}`;
}

export const manageLink = (token: string) => salesAppUrl(`/termin/verwalten/${token}`);
export const thanksLink = (token: string) => salesAppUrl(`/termin/danke/${token}`);

/** Kurzbeschreibung eines Termintyps im Admin (Buchungsseite). Nicht online buchbar = nur im Vertriebskontakt. */
export function bookingTypeHint(t: { slug: string; active: boolean }): string {
  if (!t.active) return "Nicht online buchbar, Sie buchen ihn im Vertriebskontakt";
  if (t.slug === DEFAULT_BOOKING_TYPE) return "Erster Kontakt, auf der Webseite buchbar";
  return "Folgetermin nach dem Angebot, persönlicher Link im Vertriebskontakt";
}

/** Pfad der Buchungsseite eines Termintyps in der App (Standardtyp: /termin). */
export const bookingPath = (slug: string) => (slug === DEFAULT_BOOKING_TYPE ? "/termin" : `/termin/${slug}`);

// ─── Persönlicher Link für bekannte Kontakte (signiert, ohne Daten in der URL) ───
const secret = () => process.env.AUTH_SECRET ?? "dev-secret";
const contactSig = (v: string) => createHmac("sha256", secret()).update(`termin-kontakt:${v}`).digest("base64url").slice(0, 22);
const LINK_DAYS = 90;

/** Token „<Kontakt-ID>.<Ablauf in Tagen seit 1970, base36>.<Signatur>“, 90 Tage gültig. */
export function signContactToken(contactId: string, now = new Date()): string {
  const exp = (Math.floor(now.getTime() / 86_400_000) + LINK_DAYS).toString(36);
  return `${contactId}.${exp}.${contactSig(`${contactId}.${exp}`)}`;
}

/** Kontakt-ID aus einem gültigen, nicht abgelaufenen Token, sonst null. */
export function verifyContactToken(token: string | null | undefined, now = new Date()): string | null {
  const m = /^([A-Za-z0-9_-]{1,64})\.([0-9a-z]{1,8})\.([A-Za-z0-9_-]{22})$/.exec(String(token ?? ""));
  if (!m) return null;
  const expected = Buffer.from(contactSig(`${m[1]}.${m[2]}`));
  const given = Buffer.from(m[3]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (parseInt(m[2], 36) < Math.floor(now.getTime() / 86_400_000)) return null;
  return m[1];
}

/** Persönlicher Link zum Entscheidungs-Call, nur wenn der Termintyp online buchbar ist. */
export async function decisionBookingLink(contactId: string): Promise<string | null> {
  const t = await prisma.salesBookingType.findUnique({ where: { slug: DECISION_BOOKING_TYPE } });
  return t && (await bookingReady(t)) ? personalBookingLink(DECISION_BOOKING_TYPE, contactId) : null;
}

/** Persönlicher Buchungslink (z. B. Entscheidungs-Call aus Angebot und Vertriebskontakt). */
export const personalBookingLink = (slug: string, contactId: string) => salesAppUrl(`${bookingPath(slug)}?k=${signContactToken(contactId)}`);

/**
 * Slug, wenn eine Adresse auf unsere eigene Vertriebs-Buchungsseite zeigt (performancegrowth.de/termin oder
 * app…/termin[/<art>]), sonst null (z. B. Calendly).
 */
export function eigeneBuchungsArt(url: string | null | undefined): string | null {
  let u: URL;
  try {
    u = new URL(String(url ?? "").trim());
  } catch {
    return null;
  }
  const origins = new Set<string>();
  for (const x of [publicSalesBookingUrl(), salesAppUrl("/")]) {
    try {
      origins.add(new URL(x).origin);
    } catch {
      /* ungültig */
    }
  }
  if (!origins.has(u.origin)) return null;
  const m = /^\/termin(?:\/([a-z0-9-]{1,60}))?\/?$/.exec(u.pathname);
  if (!m || m[1] === "danke" || m[1] === "verwalten") return null;
  return m[1] ?? DEFAULT_BOOKING_TYPE;
}

/**
 * Buchungslink für einen bekannten Vertriebskontakt (Später-Follow-ups, Calendly ablösen, Ole 17.11.2026): zeigt die
 * eingestellte Adresse auf unsere eigene Buchungsseite und ist der Termintyp online buchbar, wird daraus der persönliche
 * Link (Buchung hängt direkt am Kontakt, Formular vorausgefüllt). Fremde Links (Calendly) bleiben unverändert.
 */
export async function vertriebsLinkFuerKontakt(url: string | null | undefined, contactId: string): Promise<string | null> {
  const raw = String(url ?? "").trim() || null;
  const slug = eigeneBuchungsArt(raw);
  if (!raw || !slug) return raw;
  const t = await loadBookingType(slug).catch(() => null);
  return t && (await bookingReady(t).catch(() => false)) ? personalBookingLink(slug, contactId) : raw;
}

/** iframe-Code für die Lovable-Seite performancegrowth.de/termin (Höhe per postMessage). */
export function embedSnippet(): string {
  const src = salesAppUrl("/termin?einbetten=1");
  const origin = new URL(src).origin;
  return `<iframe id="pg-termin" src="${src}" title="Termin buchen" style="width:100%;border:0;min-height:640px" loading="lazy"></iframe>
<script>
  window.addEventListener("message", function (e) {
    if (e.origin !== "${origin}" || !e.data) return;
    var f = document.getElementById("pg-termin");
    if (e.data.type === "pg-termin-hoehe") f.style.height = e.data.hoehe + "px";
    if (e.data.type === "pg-termin-gebucht") f.scrollIntoView({ behavior: "smooth", block: "start" });
  });
</script>`;
}

export const TERMIN_CONSENT_TEXT =
  "Ich bin einverstanden, dass performancegrowth meine Angaben speichert, um den Termin mit mir durchzuführen und mich dazu per E-Mail, Telefon oder WhatsApp zu kontaktieren. Die Einwilligung kann ich jederzeit widerrufen.";

export const ROLLEN = [
  { key: "vertreter", label: "Vertreter" },
  { key: "makler", label: "Makler" },
] as const;
export type Rolle = (typeof ROLLEN)[number]["key"];

/** Wählbare Puffer und Vorläufe in der Einstellung (Minuten). */
/** Sparten zur Auswahl auf der Buchungsseite, wie „Welche Lead-Arten liefern wir“ auf der Webseite (Ole, 18.11.2026). */
export const VERTRIEB_INTERESSEN = [
  "PKV-Optimierung",
  "Sterbegeld",
  "Kindersparplan",
  "Azubi-Leads mit Förderberechtigung",
  "Privathaftpflicht",
  "Hausrat",
  "Rechtsschutz",
  "Unfall",
  "Weitere Sachversicherungen",
  "Katze",
  "Hund",
  "Pferd",
] as const;

export const BUFFER_CHOICES = [0, 10, 15, 30] as const;
export const NOTICE_CHOICES = [60, 120, 240, 720, 1440, 2880] as const;
export const DURATION_CHOICES = [15, 30, 45, 60] as const;
/** Buchungsfenster: öffentlich buchbar in den nächsten N Tagen ab heute (heute zählt mit). */
export const WINDOW_CHOICES = [3, 5, 7, 10, 14, 21, 30] as const;

const TZ = "Europe/Berlin";
const MIN = 60_000;

export async function loadBookingType(slug?: string | null): Promise<SalesBookingType | null> {
  const s = slug?.trim() || DEFAULT_BOOKING_TYPE;
  return prisma.salesBookingType.findUnique({ where: { slug: s } });
}

/** Kalender des Termintyps (ohne Eintrag: Vertriebskalender). */
export const typeKeys = (t: Pick<SalesBookingType, "calendarKeys">): string[] => (t.calendarKeys.length ? t.calendarKeys : [VERTRIEB_CUSTOMER_ID]);

/** Ist mindestens ein Kalender des Termintyps verbunden? */
export async function bookingReady(t: SalesBookingType): Promise<boolean> {
  if (!t.active) return false;
  return calendarReady(t);
}

/**
 * Kalender des Termintyps verbunden? (Admins buchen auch Typen, die nicht online buchbar sind.) Reicht zum Verschieben eines schon gebuchten Termins (Ole, 23.11.2026): Ein nicht
 * öffentlich buchbarer Typ (z. B. Entscheidungs-Call, nur per persönlichem Link bzw. vom Admin gebucht) muss sich
 * trotzdem verschieben lassen; vorher zeigte die Seite Zeiten und meldete beim Bestätigen „Etwas ist schiefgelaufen“.
 */
export async function calendarReady(t: SalesBookingType): Promise<boolean> {
  const conn = await prisma.calendarConnection.findUnique({ where: { customerId: typeKeys(t)[0] }, select: { status: true } });
  return conn?.status === "connected";
}

/** Gebuchte eigene Termine im Zeitraum (mit Puffer) als belegt, falls der Kalender sie noch nicht zeigt. */
async function ownBusy(keys: string[], from: Date, to: Date, excludeId?: string) {
  return prisma.salesMeeting.findMany({
    where: { status: "GEPLANT", calendarKey: { in: keys }, startAt: { lt: to }, endAt: { gt: from }, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { startAt: true, endAt: true },
  });
}

/** Letzter öffentlich buchbarer Tag (Berliner Datum): heute plus N − 1 Tage, rollierend. */
export const windowLastYmd = (t: Pick<SalesBookingType, "bookingWindowDays">, now = new Date()) =>
  addDaysYmd(berlinYmd(now), Math.max(1, t.bookingWindowDays) - 1);

/** Liegt der Start im öffentlichen Buchungsfenster des Termintyps? (Admins buchen ohne Grenze.) */
export const inBookingWindow = (t: Pick<SalesBookingType, "bookingWindowDays">, start: Date, now = new Date()) => berlinYmd(start) <= windowLastYmd(t, now);

/** Freie Zeiten des Termintyps (Berliner Zeit, Puffer, Vorlauf und Buchungsfenster berücksichtigt). */
export async function availableSlots(t: SalesBookingType, now = new Date()): Promise<Slot[]> {
  const keys = typeKeys(t);
  const found = await suggestSlots(VERTRIEB_CUSTOMER_ID, t.durationMin, 400, "lead", Math.max(1, t.bookingWindowDays), null, null, {
    keys,
    bufferMin: t.bufferMin,
    noticeMin: t.noticeMin,
  });
  // Die Suche verlängert sich bei Abwesenheiten: hier hart auf das Fenster begrenzen.
  const last = windowLastYmd(t, now);
  const slots = found.filter((s) => berlinYmd(new Date(s.start)) <= last);
  if (!slots.length) return slots;
  const buf = t.bufferMin * MIN;
  const own = await ownBusy(keys, new Date(slots[0].start), new Date(new Date(slots[slots.length - 1].end).getTime() + buf));
  return slots.filter((s) => {
    const a = new Date(s.start).getTime() - buf;
    const b = new Date(s.end).getTime() + buf;
    return !own.some((m) => m.startAt.getTime() < b && (m.endAt?.getTime() ?? m.startAt.getTime()) > a);
  });
}

/** Passt der Startzeitpunkt zu den Zeiten je Wochentag, zum Vorlauf und zum Buchungszeitraum? */
export async function isBookableStart(t: SalesBookingType, start: Date, now = new Date()): Promise<boolean> {
  if (Number.isNaN(start.getTime())) return false;
  if (start.getTime() < now.getTime() + Math.max(60, t.noticeMin) * MIN) return false;
  if (!inBookingWindow(t, start, now)) return false;
  const ymd = berlinYmd(start);
  const hhmm = new Intl.DateTimeFormat("de-DE", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(start);
  if (berlinAt(ymd, hhmm).getTime() !== start.getTime()) return false;
  const lt = await loadLeadTimes(typeKeys(t)[0]);
  return timesForDay({ ...lt, durationMin: t.durationMin }, weekdayOfYmd(ymd)).includes(hhmm);
}

// ─── Eingaben ───────────────────────────────────────────────────────────

export type BookingInput = {
  name: string;
  email: string;
  /** Ziffern international ohne „+“ (normalizePhone) */
  phone: string;
  /** Agentur oder Firma; leer, wenn nicht angegeben (öffentliche Buchung: freiwillig) */
  company: string;
  /** null: unbekannt (vom Team gebucht) */
  role: Rolle | null;
  /** Gewählte Sparte; leer, wenn nicht angegeben (freiwillig) */
  interest: string;
  message: string | null;
  /** Weitere Gäste der Kalendereinladung (nur vom Team gebucht, Ole, 20.11.2026) */
  weitereGaeste?: string[];
};

/**
 * Feld „Einladung an“ (Admin): eine oder mehrere Adressen, getrennt durch Komma, Semikolon oder Leerzeichen.
 * Erste Adresse = Hauptgast (Bestätigung, Erinnerungen), die übrigen bekommen die Kalendereinladung. null bei ungültiger Adresse.
 */
export function einladungsAdressen(raw: string): { email: string; weitere: string[] } | null {
  const alle = [...new Set(raw.split(/[;,\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (!alle.length || alle.some((e) => !EMAIL_RE.test(e))) return null;
  return { email: alle[0], weitere: alle.slice(1, 10) };
}

/** Pflichtangaben der öffentlichen Buchung. Agentur/Firma und Interesse sind freiwillig (Ole, 20.12.2026). */
export type InputError = "name" | "email" | "phone" | "role" | "consent";

export function parseBookingInput(fd: FormData): { ok: true; input: BookingInput } | { ok: false; error: InputError } {
  const str = (k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
  const name = str("name", 80);
  const email = str("email", 120).toLowerCase();
  const phone = normalizePhone(str("phone", 40));
  const company = str("company", 120);
  const role = str("role", 20);
  const interest = str("interest", 80);
  const message = str("message", 1000) || null;
  if (name.length < 2) return { ok: false, error: "name" };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "email" };
  if (!phone) return { ok: false, error: "phone" };
  if (!ROLLEN.some((r) => r.key === role)) return { ok: false, error: "role" };
  if (fd.get("consent") !== "on") return { ok: false, error: "consent" };
  return { ok: true, input: { name, email, phone, company, role: role as Rolle, interest, message } };
}

/** „Name (Firma)“, ohne Klammern, wenn keine Firma angegeben ist. */
const nameMitFirma = (i: BookingInput) => (i.company ? `${i.name} (${i.company})` : i.name);

const roleLabel = (r: Rolle) => ROLLEN.find((x) => x.key === r)?.label ?? r;

function answersOf(i: BookingInput): string {
  return [
    i.company ? `Agentur/Firma: ${i.company}` : null,
    i.phone ? `Telefon: +${i.phone}` : null,
    i.role ? `Vertreter oder Makler: ${roleLabel(i.role)}` : null,
    i.interest ? `Interesse: ${i.interest}` : null,
    i.message ? `Nachricht: ${i.message}` : null,
    i.weitereGaeste?.length ? `Weitere Gäste: ${i.weitereGaeste.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

// ─── Buchen ─────────────────────────────────────────────────────────────

export type BookResult =
  | { ok: true; meetingId: string; manageToken: string; startAt: Date; joinUrl: string | null; duplicate?: boolean }
  | { ok: false; error: "unavailable" | "slot" | "taken" | "error" };

type Created = { meetingId: string; manageToken: string; joinUrl: string | null; calendarKey: string };

/**
 * Slot sperren (DB-Lock je Kalender, eigene Termine prüfen), Kalendertermin anlegen, SalesMeeting speichern.
 * Zwei gleichzeitige Buchungen derselben Zeit: die zweite bekommt „taken“.
 */
async function reserveAndCreate(opts: {
  type: SalesBookingType;
  contactId: string;
  start: Date;
  input: BookingInput;
  consentAt: Date | null;
  rescheduledFromId?: string | null;
  /** Vom Team (Admin) gebucht: erster Kalender des Typs, keine Belegt-Prüfung (Überschneidungen wurden vorher angezeigt). */
  admin?: boolean;
  /** Gewählter Videolink (Dialog „Termin buchen“): „microsoft“ beim Google-Kalender = Teams-Besprechung statt Meet. */
  video?: VideoAnbieter | null;
  /** Bestehender Teams-Link (Verschieben): bleibt gültig und wird übernommen. */
  teamsJoinUrl?: string | null;
}): Promise<Created> {
  const { type: t, start } = opts;
  const end = new Date(start.getTime() + t.durationMin * MIN);
  const keys = typeKeys(t);
  // 1) Kalender: erster freier (mit Puffer), wirft SlotBusyError
  const { key, adapter } = opts.admin
    ? { key: keys[0], adapter: await adapterFor(keys[0]) }
    : await findFreeCalendar(VERTRIEB_CUSTOMER_ID, keys, start, end, { bufferMin: t.bufferMin });
  const buf = t.bufferMin * MIN;
  const manageToken = randomBytes(18).toString("base64url");
  const phone = opts.input.phone ? `+${opts.input.phone}` : null;
  // 2) Eigene Termine unter Sperre prüfen und den Termin sofort belegen
  const meetingId = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sales-booking:${key}`}))`;
    const clash = opts.admin
      ? null
      : await tx.salesMeeting.findFirst({
      where: {
        status: "GEPLANT",
        calendarKey: key,
        startAt: { lt: new Date(end.getTime() + buf) },
        endAt: { gt: new Date(start.getTime() - buf) },
        ...(opts.rescheduledFromId ? { id: { not: opts.rescheduledFromId } } : {}),
      },
      select: { id: true },
    });
    if (clash) throw new SlotBusyError();
    const m = await tx.salesMeeting.create({
      data: {
        contactId: opts.contactId,
        title: t.title,
        startAt: start,
        endAt: end,
        location: t.mode === "video" ? "Videocall" : "Telefon",
        status: "GEPLANT",
        answers: answersOf(opts.input),
        utmSource: opts.admin ? "admin" : "buchungsseite",
        inviteeName: opts.input.name,
        inviteeEmail: opts.input.email,
        inviteePhone: phone,
        bookingTypeId: t.id,
        manageToken,
        calendarKey: key,
        consentAt: opts.consentAt,
        consentText: opts.consentAt ? TERMIN_CONSENT_TEXT : null,
        rescheduledFromId: opts.rescheduledFromId ?? null,
      },
      select: { id: true },
    });
    return m.id;
  });
  // 3) Kalendertermin mit Einladung an den Interessenten (Meet/Teams-Link entsteht dort). Teams zum Google-Kalender
  //    (Ole, 04.12.2026): Teams-Besprechung über Graph, der Google-Termin trägt nur deren Link (lib/vertrieb/teams-meeting.ts).
  try {
    const teamsUrl = await teamsLinkFuer({ mode: t.mode, provider: adapter.provider, video: opts.video, bestehend: opts.teamsJoinUrl }, () =>
      import("@/lib/vertrieb/teams-meeting").then(async ({ createTeamsMeeting }) =>
        (await createTeamsMeeting({ subject: `${t.title}: ${nameMitFirma(opts.input)}`, start, end })).joinUrl,
      ),
    );
    const event = await adapter.createEvent({
      start,
      end,
      summary: `${t.title}: ${nameMitFirma(opts.input)}`,
      // Die Beschreibung sehen die Gäste (Ole, 18.11.2026): nur Begrüßung, Link bzw. Telefon und Verschieben/Absagen.
      // Interna (CRM-Link, Antworten, „vom Team eingetragen“) stehen im CRM, Push und Terminübersicht.
      description: gastBeschreibung({ name: opts.input.name, mode: t.mode, videoUrl: teamsUrl ?? t.videoUrl, phone, manageUrl: manageLink(manageToken) }),
      attendeeEmails: [opts.input.email, ...(opts.input.weitereGaeste ?? [])],
      video: t.mode === "video",
      videoUrl: teamsUrl,
      location: t.mode === "phone" && phone ? `Telefon: ${phone}` : null,
    });
    const joinUrl = t.mode === "video" ? event.videoUrl ?? t.videoUrl ?? null : null;
    await prisma.salesMeeting.update({ where: { id: meetingId }, data: { calendarEventId: event.eventId, joinUrl } });
    return { meetingId, manageToken, joinUrl, calendarKey: key };
  } catch (err) {
    await prisma.salesMeeting.delete({ where: { id: meetingId } }).catch(() => {});
    throw err;
  }
}

/**
 * Teams-Link für einen Termin im Google-Kalender: bestehender Teams-Link beim Verschieben, sonst neue Besprechung,
 * wenn Teams gewählt ist. null = Kalender wie bisher (Meet bzw. Outlook mit eigenem Teams-Link, Telefon).
 */
export async function teamsLinkFuer(
  o: { mode: string; provider: string; video?: VideoAnbieter | null; bestehend?: string | null },
  anlegen: () => Promise<string>,
): Promise<string | null> {
  if (o.mode !== "video" || o.provider !== "google") return null;
  if (istTeamsLink(o.bestehend)) return o.bestehend!;
  return o.video === "microsoft" ? anlegen() : null;
}

/** Beschreibung der Kalendereinladung für den Gast: ohne interne Angaben, ohne Gedankenstriche. */
export function gastBeschreibung(o: { name: string; mode: string; videoUrl: string | null; phone: string | null; manageUrl: string }): string {
  return [
    anredeZeile("sie", { fullName: o.name }),
    "",
    "ich freue mich auf unser Gespräch.",
    o.mode === "video" && o.videoUrl ? `${videocallLabel(o.videoUrl)}: ${o.videoUrl}` : null,
    o.mode === "phone" ? (o.phone ? `Ich rufe Sie zur vereinbarten Zeit unter ${o.phone} an.` : "Ich rufe Sie zur vereinbarten Zeit an.") : null,
    "",
    `Verschieben oder absagen: ${o.manageUrl}`,
    "",
    "Viele Grüße",
    `${PROVIDER.manager}, ${PROVIDER.brand}`,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

/** Termin-Aufgabe, Verlauf, Stufe „Termin“ (wie recordBooking in calendly.ts). */
async function recordCrm(contactId: string, meetingId: string, t: SalesBookingType, startAt: Date, joinUrl: string | null, note: string, outcome: string) {
  const task = await prisma.salesTask.create({
    data: { contactId, title: `Termin: ${t.title}`, type: "TERMIN", dueAt: startAt, note: [joinUrl ? `Link: ${joinUrl}` : null, note].filter(Boolean).join("\n") || null },
  });
  await prisma.salesMeeting.update({ where: { id: meetingId }, data: { taskId: task.id } });
  const activity = await prisma.salesActivity.create({ data: { contactId, type: "TERMIN", outcome, note } });
  await captureFromActivity(contactId, activity);
  const c = await prisma.salesContact.findUniqueOrThrow({ where: { id: contactId }, select: { stage: true } });
  if (c.stage !== "GEWONNEN" && c.stage !== "TERMIN") {
    await prisma.salesContact.update({ where: { id: contactId }, data: { stage: "TERMIN", lossReason: null } });
  }
  await import("@/lib/vertrieb/followup").then((m) => m.stopFollowup(contactId, "Termin gebucht")).catch(() => {});
}

const when = (d: Date) =>
  `${new Intl.DateTimeFormat("de-DE", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(d)} Uhr`;
const timeOf = (d: Date) => new Intl.DateTimeFormat("de-DE", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(d);
const whenShort = (d: Date) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: TZ, weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);

async function pushOle(title: string, body: string, contactId: string, tag: string) {
  await sendToAdmins({ title, body, url: `/admin/neu/vertrieb/kontakte/${contactId}`, tag }).catch((e) => reportError(e, "vertrieb-buchung-push"));
}

// ─── E-Mail an uns (Ole, 19.11.2026): jede Buchung, Verschiebung und Absage über /termin auch per Mail ──

export type TeamMailKind = "booked" | "rescheduled" | "cancelled";

/** Inhalt der Mail an uns (rein, für Tests). */
export function teamMailContent(
  kind: TeamMailKind,
  m: { title: string; startAt: Date; previousStartAt?: Date | null; name: string; email?: string | null; joinUrl?: string | null; answers?: string | null; reason?: string | null },
) {
  const w = when(m.startAt);
  const head =
    kind === "booked"
      ? { subject: `Neuer Termin: ${m.name}, ${whenShort(m.startAt)} Uhr`, line: `${m.name} hat einen ${m.title} gebucht: ${w}.` }
      : kind === "rescheduled"
        ? {
            subject: `Termin verschoben: ${m.name}, neu ${whenShort(m.startAt)} Uhr`,
            line: `${m.name} hat den ${m.title} verschoben. Neu: ${w}${m.previousStartAt ? ` (war ${when(m.previousStartAt)})` : ""}.`,
          }
        : { subject: `Termin abgesagt: ${m.name}, ${whenShort(m.startAt)} Uhr`, line: `${m.name} hat den ${m.title} am ${w} abgesagt.` };
  const list = [
    m.email ? `E-Mail: ${m.email}` : null,
    ...(m.answers ?? "").split("\n").map((l) => l.trim()),
    kind !== "cancelled" && m.joinUrl ? `${videocallLabel(m.joinUrl)}: ${m.joinUrl}` : null,
    kind === "cancelled" ? `Grund: ${m.reason?.trim() || "keiner angegeben"}` : null,
  ].filter((l): l is string => !!l);
  return { subject: head.subject, paragraphs: [head.line], list };
}

async function mailOle(kind: TeamMailKind, contactId: string, m: Parameters<typeof teamMailContent>[1]) {
  try {
    const c = teamMailContent(kind, m);
    let button: { label: string; url: string } | undefined;
    try {
      button = { label: "Kontakt öffnen", url: `${getAppUrl()}/admin/neu/vertrieb/kontakte/${contactId}` };
    } catch {
      button = undefined; // ohne APP_URL (z. B. Tests) Mail ohne Knopf
    }
    const res = await sendCustomerMail({
      to: process.env.ADMIN_EMAIL?.trim() || PROVIDER.email,
      subject: c.subject,
      greeting: "Hallo,",
      paragraphs: c.paragraphs,
      list: c.list,
      button,
      signature: PROVIDER.brand,
      replyTo: m.email ?? null,
    });
    if (!res.ok) console.warn(`[vertrieb-buchung team-mail] ${kind} ${contactId}: ${res.error}`);
  } catch (err) {
    reportError(err, "vertrieb-buchung-team-mail", { contact: contactId, kind });
  }
}

/** Öffentliche Buchung: Kontakt zuordnen bzw. anlegen, Termin anlegen, CRM, Push, E-Mail, WhatsApp. */
export async function bookSalesMeeting(opts: {
  type: SalesBookingType;
  start: Date;
  input: BookingInput;
  /** Bekannter Kontakt aus einem geprüften persönlichen Link (verifyContactToken): keine Zuordnung, keine Dublette */
  knownContactId?: string | null;
  now?: Date;
}): Promise<BookResult> {
  const { type: t, input } = opts;
  const now = opts.now ?? new Date();
  if (!(await bookingReady(t))) return { ok: false, error: "unavailable" };
  if (!(await isBookableStart(t, opts.start, now))) return { ok: false, error: "slot" };

  const invitee: Invitee = {
    uri: `buchungsseite:${randomBytes(6).toString("hex")}`,
    email: input.email,
    name: input.name,
    text_reminder_number: `+${input.phone}`,
    questions_and_answers: [
      ...(input.company ? [{ question: "Agentur/Firma", answer: input.company }] : []),
      { question: "Telefon", answer: `+${input.phone}` },
    ],
  };
  const known = opts.knownContactId
    ? await prisma.salesContact.findUnique({ where: { id: opts.knownContactId }, select: { id: true } })
    : null;
  const { id: contactId, created } = known ? { id: known.id, created: false } : await findOrCreateContact(invitee, await Matcher.load());

  // Pro Kontakt ein offener Termin dieses Typs: bestehenden zeigen statt doppelt buchen
  const open = await prisma.salesMeeting.findFirst({
    where: { contactId, bookingTypeId: t.id, status: "GEPLANT", startAt: { gt: now }, manageToken: { not: null } },
    select: { id: true, manageToken: true, startAt: true, joinUrl: true },
  });
  if (open) return { ok: true, meetingId: open.id, manageToken: open.manageToken!, startAt: open.startAt, joinUrl: open.joinUrl, duplicate: true };

  let res: Created;
  try {
    res = await reserveAndCreate({ type: t, contactId, start: opts.start, input, consentAt: now });
  } catch (err) {
    if (err instanceof SlotBusyError) return { ok: false, error: "taken" };
    reportError(err, "vertrieb-buchung");
    return { ok: false, error: "error" };
  }

  // Kontakt ergänzen (nichts überschreiben)
  const c = await prisma.salesContact.findUnique({ where: { id: contactId }, select: { insurer: true, firstName: true, lastName: true } });
  const [first, ...rest] = input.name.split(/\s+/);
  await prisma.salesContact
    .update({
      where: { id: contactId },
      data: {
        ...(!c?.insurer && input.role === "makler" ? { insurer: "Makler" } : {}),
        ...(!c?.firstName && first ? { firstName: first } : {}),
        ...(!c?.lastName && rest.length ? { lastName: rest.join(" ") } : {}),
        ...(created ? { description: "Über die eigene Buchungsseite (/termin) angelegt", customerSource: "INBOUND" } : {}),
      },
    })
    .catch(() => {});
  // E-Mail und Telefon aus der Buchung: fehlt die Hauptnummer, wird sie gesetzt; abweichende Werte kommen als weitere Angabe dazu
  await captureFromBooking(contactId, { email: input.email, phone: `+${input.phone}`, source: "BUCHUNG", at: now }).catch((e) => reportError(e, "kontaktdaten-buchung"));

  const note = [created ? "Neuer Kontakt aus der Buchungsseite" : null, `Gebucht von ${input.name} (${input.email})`, answersOf(input)].filter(Boolean).join("\n");
  await recordCrm(contactId, res.meetingId, t, opts.start, res.joinUrl, note, `Termin über die Buchungsseite gebucht: ${t.title} am ${fmtDateTime(opts.start)}`).catch((e) =>
    reportError(e, "vertrieb-buchung-crm"),
  );
  await pushOle(`📅 Neue ${t.title}: ${input.name}`, [`${whenShort(opts.start)} Uhr`, input.company].filter(Boolean).join(" · "), contactId, `sales-booking:${res.meetingId}`);
  await sendInviteeMail(res.meetingId, "booked");
  await mailOle("booked", contactId, { title: t.title, startAt: opts.start, name: input.name, email: input.email, joinUrl: res.joinUrl, answers: answersOf(input) });
  const { sendTerminConfirmation } = await import("@/lib/vertrieb/termin-whatsapp");
  await sendTerminConfirmation(
    res.meetingId,
    { text_reminder_number: `+${input.phone}`, name: input.name, reschedule_url: manageLink(res.manageToken) },
    res.joinUrl ? { type: "video", join_url: res.joinUrl } : { type: t.mode === "video" ? "video" : "outbound_call" },
  );
  return { ok: true, meetingId: res.meetingId, manageToken: res.manageToken, startAt: opts.start, joinUrl: res.joinUrl };
}

// ─── Verwalten: verschieben, absagen ────────────────────────────────────

export async function meetingByToken(token: string) {
  if (!token || token.length < 16) return null;
  return prisma.salesMeeting.findUnique({
    where: { manageToken: token },
    include: { bookingType: true, contact: { select: { id: true, name: true } } },
  });
}

export const isOpenMeeting = (m: { status: string; startAt: Date }, now = new Date()) => m.status === "GEPLANT" && m.startAt.getTime() > now.getTime();

async function deleteCalendarEvent(m: { calendarKey: string | null; calendarEventId: string | null }) {
  if (!m.calendarKey || !m.calendarEventId) return;
  try {
    await (await adapterFor(m.calendarKey)).deleteEvent(m.calendarEventId);
  } catch (err) {
    reportError(err, "vertrieb-buchung-kalender-loeschen");
  }
}

export type ChangeResult = { ok: true; token: string } | { ok: false; error: "not_found" | "closed" | "slot" | "taken" | "unavailable" | "error" };

/** Absagen per Link (oder vom Team). Termin im Kalender löschen, CRM nachziehen, Mail und Push. */
export async function cancelSalesMeeting(token: string, opts: { reason?: string | null; by?: "invitee" | "team" } = {}): Promise<ChangeResult> {
  const m = await meetingByToken(token);
  if (!m) return { ok: false, error: "not_found" };
  if (!isOpenMeeting(m)) return { ok: false, error: "closed" };
  const reason = opts.reason?.trim().slice(0, 500) || null;
  const n = await prisma.salesMeeting.updateMany({
    where: { id: m.id, status: "GEPLANT" },
    data: { status: "ABGESAGT", cancelReason: reason, canceledBy: opts.by ?? "invitee" },
  });
  if (!n.count) return { ok: false, error: "closed" };
  await deleteCalendarEvent(m);
  if (m.taskId) await prisma.salesTask.deleteMany({ where: { id: m.taskId, doneAt: null } });
  await prisma.salesActivity.create({
    data: { contactId: m.contactId, type: "TERMIN", outcome: `Termin abgesagt: ${m.title} am ${fmtDateTime(m.startAt)}`, note: reason ? `Grund: ${reason}` : null },
  });
  await prisma.salesTask.create({
    data: { contactId: m.contactId, title: "Neuen Termin vereinbaren (Absage über die Buchungsseite)", type: "ANRUF", dueAt: new Date(), note: reason ? `Grund der Absage: ${reason}` : null },
  });
  await pushOle(`❌ ${m.title} abgesagt: ${m.inviteeName ?? m.contact.name}`, `${whenShort(m.startAt)} Uhr${reason ? ` · ${reason.slice(0, 80)}` : ""}`, m.contactId, `sales-booking-cancel:${m.id}`);
  await sendInviteeMail(m.id, "cancelled");
  if (opts.by !== "team")
    await mailOle("cancelled", m.contactId, { title: m.title, startAt: m.startAt, name: m.inviteeName ?? m.contact.name, email: m.inviteeEmail, answers: m.answers, reason });
  return { ok: true, token };
}

/** Verschieben per Link: zuerst neuen Termin anlegen (Slot-Prüfung), dann den alten absagen. */
export async function rescheduleSalesMeeting(token: string, start: Date, now = new Date()): Promise<ChangeResult> {
  const m = await meetingByToken(token);
  if (!m) return { ok: false, error: "not_found" };
  if (!isOpenMeeting(m, now)) return { ok: false, error: "closed" };
  const t = m.bookingType ?? (await loadBookingType(null));
  if (!t || !(await calendarReady(t))) return { ok: false, error: "unavailable" };
  if (!(await isBookableStart(t, start, now))) return { ok: false, error: "slot" };
  return moveMeeting(m, t, start, false);
}

type MovableMeeting = NonNullable<Awaited<ReturnType<typeof meetingByToken>>>;

/** Neuen Termin anlegen, alten als verschoben markieren und aus dem Kalender löschen, CRM, Mail. */
async function moveMeeting(m: MovableMeeting, t: SalesBookingType, start: Date, admin: boolean): Promise<ChangeResult> {
  const input = inputFromMeeting(m);
  let res: Created;
  try {
    res = await reserveAndCreate({ type: t, contactId: m.contactId, start, input, consentAt: m.consentAt, rescheduledFromId: m.id, admin, teamsJoinUrl: m.joinUrl });
  } catch (err) {
    if (err instanceof SlotBusyError) return { ok: false, error: "taken" };
    reportError(err, "vertrieb-buchung-verschieben");
    return { ok: false, error: "error" };
  }
  await prisma.salesMeeting.update({ where: { id: m.id }, data: { status: "VERSCHOBEN", canceledBy: admin ? "team" : "invitee" } });
  await deleteCalendarEvent(m);
  if (m.taskId) await prisma.salesTask.deleteMany({ where: { id: m.taskId, doneAt: null } });
  await recordCrm(m.contactId, res.meetingId, t, start, res.joinUrl, m.answers ?? "", `Termin verschoben: ${t.title} auf ${fmtDateTime(start)} (war ${fmtDateTime(m.startAt)})`).catch((e) =>
    reportError(e, "vertrieb-buchung-crm"),
  );
  if (!admin) await pushOle(`🔁 ${t.title} verschoben: ${input.name}`, `Neu: ${whenShort(start)} Uhr (war ${whenShort(m.startAt)})`, m.contactId, `sales-booking:${res.meetingId}`);
  await sendInviteeMail(res.meetingId, "rescheduled");
  if (!admin) await mailOle("rescheduled", m.contactId, { title: t.title, startAt: start, previousStartAt: m.startAt, name: input.name, email: m.inviteeEmail, joinUrl: res.joinUrl, answers: m.answers });
  // WhatsApp-Bestätigung zur neuen Zeit (Ole, 17.11.2026). Erinnerungen: der neue Termin startet ohne Markierungen,
  // das Fenster wird an der ursprünglichen Buchung gemessen (urspruenglichGebucht in termin-whatsapp.ts).
  const { sendTerminConfirmation } = await import("@/lib/vertrieb/termin-whatsapp");
  await sendTerminConfirmation(
    res.meetingId,
    { text_reminder_number: input.phone ? `+${input.phone}` : null, name: input.name, reschedule_url: manageLink(res.manageToken) },
    res.joinUrl ? { type: "video", join_url: res.joinUrl } : { type: t.mode === "video" ? "video" : "outbound_call" },
  );
  return { ok: true, token: res.manageToken };
}

// ─── Admin: buchen und verschieben ohne Grenze (Ole, 16.11.2026) ─────────
//
// Kein Buchungsfenster, keine Zeiten je Wochentag, kein Vorlauf. Überschneidungen mit dem Kalender bzw. eigenen
// Terminen kommen als Warnung zurück; mit force bucht der Admin trotzdem. Bestätigung (E-Mail, WhatsApp)
// und Erinnerungen laufen wie bei der öffentlichen Buchung.

export type Conflict = { startAt: Date; endAt: Date; label: string };

/** Kalendertermine und eigene Vertriebstermine, die sich mit [start, end) überschneiden. */
export async function adminConflicts(
  t: SalesBookingType,
  start: Date,
  end: Date,
  exclude?: { id: string; startAt: Date; endAt: Date | null } | null,
): Promise<Conflict[]> {
  const overlaps = (a: Date, b: Date) => a.getTime() < end.getTime() && b.getTime() > start.getTime();
  const own = await prisma.salesMeeting.findMany({
    where: { status: "GEPLANT", startAt: { lt: end }, endAt: { gt: start }, ...(exclude ? { id: { not: exclude.id } } : {}) },
    select: { startAt: true, endAt: true, title: true, contact: { select: { name: true } } },
    orderBy: { startAt: "asc" },
  });
  const out: Conflict[] = own.map((m) => ({ startAt: m.startAt, endAt: m.endAt ?? m.startAt, label: `${m.title}: ${m.contact.name}` }));
  const same = (a: { startAt: Date; endAt: Date | null }, b: { start: Date; end: Date }) =>
    a.startAt.getTime() === b.start.getTime() && (a.endAt ?? a.startAt).getTime() === b.end.getTime();
  for (const key of typeKeys(t)) {
    const busy = await (await adapterFor(key)).getBusy(start, end).catch((e: unknown) => {
      reportError(e, "vertrieb-buchung-admin-kalender");
      return [];
    });
    for (const b of busy) {
      if (!overlaps(b.start, b.end)) continue;
      // Der zu verschiebende Termin selbst und schon gelistete eigene Termine nicht doppelt
      if ((exclude && same(exclude, b)) || out.some((o) => same(o, b))) continue;
      out.push({ startAt: b.start, endAt: b.end, label: "Kalendertermin" });
    }
  }
  return out.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}

/** Lesbare Zeile für den Warnhinweis, z. B. „Kalendertermin, Mo., 18.11., 10:00 bis 11:00 Uhr“. */
export function conflictText(c: Conflict): string {
  const sameDay = berlinYmd(c.startAt) === berlinYmd(c.endAt);
  return `${c.label}, ${whenShort(c.startAt)} bis ${sameDay ? timeOf(c.endAt) : whenShort(c.endAt)} Uhr`;
}

export type AdminResult =
  | { ok: true; meetingId: string; manageToken: string }
  | { ok: false; error: "not_found" | "closed" | "unavailable" | "past" | "email" | "teams" | "error" }
  | { ok: false; error: "conflict"; conflicts: Conflict[] };

/** Admin bucht für einen Vertriebskontakt: Datum und Uhrzeit frei, auch außerhalb der freien Zeiten. */
export async function adminBookSalesMeeting(opts: {
  type: SalesBookingType;
  contactId: string;
  start: Date;
  /** Abweichende E-Mail für Einladung und Bestätigung (sonst die des Kontakts) */
  email?: string | null;
  /** Videolink: Google Meet oder Microsoft Teams (lib/vertrieb/videolink.ts); leer = Kalender wie bisher */
  video?: VideoAnbieter | null;
  force?: boolean;
  now?: Date;
}): Promise<AdminResult> {
  const { type: t, start } = opts;
  const now = opts.now ?? new Date();
  const c = await prisma.salesContact.findUnique({
    where: { id: opts.contactId },
    select: { id: true, name: true, email: true, phone: true, firstName: true, lastName: true, insurer: true },
  });
  if (!c) return { ok: false, error: "not_found" };
  if (Number.isNaN(start.getTime()) || start.getTime() <= now.getTime()) return { ok: false, error: "past" };
  const adressen = einladungsAdressen(opts.email?.trim() || c.email || "");
  if (!adressen) return { ok: false, error: "email" };
  const { email, weitere } = adressen;
  if (!(await calendarReady(t))) return { ok: false, error: "unavailable" };
  const end = new Date(start.getTime() + t.durationMin * MIN);
  if (!opts.force) {
    const conflicts = await adminConflicts(t, start, end);
    if (conflicts.length) return { ok: false, error: "conflict", conflicts };
  }
  const input: BookingInput = {
    name: [c.firstName, c.lastName].filter(Boolean).join(" ") || c.name,
    email,
    phone: (c.phone && normalizePhone(c.phone)) || "",
    company: c.name,
    role: c.insurer === "Makler" ? "makler" : null,
    interest: "",
    message: null,
    weitereGaeste: weitere,
  };
  let res: Created;
  try {
    res = await reserveAndCreate({ type: t, contactId: c.id, start, input, consentAt: null, admin: true, video: opts.video });
  } catch (err) {
    reportError(err, "vertrieb-buchung-admin");
    return { ok: false, error: err instanceof Error && err.name === "TeamsError" ? "teams" : "error" };
  }
  if (!c.email) await prisma.salesContact.update({ where: { id: c.id }, data: { email } }).catch(() => {});
  await recordCrm(c.id, res.meetingId, t, start, res.joinUrl, `Vom Team eingetragen, Einladung an ${[email, ...weitere].join(", ")}`, `Termin gebucht: ${t.title} am ${fmtDateTime(start)}`).catch((e) =>
    reportError(e, "vertrieb-buchung-crm"),
  );
  await sendInviteeMail(res.meetingId, "booked");
  const { sendTerminConfirmation } = await import("@/lib/vertrieb/termin-whatsapp");
  await sendTerminConfirmation(
    res.meetingId,
    { text_reminder_number: input.phone ? `+${input.phone}` : null, name: input.name, reschedule_url: manageLink(res.manageToken) },
    res.joinUrl ? { type: "video", join_url: res.joinUrl } : { type: t.mode === "video" ? "video" : "outbound_call" },
  );
  return { ok: true, meetingId: res.meetingId, manageToken: res.manageToken };
}

/** Admin verschiebt einen Termin der eigenen Buchungsseite: Datum und Uhrzeit frei, Warnung bei Überschneidung. */
export async function adminRescheduleSalesMeeting(meetingId: string, start: Date, opts: { force?: boolean; now?: Date } = {}): Promise<AdminResult> {
  const now = opts.now ?? new Date();
  const m = await prisma.salesMeeting.findUnique({
    where: { id: meetingId },
    include: { bookingType: true, contact: { select: { id: true, name: true } } },
  });
  if (!m?.manageToken) return { ok: false, error: "not_found" };
  if (!isOpenMeeting(m, now)) return { ok: false, error: "closed" };
  const t = m.bookingType ?? (await loadBookingType(null));
  if (!t || !(await calendarReady(t))) return { ok: false, error: "unavailable" };
  if (Number.isNaN(start.getTime()) || start.getTime() <= now.getTime()) return { ok: false, error: "past" };
  if (!opts.force) {
    const conflicts = await adminConflicts(t, start, new Date(start.getTime() + t.durationMin * MIN), m);
    if (conflicts.length) return { ok: false, error: "conflict", conflicts };
  }
  const res = await moveMeeting(m, t, start, true);
  if (!res.ok) return { ok: false, error: res.error === "not_found" || res.error === "closed" ? res.error : "error" };
  const neu = await prisma.salesMeeting.findUniqueOrThrow({ where: { manageToken: res.token }, select: { id: true } });
  return { ok: true, meetingId: neu.id, manageToken: res.token };
}

function inputFromMeeting(m: { inviteeName: string | null; inviteeEmail: string | null; inviteePhone: string | null; answers: string | null; contact: { name: string } }): BookingInput {
  const get = (label: string) => m.answers?.split("\n").find((l) => l.startsWith(`${label}: `))?.slice(label.length + 2) ?? "";
  const r = get("Vertreter oder Makler").toLowerCase();
  const role = r === "makler" ? "makler" : r === "vertreter" ? "vertreter" : null;
  return {
    name: m.inviteeName ?? m.contact.name,
    email: m.inviteeEmail ?? "",
    phone: (m.inviteePhone ?? "").replace(/^\+/, ""),
    company: get("Agentur/Firma") || m.contact.name,
    role,
    interest: get("Interesse"),
    message: get("Nachricht") || null,
    weitereGaeste: get("Weitere Gäste").split(/,\s*/).filter(Boolean),
  };
}

// ─── E-Mails an den Interessenten ───────────────────────────────────────

export type InviteeMailKind = "booked" | "rescheduled" | "cancelled" | "reminder" | "soon";

export type MailMeeting = {
  title: string;
  startAt: Date;
  joinUrl: string | null;
  inviteeName: string | null;
  manageToken: string;
  confirmText?: string | null;
  thanksPage?: boolean;
  /** Vom Team eingetragen (nicht selbst gebucht) */
  byTeam?: boolean;
  /** Vertragsbedingungen vorab (Sales-Call, Ole 19.11.2026): Links auf AGB und AVV in der Bestätigung */
  vertrag?: { agb: string | null; avv: string | null } | null;
  /**
   * A/B-Test vertrieb_termin_vorabfrage (lib/vertrieb/ab-tests.ts), Fassung B der Erinnerung 24 Stunden vorher:
   * Vorab-Frage nach der wichtigsten Frage fürs Gespräch. Hypothese: Wer vorab etwas investiert, erscheint öfter.
   */
  vorabFrage?: boolean;
};

/** Inhalt der Mail (rein, für Tests). Sie-Form, keine Gedankenstriche. */
export function inviteeMailContent(kind: InviteeMailKind, m: MailMeeting) {
  const w = when(m.startAt);
  const greeting = m.inviteeName ? `Hallo ${m.inviteeName},` : "Guten Tag,";
  const how = m.joinUrl ? `Den ${videocallLabel(m.joinUrl)} starten Sie über diesen Link: ${m.joinUrl}` : "Die Einladung mit allen Details finden Sie in Ihrem Kalender.";
  const manage = { label: "Termin verschieben oder absagen", url: manageLink(m.manageToken) };
  switch (kind) {
    case "booked":
      return {
        subject: `Ihr Termin mit performancegrowth: ${w}`,
        greeting,
        paragraphs: [m.byTeam ? `Ihr ${m.title} ist bestätigt: ${w}.` : `vielen Dank für Ihre Buchung. Ihr ${m.title} ist bestätigt: ${w}.`, how, m.confirmText ?? "Wir freuen uns auf das Gespräch."],
        button: m.thanksPage ? { label: "Vorbereitungsvideo ansehen", url: thanksLink(m.manageToken) } : manage,
        extra: m.thanksPage ? manage : null,
        vertrag: [
          m.vertrag?.agb ? { label: "Unsere Vertragsbedingungen (AGB)", url: m.vertrag.agb } : null,
          m.vertrag?.avv ? { label: "Vertrag zur Auftragsverarbeitung (AVV)", url: m.vertrag.avv } : null,
        ].filter((l): l is { label: string; url: string } => !!l),
      };
    case "rescheduled":
      return { subject: `Neuer Termin mit performancegrowth: ${w}`, greeting, paragraphs: [`Ihr Termin wurde verschoben. Neue Zeit: ${w}.`, how], button: manage, extra: null };
    case "reminder":
      return {
        subject: `Erinnerung: Ihr ${m.title} am ${w}`,
        greeting,
        paragraphs: [`kurze Erinnerung: Ihr ${m.title} ist am ${w}.`, how, ...(m.vorabFrage ? [vorabFrageTermin()] : [])],
        button: manage,
        extra: null,
      };
    case "soon":
      return {
        subject: `Gleich geht es los: Ihr Termin um ${timeOf(m.startAt)} Uhr`,
        greeting,
        paragraphs: [`in einer Stunde beginnt Ihr ${m.title}: ${w}.`, how, "Falls etwas dazwischenkommt, verschieben Sie den Termin bitte über den Link unten."],
        button: manage,
        extra: null,
      };
    case "cancelled":
      return {
        subject: `Abgesagt: Ihr Termin am ${w}`,
        greeting,
        paragraphs: [`Ihr ${m.title} am ${w} ist abgesagt.`, "Wenn Sie einen neuen Termin möchten, wählen Sie einfach eine neue Zeit."],
        button: { label: "Neuen Termin wählen", url: publicSalesBookingUrl() },
        extra: null,
      };
  }
}

const escapeHtml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Mail senden; Fehler werden gemeldet, nie geworfen. */
/** Mail an den Interessenten (Empfänger und Inhalt), gemeinsam für Versand und Vorschau. null: keine Mail möglich. */
export async function inviteeMailOpts(meetingId: string, kind: InviteeMailKind): Promise<CustomerMailOpts | null> {
  const m = await prisma.salesMeeting.findUnique({
    where: { id: meetingId },
    select: {
      title: true,
      startAt: true,
      joinUrl: true,
      inviteeName: true,
      inviteeEmail: true,
      manageToken: true,
      utmSource: true,
      bookingType: { select: { confirmText: true, thanksPage: true, slug: true } },
    },
  });
  if (!m?.inviteeEmail || !m.manageToken) return null;
  // A/B-Test der Erinnerung 24 Stunden vorher: Fassung lesen, Zuteilung erst nach dem Versand (sendInviteeMail)
  const vorabFrage = kind === "reminder" && (await fassung(AB_TERMIN, meetingId)) === "b";
  // Beratungsgespräch: Vertragsbedingungen vorab mitschicken, damit im Termin direkt beauftragt werden kann
  const vertragUrls = m.bookingType?.slug === SALES_CALL_BOOKING_TYPE ? legalUrls() : null;
  return {
    to: m.inviteeEmail,
    ...inviteeMail(kind, {
      ...m,
      manageToken: m.manageToken,
      confirmText: m.bookingType?.confirmText,
      thanksPage: m.bookingType?.thanksPage,
      byTeam: m.utmSource === "admin",
      vertrag: vertragUrls ? { agb: vertragUrls.termsUrl, avv: vertragUrls.dpaUrl } : null,
      vorabFrage,
    }),
  };
}

/** Mail an den Interessenten ohne Empfänger (rein, auch für die Vorlagen-Übersicht mit Beispieldaten). */
export function inviteeMail(kind: InviteeMailKind, m: MailMeeting): Omit<CustomerMailOpts, "to"> {
  const c = inviteeMailContent(kind, m);
  const links = [...(c.extra ? [c.extra] : []), ...(("vertrag" in c && c.vertrag) || [])];
  return {
    subject: c.subject,
    greeting: c.greeting,
    paragraphs: c.paragraphs,
    button: c.button,
    ...(links.length
      ? {
          html: links.map((l) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6"><a href="${l.url}" style="color:#2563eb">${escapeHtml(l.label)}</a></p>`).join(""),
          textBlocks: links.map((l) => `${l.label}: ${l.url}`),
        }
      : {}),
    signature: "Ole Kannapinn\nperformancegrowth",
  };
}

export async function sendInviteeMail(meetingId: string, kind: InviteeMailKind): Promise<boolean> {
  try {
    const opts = await inviteeMailOpts(meetingId, kind);
    if (!opts) return false;
    const res = await sendCustomerMail(opts);
    if (!res.ok) console.warn(`[vertrieb-buchung mail] ${kind} ${meetingId}: ${res.error}`);
    else if (kind === "reminder") await zuteilungMerken(AB_TERMIN, meetingId);
    return res.ok;
  } catch (err) {
    reportError(err, "vertrieb-buchung-mail", { meeting: meetingId, kind });
    return false;
  }
}

// ─── Danke-Seite: Vorbereitung vermerken (nur mit Buchungs-Token) ───────

/** „Video angesehen“ (ab 50 %) bzw. „Demo geöffnet“ einmal je Termin im Verlauf des Kontakts vermerken. */
export async function recordPreparation(token: string, what: "video" | "demo", now = new Date()): Promise<boolean> {
  const m = await meetingByToken(token);
  if (!m) return false;
  const field = what === "video" ? "videoWatchedAt" : "demoOpenedAt";
  const n = await prisma.salesMeeting.updateMany({ where: { id: m.id, [field]: null }, data: { [field]: now } });
  if (!n.count) return false;
  await prisma.salesActivity.create({
    data: {
      contactId: m.contactId,
      type: "NOTIZ",
      outcome: what === "video" ? "Vorbereitungsvideo angesehen" : "Demo geöffnet",
      note: `Vor dem ${m.title} am ${fmtDateTime(m.startAt)} (Danke-Seite der Buchung)`,
    },
  });
  return true;
}

// ─── Erinnerungen (WhatsApp-Cron) ───────────────────────────────────────

/**
 * Erinnerung per E-Mail 24 Stunden und 1 Stunde vor Terminen der eigenen Buchungsseite
 * (Calendly-Termine erinnert Calendly per E-Mail selbst), danach WhatsApp für alle Vertriebstermine. Kurzfristig Gebuchtes bekommt keine Erinnerung,
 * die direkt auf die Bestätigung folgen würde.
 */
export async function runSalesBookingReminders(now = new Date()): Promise<{ day: number; soon: number; whatsapp: unknown }> {
  let day = 0;
  let soon = 0;
  const base = { status: "GEPLANT", manageToken: { not: null }, bookingTypeId: { not: null } } as const;
  const dayDue = await prisma.salesMeeting.findMany({
    where: { ...base, reminderSentAt: null, startAt: erinnerungsFenster("tag", now) },
    select: { id: true, startAt: true, createdAt: true },
    take: 100,
  });
  for (const m of dayDue) {
    const claimed = await prisma.salesMeeting.updateMany({ where: { id: m.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (!claimed.count) continue;
    // Erst vor kurzem (innerhalb von 26 Stunden vor Beginn) gebucht: Bestätigung reicht (lib/vertrieb/termin-erinnerungen.ts)
    if (!vorlaufOk("tag", "email", { startAt: m.startAt, gebucht: m.createdAt, urspruenglich: m.createdAt })) continue;
    if (await sendInviteeMail(m.id, "reminder")) day++;
  }
  const soonDue = await prisma.salesMeeting.findMany({
    where: { ...base, soonReminderSentAt: null, startAt: erinnerungsFenster("gleich", now) },
    select: { id: true, startAt: true, createdAt: true, rescheduledFromId: true },
    take: 100,
  });
  const { urspruenglichGebucht } = await import("@/lib/vertrieb/termin-whatsapp");
  for (const m of soonDue) {
    const claimed = await prisma.salesMeeting.updateMany({ where: { id: m.id, soonReminderSentAt: null }, data: { soonReminderSentAt: now } });
    if (!claimed.count) continue;
    // Verschoben: gemessen an der ursprünglichen Buchung (wie bei WhatsApp)
    if (!vorlaufOk("gleich", "email", { startAt: m.startAt, gebucht: m.createdAt, urspruenglich: await urspruenglichGebucht(m) })) continue;
    if (await sendInviteeMail(m.id, "soon")) soon++;
  }
  // WhatsApp von der Support-Nummer (auch für Calendly-Termine), eigene Markierung je Art
  const { runSalesWhatsAppReminders } = await import("@/lib/vertrieb/termin-whatsapp");
  const whatsapp = await runSalesWhatsAppReminders(now, manageLink).catch((e: unknown) => {
    reportError(e, "vertrieb-whatsapp-erinnerung");
    return null;
  });
  return { day, soon, whatsapp };
}
