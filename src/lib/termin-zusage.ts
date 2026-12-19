// Zusage nach der Buchung und Erinnerungen mit Angebot (Ole, 20.12.2026, freigegeben „1, 3 und 4 bitte bauen“). Rein,
// ohne Datenbank (testbar in tests/unit/zusage-schritt.test.ts). Texte an Leads in beiden Fassungen (a(an, du, sie)),
// ohne Gedankenstriche, ohne Versprechen.
//   1. Schritt „Zusage“ auf der Erfolgsseite der Buchung (src/app/book/[slug]/vorab-fragen.tsx): Nutzen konkret, Berater
//      als Mensch, [Ich bin dabei], danach „Wo bist du zum Termin?“ (Zuhause, Im Büro, Unterwegs).
//   3. Vortag und 1 Stunde vorher nennen das Angebot, wenn die Angaben vollständig sind (Vorlagen reminder_angebot und
//      reminder_soon_angebot, E-Mail, SMS-Ersatz); mit Zusage mit Bezug darauf.
//   4b. Persönliche Nachricht am Termintag morgens (Vorlage termin_morgen, nur WhatsApp).

import { a, type Ansprache } from "@/lib/ansprache";
import { uhrText, wochentagKurz } from "@/lib/termin-strecke-texte";

const TZ = "Europe/Berlin";
const MIN = 60_000;
const HOUR = 60 * MIN;

// ─── 1. Zusage auf der Erfolgsseite ──────────────────────────────────────────────────────────────────────────────────

export const ZUSAGE_ORTE = ["zuhause", "buero", "unterwegs"] as const;
export type ZusageOrt = (typeof ZUSAGE_ORTE)[number];
export const ZUSAGE_ORT_LABEL: Record<ZusageOrt, string> = { zuhause: "Zuhause", buero: "Im Büro", unterwegs: "Unterwegs" };
export const istZusageOrt = (x: unknown): x is ZusageOrt => typeof x === "string" && (ZUSAGE_ORTE as readonly string[]).includes(x);

/** Für den Berater (Terminkarte): „zuhause“, „im Büro“, „unterwegs“. */
export function zusageOrtKurz(ort: string | null | undefined): string | null {
  return istZusageOrt(ort) ? { zuhause: "zuhause", buero: "im Büro", unterwegs: "unterwegs" }[ort] : null;
}

export const ZUSAGE_KNOPF = "Ja, ich bin sicher dabei";
export const ZUSAGE_VERSCHIEBEN = "Passt doch nicht? Jetzt verschieben";

/** „Heute um 11 Uhr“, „Morgen um 11 Uhr“, „Am Montag um 11 Uhr“, „Am Montag, 4.1., um 11 Uhr“. */
export function amWannText(startsAt: Date, now: Date): string {
  const tag = wochentagKurz(startsAt, now);
  const uhr = uhrText(startsAt);
  if (tag === "heute") return `Heute um ${uhr}`;
  if (tag === "morgen") return `Morgen um ${uhr}`;
  return tag.includes(",") ? `Am ${tag}, um ${uhr}` : `Am ${tag} um ${uhr}`;
}

/**
 * Texte des Schritts „Zusage“. angebot: für das Produkt gibt es Fragen zur Angebotsberechnung (Angebot üblich), sonst
 * neutral „dein Termin“. Dauer und Berater aus dem Termin.
 */
export function zusageTexte(
  an: Ansprache,
  o: { startsAt: Date; now: Date; beraterNom: string; dauerMin: number; angebot: boolean },
): { titel: string; text: string; wichtig: string; freut: string } {
  const wann = amWannText(o.startsAt, o.now);
  // Ole, 20.12.2026: „noch klarer machen, wie wichtig es ist, dass er den Termin wirklich wahrnimmt“
  const reserviert = a(
    an,
    `Bitte sei pünktlich dabei: ${o.beraterNom} hat die ${o.dauerMin} Minuten fest nur für dich reserviert.`,
    `Bitte seien Sie pünktlich dabei: ${o.beraterNom} hat die ${o.dauerMin} Minuten fest nur für Sie reserviert.`,
  );
  return {
    titel: o.angebot ? a(an, `${wann} bekommst du dein Angebot.`, `${wann} bekommen Sie Ihr Angebot.`) : a(an, `${wann} ist dein Termin.`, `${wann} ist Ihr Termin.`),
    text: o.angebot
      ? a(an, `${o.beraterNom} rechnet es vorher mit deinen Angaben aus und geht es im Termin Punkt für Punkt mit dir durch.`, `${o.beraterNom} rechnet es vorher mit Ihren Angaben aus und geht es im Termin Punkt für Punkt mit Ihnen durch.`)
      : a(an, `${o.beraterNom} nimmt sich die Zeit ganz für dich.`, `${o.beraterNom} nimmt sich die Zeit ganz für Sie.`),
    wichtig: o.angebot
      ? `${reserviert} ${a(an, "Dein Angebot bekommst du in diesem Termin.", "Ihr Angebot bekommen Sie in diesem Termin.")}`
      : reserviert,
    freut: a(an, `${o.beraterNom} freut sich auf dich`, `${o.beraterNom} freut sich auf Sie`),
  };
}

/** Nach [Ich bin dabei]: kurze Bestätigung und die Frage nach dem Ort. */
export function zusageOrtTexte(an: Ansprache): { bestaetigt: string; frage: string } {
  return { bestaetigt: a(an, "Super, du bist dabei.", "Super, Sie sind dabei."), frage: a(an, "Wo bist du zum Termin?", "Wo sind Sie zum Termin?") };
}

/** Tipp nach der Wahl: unterwegs beim Videotermin Kopfhörer (Sie und Du gleich). */
export function zusageOrtHinweis(ort: string | null | undefined, mode: string): string | null {
  return ort === "unterwegs" && mode === "video" ? "Tipp: Am besten mit Kopfhörern." : null;
}

/** Abschluss nach der Zusage: „Danke! Bis Montag um 11 Uhr.“ (statt eines zweiten „freut sich auf Sie“). */
export function abschlussNachZusage(startsAt: Date, now: Date): string {
  const tag = wochentagKurz(startsAt, now);
  return `Danke! Bis ${tag}${tag.includes(",") ? "," : ""} um ${uhrText(startsAt)}.`;
}

/** Initialen des Beraters für das Bild („Herr Thomas Schmidt“ → „TS“, „Peter“ → „P“). */
export function initialen(name: string): string {
  const w = name
    .replace(/^(Herrn?|Frau)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  return w
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// ─── 3. Erinnerungen mit Angebot ─────────────────────────────────────────────────────────────────────────────────────

export type AngebotErinnerung = { zugesagt: boolean; vorbereitet: boolean };

/**
 * Satz nach „… bekommen Sie Ihr Angebot von Herrn Schmidt.“ Ehrlich: „vorbereitet“ nur, wenn der Berater die
 * Vorbereitung abgehakt hat (Appointment.preparedAt), sonst „wird vorbereitet“. Mit Zusage („Ich bin dabei“) Bezug darauf.
 */
export function vortagAngebotSatz(an: Ansprache, o: AngebotErinnerung & { beraterNom: string }): string {
  if (o.zugesagt) {
    return o.vorbereitet
      ? a(an, `Du hast zugesagt, ${o.beraterNom} hat alles vorbereitet.`, `Sie haben zugesagt, ${o.beraterNom} hat alles vorbereitet.`)
      : a(an, `Du hast zugesagt, ${o.beraterNom} bereitet alles mit deinen Angaben vor.`, `Sie haben zugesagt, ${o.beraterNom} bereitet alles mit Ihren Angaben vor.`);
  }
  return o.vorbereitet
    ? a(an, "Es ist mit deinen Angaben schon vorbereitet.", "Es ist mit Ihren Angaben schon vorbereitet.")
    : a(an, "Es wird mit deinen Angaben vorbereitet.", "Es wird mit Ihren Angaben vorbereitet.");
}

/** Vorlage reminder_angebot, Werte nach dem Namen (ohne Person): Uhrzeit, Satz (mit Zusätzen wie der Anrufnummer). */
export function vortagAngebotParams(an: Ansprache, o: AngebotErinnerung & { startsAt: Date; beraterNom: string; zusatz?: (string | null | undefined)[] }): [string, string] {
  return [uhrText(o.startsAt), [vortagAngebotSatz(an, o), ...(o.zusatz ?? [])].filter(Boolean).join(" ")];
}

/** Vortag mit Angebot als Freitext (offenes Fenster), gleicher Text wie die Vorlage. */
export function vortagAngebotText(an: Ansprache, hi: string, o: { uhr: string; beraterDat: string; satz: string }): string {
  return `${hi} morgen um ${o.uhr} ${a(an, "bekommst du dein", "bekommen Sie Ihr")} Angebot von ${o.beraterDat}. ${o.satz} Passt der Termin weiterhin?`;
}

/** Zugang der 1-Stunden-Erinnerung mit Angebot, mit Zusage davor „Schön, dass Sie dabei sind.“ */
export function kurzVorherAngebotZugang(an: Ansprache, o: { zugesagt: boolean; zugang: string }): string {
  return [o.zugesagt ? a(an, "Schön, dass du dabei bist.", "Schön, dass Sie dabei sind.") : null, o.zugang].filter(Boolean).join(" ");
}

/** 1 Stunde (bzw. 30 Minuten) vorher mit Angebot als Freitext, gleicher Text wie die Vorlage reminder_soon_angebot. */
export function kurzVorherAngebotText(an: Ansprache, hi: string, o: { bis: string; beraterNom: string; zugang: string }): string {
  return (
    `${hi} in ${o.bis} zeigt ${a(an, "dir", "Ihnen")} ${o.beraterNom} ${a(an, "dein", "Ihr")} Angebot. ${o.zugang} ` +
    `${a(an, "Passt bei dir alles?", "Passt bei Ihnen alles?")} Falls etwas dazwischengekommen ist, finden wir gern eine neue Zeit.`
  );
}

/** Ein Satz für E-Mail und SMS-Ersatz: „Dort bekommen Sie Ihr Angebot.“ bzw. 1 Stunde vorher „… zeigt Ihnen dort Ihr Angebot.“ */
export function angebotErsatzSatz(an: Ansprache, art: "vortag" | "stunde", beraterNom: string): string {
  return art === "vortag"
    ? a(an, "Dort bekommst du dein Angebot.", "Dort bekommen Sie Ihr Angebot.")
    : a(an, `${beraterNom} zeigt dir dort dein Angebot.`, `${beraterNom} zeigt Ihnen dort Ihr Angebot.`);
}

// ─── 4b. Persönliche Nachricht am Termintag morgens ──────────────────────────────────────────────────────────────────

/** Zeitpunkte der Morgen-Nachricht (Berlin): 8:30 Uhr, bei Terminen vor 10 Uhr 7:30 Uhr; spätestens 75 Min. vor Beginn. */
export const MORGEN = { stunde: 8, minute: 30, frueh: { stunde: 7, minute: 30 }, fruehVor: 10, abstandVorBeginnMs: 75 * MIN, sperreMs: 2 * HOUR } as const;

const teile = (d: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>;

/** Uhrzeit (Berlin) am Kalendertag von `tag` als Zeitpunkt (Sommer- und Winterzeit). */
export function berlinUm(tag: Date, stunde: number, minute: number): Date {
  const p = teile(tag);
  const guess = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), stunde, minute);
  const q = teile(new Date(guess));
  const wand = Date.UTC(Number(q.year), Number(q.month) - 1, Number(q.day), Number(q.hour), Number(q.minute));
  return new Date(guess - (wand - guess));
}

export const berlinTag = (d: Date): string => {
  const p = teile(d);
  return `${p.year}-${p.month}-${p.day}`;
};
export const berlinStunde = (d: Date): number => Number(teile(d).hour);

/** Fenster der Morgen-Nachricht am Termintag; null = keins (Termin zu früh am Morgen). */
export function morgenFenster(startsAt: Date): { ab: Date; bis: Date } | null {
  const frueh = berlinStunde(startsAt) < MORGEN.fruehVor;
  const ab = frueh ? berlinUm(startsAt, MORGEN.frueh.stunde, MORGEN.frueh.minute) : berlinUm(startsAt, MORGEN.stunde, MORGEN.minute);
  const bis = new Date(startsAt.getTime() - MORGEN.abstandVorBeginnMs);
  return bis.getTime() > ab.getTime() ? { ab, bis } : null;
}

/**
 * Ist die Morgen-Nachricht jetzt fällig? Nicht bei abgesagten bzw. verschobenen Terminen („Bitte verschieben“), nicht bei
 * Terminen, die erst am Termintag gebucht wurden (die Bestätigung ist frisch), nicht, wenn in den letzten 2 Stunden schon
 * eine Termin-Nachricht ging (letzteTerminNachricht), und nur einmal (morgenNachrichtAt).
 */
export function morgenFaellig(
  t: { status: string; startsAt: Date; createdAt: Date; rescheduleRequestedAt?: Date | null; morgenNachrichtAt?: Date | null },
  now: Date,
  letzteTerminNachricht: Date | null,
): "senden" | "warten" | "entfaellt" {
  if (t.status !== "booked" || t.rescheduleRequestedAt || t.morgenNachrichtAt) return "entfaellt";
  if (berlinTag(t.createdAt) === berlinTag(t.startsAt)) return "entfaellt";
  const f = morgenFenster(t.startsAt);
  if (!f || berlinTag(now) !== berlinTag(t.startsAt) || now.getTime() > f.bis.getTime()) return "entfaellt";
  if (now.getTime() < f.ab.getTime()) return "warten";
  if (letzteTerminNachricht && now.getTime() - letzteTerminNachricht.getTime() < MORGEN.sperreMs) return "warten";
  return "senden";
}

/** Gruß nach Uhrzeit (Berlin): vor 11 Uhr „Guten Morgen“ statt „Hallo“ bzw. „Guten Tag“. */
export function morgenGruss(hi: string, now: Date): string {
  return berlinStunde(now) < 11 ? hi.replace(/^(Hallo|Guten Tag)\b/, "Guten Morgen") : hi;
}

/** Morgen-Nachricht als Freitext: „Guten Morgen Herr Müller, hier ist Thomas Schmidt. Bis später um 11 Uhr, …“ */
export function morgenText(an: Ansprache, hi: string, o: { beraterVoll: string; startsAt: Date; now: Date }): string {
  return `${morgenGruss(hi, o.now)} hier ist ${o.beraterVoll}. Bis später um ${uhrText(o.startsAt)}, ${a(an, "ich freu mich", "ich freue mich")} auf unser Gespräch.`;
}
