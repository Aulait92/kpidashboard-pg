// Leads selbst übernehmen (Ole, 01.12.2026, Anlass Team Lohmann): Berater teilen sich Leads selbst zu.
//   - frei (niemand zuständig) oder beim Inhaber: „Mir zuteilen“ sofort
//   - bei einem anderen Mitglied: „Gehört gerade <Name>“, übernehmen nur nach Bestätigung, oder gar nicht
//     (Team-Einstellung Customer.leadsFremdUebernahme)
// Standard an (Customer.leadsSelbstZiehen); nur der Inhaber schaltet es unter Team aus.
// Reine Logik ohne Importe (Tests, Browser); Datenbank und Aktion: lib/lead-ziehen-server.ts, app/buyer/lead-ziehen-actions.ts.

export type FremdModus = "bestaetigen" | "aus";
export type ZiehEinstellung = { an: boolean; fremd: FremdModus };

export const ZIEH_STANDARD: ZiehEinstellung = { an: true, fremd: "bestaetigen" };

export function fremdModus(v: string | null | undefined): FremdModus {
  return v === "aus" ? "aus" : "bestaetigen";
}

/**
 * Was passiert, wenn `ich` den Lead ziehen will?
 *   eigen    – gehört mir schon
 *   frei     – niemand oder der Inhaber ist zuständig → sofort
 *   fremd    – gehört einem anderen Mitglied, Übernahme nach Bestätigung
 *   gesperrt – gehört einem anderen Mitglied, Übernahme nicht erlaubt
 *   aus      – Selbst-Zuteilen ist für das Team ausgeschaltet
 */
export type ZiehLage = "eigen" | "frei" | "fremd" | "gesperrt" | "aus";

export function ziehLage(o: { einstellung: ZiehEinstellung; zustaendig: string | null; ich: string; inhaber: ReadonlySet<string> }): ZiehLage {
  if (o.zustaendig === o.ich) return "eigen";
  if (!o.einstellung.an) return "aus";
  if (!o.zustaendig || o.inhaber.has(o.zustaendig)) return "frei";
  return o.einstellung.fremd === "aus" ? "gesperrt" : "fremd";
}

// ─── Texte (Sie-Form, ohne Gedankenstriche) ──────────────────────────────

export const ZIEHEN_KNOPF = "Mir zuteilen";
export const UEBERNEHMEN_KNOPF = "Übernehmen";

export const gehoertText = (name: string) => `Gehört gerade ${name}`;

/** Rückfrage vor dem Übernehmen eines fremden Leads. */
export const fremdFrage = (name: string) => `Der Lead gehört gerade ${name}. Möchten Sie ihn übernehmen? ${name} sieht ihn danach nicht mehr.`;

/** Eintrag im Verlauf des Leads (Autor steht schon am Eintrag, Name trotzdem im Text für den Inhaber). */
export const verlaufText = (name: string, vorher: string | null) => (vorher ? `${name} hat den Lead von ${vorher} übernommen.` : `${name} hat den Lead übernommen.`);

/** Push an das Mitglied, dem der Lead vorher gehörte. */
export const pushAnVorherigen = (name: string, lead: string) => ({ title: `Lead übernommen: ${lead}`, body: `${name} hat diesen Lead übernommen.` });

/** Kostenhinweis wie beim Zuteilen (lib/seats-server.ts zuteilKostenHinweise), aus Sicht des Beraters. */
export const kostenHinweisSelbst = (preis: string) =>
  `Sie bekommen sonst keine Leads. Durch das Übernehmen zählen Sie heute als weiterer aktiver Verkäufer Ihrer Agentur (${preis} im Monat, tagesgenau abgerechnet).`;

export const AUS_FEHLER = "Ihr Inhaber hat das Übernehmen von Leads ausgeschaltet.";
export const GESPERRT_FEHLER = "Dieser Lead gehört schon jemandem im Team. Bitte fragen Sie Ihren Inhaber.";
export const WEG_FEHLER = "Der Lead wurde gerade von jemand anderem übernommen.";

export const EINSTELLUNG_TITEL = "Leads selbst übernehmen";
export const EINSTELLUNG_TEXT = "Berater teilen sich freie Leads mit „Mir zuteilen“ selbst zu.";
export const FREMD_LABEL = "Leads anderer Berater";
export const FREMD_OPTIONEN: { value: FremdModus; label: string }[] = [
  { value: "bestaetigen", label: "Nach Rückfrage übernehmen" },
  { value: "aus", label: "Nicht übernehmen" },
];
