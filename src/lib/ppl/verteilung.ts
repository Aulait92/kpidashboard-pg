// Gleichmäßig über die Woche liefern (Ole, 14.12.2026): Wochenbezüge bekommen ihre offenen Leads verteilt bis Freitag,
// statt alles an einem Tag. Tagesziel = offen zu Tagesbeginn ÷ verbleibende Liefertage (heute bis Freitag), aufgerundet.
// Freitag, Samstag und Sonntag ohne Deckel (die Woche wird voll). „Höchstens je Tag“ am Bezug bleibt Obergrenze.

/** Wochentag in Berlin: 1 = Montag … 7 = Sonntag. */
export function berlinWochentag(now: Date): number {
  const t = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", weekday: "short" }).format(now);
  return ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 } as Record<string, number>)[t] ?? 1;
}

/**
 * Tagesziel (rein): wie viele Leads heute höchstens, damit die offene Menge gleichmäßig bis Freitag verteilt ist.
 * null = kein Deckel (Freitag bis Sonntag oder nichts offen).
 */
export function tagesZiel(offenTagesbeginn: number, wochentag: number): number | null {
  if (offenTagesbeginn <= 0 || wochentag >= 5) return null;
  const tage = 5 - wochentag + 1;
  return Math.ceil(offenTagesbeginn / tage);
}
