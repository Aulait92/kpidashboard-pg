// Kalender in der Einrichtung, Schritt für Schritt (Ole, 19.12.2026: „Das muss auch massiv einfacher werden mit
// Schritt-für-Schritt-Screens.“). Ein Bildschirm je Frage: Welcher Kalender, verbinden, Buchungszeiten, Video-Link (nur
// ohne Google/Microsoft), Test-Einladung (nur App-Kalender). Die Regeln zum Erledigt-Status bleiben unverändert
// (lib/onboarding.ts kalenderSchrittFertig). Rein (ohne DB), auch im Browser nutzbar.

export const KALENDER_WEGE = ["google", "microsoft", "allianz", "anderer", "keinen"] as const;
export type KalenderWeg = (typeof KALENDER_WEGE)[number];
export const asKalenderWeg = (v: unknown): KalenderWeg | null => ((KALENDER_WEGE as readonly string[]).includes(String(v)) ? (v as KalenderWeg) : null);

export const KALENDER_TEILE = ["wahl", "verbinden", "zeiten", "video", "test"] as const;
export type KalenderTeil = (typeof KALENDER_TEILE)[number];
export const asKalenderTeil = (v: unknown): KalenderTeil | null => ((KALENDER_TEILE as readonly string[]).includes(String(v)) ? (v as KalenderTeil) : null);

/** Gespeicherte Antworten aus Onboarding.questionnaire (additiv): kalenderWeg, kalenderZeitenOk. */
export function kalenderAntworten(questionnaire: unknown): { weg: KalenderWeg | null; zeitenOk: boolean } {
  const q = questionnaire && typeof questionnaire === "object" ? (questionnaire as { kalenderWeg?: unknown; kalenderZeitenOk?: unknown }) : {};
  return { weg: asKalenderWeg(q.kalenderWeg), zeitenOk: !!q.kalenderZeitenOk };
}

/** Stand des Kalenders, wie ihn die Einrichtungsseite kennt (loadCalendarSetup, stepSkips, liveAt). */
export type KalenderLage = {
  /** gespeicherte Antwort auf „Welchen Kalender nutzen Sie?“ */
  gewaehlt: KalenderWeg | null;
  /** Google bzw. Microsoft verbunden (Videoraum entsteht je Termin automatisch) */
  google: boolean;
  microsoft: boolean;
  /** App-Kalender: Termine kommen als Einladung per Mail (auch nach „Ohne Online-Kalender“ und bei Allianz) */
  app: boolean;
  allianz: boolean;
  ics: boolean;
  /** „Mein Versicherer erlaubt das nicht“ gewählt (stepSkips.calendar) */
  uebersprungen: boolean;
  zeitenOk: boolean;
  videoDa: boolean;
  testOk: boolean;
  live: boolean;
};

/** Angezeigte Antwort: gespeichert, sonst aus dem, was schon verbunden ist. */
export function kalenderWeg(l: KalenderLage): KalenderWeg | null {
  if (l.gewaehlt) return l.gewaehlt;
  if (l.google) return "google";
  if (l.microsoft) return "microsoft";
  if (l.allianz) return "allianz";
  if (l.ics) return "anderer";
  if (l.app) return "keinen";
  return null;
}

/** Freie Zeiten bekannt (gleiche Regel wie kalenderSchrittFertig: Verbindung, Kalender-Link, Allianz oder übersprungen). */
export const quelleDa = (l: KalenderLage) => l.uebersprungen || l.google || l.microsoft || l.app || l.allianz || l.ics;

/** Fester Video-Link nötig, solange weder Google noch Microsoft verbunden ist; vor dem Verbinden nach der Antwort. */
export function videoNoetig(l: KalenderLage): boolean {
  if (l.google || l.microsoft) return false;
  const w = kalenderWeg(l);
  return quelleDa(l) || !(w === "google" || w === "microsoft");
}

/** Test-Einladung nötig: App-Kalender (Einladung per Mail), nicht nachträglich bei schon live geschalteten Kunden. */
export function testNoetig(l: KalenderLage): boolean {
  if (l.live || l.google || l.microsoft) return false;
  if (l.app) return true;
  // Noch nicht verbunden: „anderer“, „keinen“ und Allianz führen zum App-Kalender
  const w = kalenderWeg(l);
  return !quelleDa(l) && (w === "anderer" || w === "keinen" || w === "allianz");
}

export function kalenderTeile(l: KalenderLage): KalenderTeil[] {
  return ["wahl", "verbinden", "zeiten", ...(videoNoetig(l) ? (["video"] as const) : []), ...(testNoetig(l) ? (["test"] as const) : [])];
}

/** Ist dieser Bildschirm erledigt? */
export function teilErledigt(t: KalenderTeil, l: KalenderLage): boolean {
  if (t === "wahl") return !!kalenderWeg(l);
  if (t === "verbinden") return quelleDa(l);
  if (t === "zeiten") return l.zeitenOk;
  if (t === "video") return l.videoDa;
  return l.testOk;
}

/** Wiedereinstieg: erster offener Bildschirm; alles erledigt: die Frage (zum Durchsehen). */
export function kalenderStart(l: KalenderLage): KalenderTeil {
  return kalenderTeile(l).find((t) => !teilErledigt(t, l)) ?? "wahl";
}

export function kalenderNachbarn(l: KalenderLage, t: KalenderTeil) {
  const teile = kalenderTeile(l);
  const i = Math.max(0, teile.indexOf(t));
  return { nummer: i + 1, gesamt: teile.length, zurueck: teile[i - 1] ?? null, weiter: teile[i + 1] ?? null };
}

/** Antworten auf „Welchen Kalender nutzen Sie?“. Allianz nur, wenn möglich; für Allianz-Vertreter zuerst. */
export function kalenderOptionen(o: { allianzMoeglich: boolean; allianzVertreter: boolean }): { wert: KalenderWeg; titel: string; text: string }[] {
  const allianz = { wert: "allianz" as const, titel: "Allianz-Online-Kalender", text: o.allianzVertreter ? "Empfohlen, mit Ihrer Vertreternummer" : "Mit Ihrer Vertreternummer" };
  const liste: { wert: KalenderWeg; titel: string; text: string }[] = [
    { wert: "google", titel: "Google Kalender", text: "Gmail oder Google Workspace" },
    { wert: "microsoft", titel: "Outlook", text: "Microsoft 365 oder Exchange" },
    { wert: "anderer", titel: "iPhone oder anderer Kalender", text: "Termine kommen als Einladung per Mail" },
    { wert: "keinen", titel: "Keinen", text: "Termine kommen als Einladung per Mail" },
  ];
  if (!o.allianzMoeglich && !o.allianzVertreter) return liste;
  return o.allianzVertreter ? [allianz, ...liste] : [...liste.slice(0, 2), allianz, ...liste.slice(2)];
}

/** Titel je Bildschirm (Frage als Titel). */
export function kalenderTitel(t: KalenderTeil, weg: KalenderWeg | null): string {
  if (t === "wahl") return "Welchen Kalender nutzen Sie?";
  if (t === "verbinden") {
    if (weg === "google") return "Google Kalender verbinden";
    if (weg === "microsoft") return "Outlook verbinden";
    if (weg === "allianz") return "Allianz-Online-Kalender verbinden";
    return "Termine kommen per Mail";
  }
  if (t === "zeiten") return "Wann dürfen Leads buchen?";
  if (t === "video") return "Ihr Link für Videotermine";
  return "Kommen Ihre Termine an?";
}
