// Zuteilung nach Uhrzeit (Ole, 01.12.2026, Kunde Lohmann): neue Leads gehen je nach Eingangszeit (Berliner Zeit) und
// Wochentag zuerst an eine bestimmte Person, z. B. Mo bis Fr 00:00 bis 13:59 → Merle, 14:00 bis 23:59 → Frank,
// Sa und So → Frank. Ausgewertet in lib/team.ts assignLead vor der Verteilung reihum. Ist die Person abwesend, hat
// „bekommt Leads“ aus oder ist nicht bereit (Kalender, App), greift die bisherige Verteilung. Rein, getestet.

const TZ = "Europe/Berlin";

export type ZeitRegel = {
  userId: string;
  vonMin: number;
  bisMin: number;
  wochentage: number[];
};

/** Minute des Tages (0 … 1439) und Wochentag (0 = So … 6 = Sa) in Berliner Zeit. */
export function berlinZeitpunkt(d: Date): { min: number; wochentag: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hourCycle: "h23",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const wochentag = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday"));
  return { min: Number(g("hour")) * 60 + Number(g("minute")), wochentag };
}

/** Greift die Regel zu diesem Zeitpunkt? „bis“ zählt mit (bis 13:59 = bis 13:59:59); bis < von = über Mitternacht. */
export function regelGreift(r: Omit<ZeitRegel, "userId">, z: { min: number; wochentag: number }): boolean {
  if (r.wochentage.length && !r.wochentage.includes(z.wochentag)) return false;
  return r.vonMin <= r.bisMin ? z.min >= r.vonMin && z.min <= r.bisMin : z.min >= r.vonMin || z.min <= r.bisMin;
}

/** Login-IDs, deren Regel zum Eingangszeitpunkt greift (Reihenfolge der Regeln, ohne Doppelte). */
export function zustaendigNachUhrzeit(regeln: ZeitRegel[], eingang: Date): string[] {
  const z = berlinZeitpunkt(eingang);
  return [...new Set(regeln.filter((r) => regelGreift(r, z)).map((r) => r.userId))];
}

// ─── Anzeige und Eingabe ────────────────────────────────────────────────

/** „13:59“ aus Minuten seit Mitternacht. */
export const minZuUhrzeit = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** „13:59“ → 839; ungültig → null. */
export function uhrzeitZuMin(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

export const TAGE_AUSWAHL = {
  alle: [],
  werktags: [1, 2, 3, 4, 5],
  wochenende: [0, 6],
} as const satisfies Record<string, readonly number[]>;
export type TageAuswahl = keyof typeof TAGE_AUSWAHL;
export const TAGE_LABEL: Record<TageAuswahl, string> = {
  alle: "Alle Tage",
  werktags: "Mo–Fr",
  wochenende: "Sa–So",
};
export const istTageAuswahl = (v: unknown): v is TageAuswahl => typeof v === "string" && v in TAGE_AUSWAHL;

/** Kurztext der Wochentage: „Mo–Fr“, „Sa–So“, „Alle Tage“ oder die einzelnen Tage. */
export function tageText(wochentage: number[]): string {
  const s = [...new Set(wochentage)].sort().join(",");
  if (!s || s === "0,1,2,3,4,5,6") return TAGE_LABEL.alle;
  if (s === "1,2,3,4,5") return TAGE_LABEL.werktags;
  if (s === "0,6") return TAGE_LABEL.wochenende;
  const kurz = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  return [...new Set(wochentage)]
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .map((t) => kurz[t])
    .join(", ");
}
