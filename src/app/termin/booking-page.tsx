import { existsSync } from "node:fs";
import path from "node:path";
import { Clock, Video, Phone } from "lucide-react";
import { prisma } from "@/lib/prisma";
import type { Slot } from "@/lib/calendar";
import { TerminShell } from "@/components/termin/termin-shell";
import { TerminForm, type TerminDay } from "@/components/termin/termin-form";
import {
  availableSlots,
  bookingReady,
  loadBookingType,
  TERMIN_CONSENT_TEXT,
  VERTRIEB_INTERESSEN,
  verifyContactToken,
} from "@/lib/vertrieb/buchung";
import { nowMs } from "@/lib/now";
import {
  anspracheTermin,
  EINSTIEG,
  einstiegText,
  terminTexte,
} from "@/lib/vertrieb/termin-texte";
import { bookTerminAction } from "./actions";

const TZ = "Europe/Berlin";
const PRIVACY_URL =
  process.env.BOOKING_PRIVACY_URL ?? "https://performancegrowth.de/datenschutz";
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: TZ, ...o }).format(d);

/** Freie Zeiten je Berliner Kalendertag (für die Tagesleiste). */
export function slotsToDays(slots: Slot[]): TerminDay[] {
  const map = new Map<string, TerminDay>();
  for (const s of slots) {
    const d = new Date(s.start);
    const ymd = fmt(d, { year: "numeric", month: "2-digit", day: "2-digit" });
    if (!map.has(ymd)) {
      map.set(ymd, {
        ymd,
        weekday: fmt(d, { weekday: "short" }).replace(".", ""),
        date: fmt(d, { day: "numeric", month: "numeric" }),
        long: fmt(d, { weekday: "long", day: "numeric", month: "long" }),
        slots: [],
      });
    }
    map
      .get(ymd)!
      .slots.push({
        start: s.start,
        time: fmt(d, { hour: "2-digit", minute: "2-digit" }),
      });
  }
  return [...map.values()];
}

/**
 * Foto von Ole neben dem Titel (Ole, 20.12.2026). Liegt noch keins im Repo: Platzhalter mit Initialen. Zum Einsetzen
 * das Bild (quadratisch, mindestens 192 px) als public/termin/ole.webp ablegen, die Seite nimmt es dann automatisch.
 */
const OLE_FOTO = "/termin/ole.webp";
const oleFotoDa = (() => {
  try {
    return existsSync(path.join(process.cwd(), "public", OLE_FOTO));
  } catch {
    return false;
  }
})();

function OleBild() {
  return oleFotoDa ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={OLE_FOTO}
      alt="Ole Kannapinn"
      width={56}
      height={56}
      className="h-14 w-14 shrink-0 rounded-full object-cover"
      data-ole-foto
    />
  ) : (
    <span
      aria-hidden="true"
      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-soft)] text-lg font-semibold text-[color:var(--brand-dark)]"
      data-ole-platzhalter
    >
      O
    </span>
  );
}

export const terminMetadata = {
  title: "Termin buchen · performancegrowth",
  robots: { index: false, follow: false },
};

/** Buchungsseite eines Termintyps (Standard: Meta-Leads-Call unter /termin). */
export async function BookingPage({
  slug,
  sp,
}: {
  slug: string | null;
  sp: { einbetten?: string; k?: string };
}) {
  const embed = sp.einbetten === "1";
  // Eingebettet auf performancegrowth.de: Du wie die Webseite; direkt (Links aus Mails) Sie wie bisher
  const an = anspracheTermin(embed);
  const t = terminTexte(an);
  const type = await loadBookingType(slug);
  if (!type || !(await bookingReady(type))) {
    return (
      <TerminShell embed={embed}>
        <h1 className="text-xl font-semibold">
          Online-Buchung gerade nicht verfügbar
        </h1>
        <p className="mt-2 text-sm text-[color:var(--muted)]">
          {t.nichtVerfuegbar}
        </p>
        <a
          href="mailto:ole.kannapinn@performancegrowth.de"
          className="mt-4 inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-[color:var(--brand)] px-5 font-semibold text-white"
        >
          E-Mail schreiben
        </a>
      </TerminShell>
    );
  }
  // Persönlicher Link (signiert): bekannte Angaben vorausfüllen
  const contactId = verifyContactToken(sp.k);
  const contact = contactId
    ? await prisma.salesContact.findUnique({
        where: { id: contactId },
        select: {
          name: true,
          email: true,
          phone: true,
          firstName: true,
          lastName: true,
        },
      })
    : null;
  const prefill = contact
    ? {
        name: [contact.firstName, contact.lastName].filter(Boolean).join(" "),
        email: contact.email,
        phone:
          contact.phone
            ?.replace(/\D/g, "")
            .replace(/^0049/, "49")
            .replace(/^0(?=[1-9])/, "49") ?? "",
        company: contact.name,
      }
    : undefined;

  let slots: Slot[] = [];
  try {
    slots = await availableSlots(type);
  } catch (err) {
    console.error("[termin] slots", err);
  }
  const days = slotsToDays(slots);
  // Nur die Lead-Arten, die wir liefern (wie auf der Webseite), Ole 18.11.2026
  const interests = [...VERTRIEB_INTERESSEN];
  const intro = einstiegText(type.subtitle, an);
  // Der Standard-Einstieg nennt Dauer und Telefon schon: Chips dann weglassen (weniger doppelt)
  const chips = intro !== EINSTIEG[an];

  return (
    <TerminShell embed={embed}>
      <div className="flex items-start gap-3.5">
        <OleBild />
        <div className="min-w-0">
          <h1 className="text-xl font-semibold leading-tight tracking-tight text-balance">
            {type.title}
          </h1>
          {intro ? (
            <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--muted)]">
              {intro}
            </p>
          ) : null}
        </div>
      </div>
      {chips ? (
        <div className="mt-4 flex flex-wrap gap-2 text-xs text-[color:var(--muted)]">
          <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--surface-sunken)] px-2.5 py-1">
            <Clock className="h-3.5 w-3.5" /> {type.durationMin} Minuten
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--surface-sunken)] px-2.5 py-1">
            {type.mode === "video" ? (
              <Video className="h-3.5 w-3.5" />
            ) : (
              <Phone className="h-3.5 w-3.5" />
            )}{" "}
            {type.mode === "video" ? "Videocall" : "Telefonat"}
          </span>
        </div>
      ) : null}
      <div className="mt-6">
        {days.length === 0 ? (
          <div className="rounded-[var(--radius-sm)] bg-[color:var(--surface-sunken)] p-4 text-sm">
            <p>{t.keineZeiten}</p>
            <a
              href="mailto:ole.kannapinn@performancegrowth.de"
              className="mt-2 inline-flex min-h-11 items-center font-semibold text-[color:var(--brand)] underline"
            >
              E-Mail schreiben
            </a>
          </div>
        ) : (
          <TerminForm
            action={bookTerminAction}
            days={days}
            fields
            prefill={prefill}
            interests={interests}
            consentText={TERMIN_CONSENT_TEXT}
            privacyUrl={PRIVACY_URL}
            submitLabel="Termin buchen"
            labels={{ angaben: t.angaben, rolle: t.rolle }}
            hidden={{
              art: type.slug,
              rendered_at: String(nowMs()),
              ...(embed ? { einbetten: "1" } : {}),
              ...(contactId ? { k: sp.k ?? "" } : {}),
            }}
          />
        )}
      </div>
    </TerminShell>
  );
}
