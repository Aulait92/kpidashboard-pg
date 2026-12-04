// Videolink für Vertriebstermine wählen (Ole, 04.12.2026): Google Meet oder Microsoft Teams.
//
// Der Vertriebskalender ist Google (Meet entsteht am Termin). Ist zusätzlich Microsoft Teams verbunden
// (lib/vertrieb/teams-meeting.ts), kann Ole beim „Termin buchen“ Teams wählen: Dann wird ein Teams-Meeting über
// Microsoft Graph angelegt und der Google-Termin ohne Meet, mit dem Teams-Link als Ort, verschickt.
// Rein (ohne Server-Abhängigkeiten), damit Dialog und Tests es nutzen können.

export type VideoAnbieter = "google" | "microsoft";

export const VIDEO_ANBIETER_LABEL: Record<VideoAnbieter, string> = { google: "Google Meet", microsoft: "Microsoft Teams" };

/** Wahl im Dialog „Termin buchen“: angebotene Anbieter und Vorauswahl. Ohne Wahl (nur ein Anbieter): null. */
export type VideoWahl = { optionen: VideoAnbieter[]; standard: VideoAnbieter };

/**
 * Welche Videolinks stehen zur Wahl? Standard ist immer der Anbieter des verbundenen Kalenders (bisheriges Verhalten).
 * Teams zusätzlich nur, wenn der Kalender Google ist und Teams für Einladungen verbunden ist. Outlook-Kalender
 * erzeugen ohnehin Teams; Meet ohne Google-Kalender gibt es nicht.
 */
export function videoWahl(o: { kalender: string | null | undefined; teamsVerbunden: boolean }): VideoWahl | null {
  if (o.kalender !== "google" || !o.teamsVerbunden) return null;
  return { optionen: ["google", "microsoft"], standard: "google" };
}

/** Gewählten Anbieter aus dem Formular prüfen: Unbekanntes oder nicht Angebotenes fällt auf den Standard zurück. */
export function gewaehlterVideoAnbieter(raw: unknown, wahl: VideoWahl | null): VideoAnbieter | null {
  if (!wahl) return null;
  return wahl.optionen.includes(raw as VideoAnbieter) ? (raw as VideoAnbieter) : wahl.standard;
}

/** Teams-Link (Firmen- oder privates Teams)? */
export function istTeamsLink(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "teams.microsoft.com" || host === "teams.live.com" || host.endsWith(".teams.microsoft.com");
  } catch {
    return false;
  }
}

/** Dienst hinter einem Videolink für die Texte an Gäste, null = unbekannt (dann neutral „Videocall“). */
export function videoDienst(url: string | null | undefined): "Microsoft Teams" | "Google Meet" | null {
  if (istTeamsLink(url)) return "Microsoft Teams";
  try {
    if (url && new URL(url).hostname.toLowerCase() === "meet.google.com") return "Google Meet";
  } catch {
    /* kein gültiger Link */
  }
  return null;
}

/** „Videocall“ bzw. „Videocall (Microsoft Teams)“ für Einladung, Mail und Verwalten-Seite. */
export function videocallLabel(url: string | null | undefined): string {
  const d = videoDienst(url);
  return d ? `Videocall (${d})` : "Videocall";
}
