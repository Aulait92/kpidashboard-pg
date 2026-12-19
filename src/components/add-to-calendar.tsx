import { CalendarPlus } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { customerEventByToken, googleCalendarUrl } from "@/lib/calendar/add-to-calendar";

/** „Zum Kalender hinzufügen": ICS-Datei (iPhone/Outlook) + Google-Link (Android). */
export async function AddToCalendar({ token }: { token: string }) {
  const ev = await customerEventByToken(token);
  if (!ev) return null;
  const btn = buttonClass("secondary", "md", "min-w-0 px-2");
  return (
    <div className="mt-4">
      <div className="mb-1.5 text-xs font-medium text-[color:var(--muted)]">
        Zum Kalender hinzufügen
      </div>
      <div className="grid grid-cols-2 gap-2">
        <a href={`/book/manage/${token}/ics`} className={btn}>
          <CalendarPlus className="h-4 w-4 shrink-0" /> Apple / Outlook
        </a>
        <a href={googleCalendarUrl(ev)} target="_blank" rel="noreferrer" className={btn}>
          <CalendarPlus className="h-4 w-4 shrink-0" /> Google
        </a>
      </div>
    </div>
  );
}

/**
 * Großer Knopf „In meinen Kalender“ (Ole, 19.12.2026, Erfolgsseite der Buchung): ein Ziel je Gerät (Android: Google, sonst
 * ICS für Apple und Outlook), darunter klein der andere Weg.
 */
export async function KalenderKnopf({
  token,
  android,
  art = "primary",
  text = "In meinen Kalender",
  messen = false,
  className = "mt-4",
  ohneAlternative = false,
}: {
  token: string;
  android: boolean;
  /** Ende der Erfolgsseite: zweite Aktion nach WhatsApp (secondary) */
  art?: "primary" | "secondary";
  text?: string;
  /** Klick messen (Route /book/manage/<token>/kalender) */
  messen?: boolean;
  className?: string;
  /** ohne zweiten Weg darunter (die Seite zeigt ihn klein im Fuß, kalenderAlternative) */
  ohneAlternative?: boolean;
}) {
  const ev = await customerEventByToken(token);
  if (!ev) return null;
  const ics = messen ? `/book/manage/${token}/kalender` : `/book/manage/${token}/ics`;
  const google = messen ? `/book/manage/${token}/kalender?ziel=google` : googleCalendarUrl(ev);
  const haupt = android ? { href: google, extern: true } : { href: ics, extern: false };
  return (
    <div className={className} data-kalender-knopf>
      <a
        href={haupt.href}
        {...(haupt.extern ? { target: "_blank", rel: "noreferrer" } : {})}
        className={buttonClass(art, "md", "h-12 w-full text-base")}
      >
        <CalendarPlus className="h-5 w-5" /> {text}
      </a>
      {ohneAlternative ? null : <p className="mt-1.5 text-center text-xs text-[color:var(--muted)]">
        {android ? (
          <a href={ics} className="inline-block py-1.5 underline">
            Apple oder Outlook
          </a>
        ) : (
          <a href={google} target="_blank" rel="noreferrer" className="inline-block py-1.5 underline">
            Google Kalender
          </a>
        )}
      </p>}
    </div>
  );
}

/** Der andere Kalenderweg als kleiner Link (gemessen): Android Apple/Outlook, sonst Google. */
export function kalenderAlternative(token: string, android: boolean): { href: string; text: string } {
  return android ? { href: `/book/manage/${token}/kalender`, text: "Apple oder Outlook" } : { href: `/book/manage/${token}/kalender?ziel=google`, text: "Google Kalender" };
}
