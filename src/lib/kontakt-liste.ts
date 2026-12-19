// Kontakte-Liste (UX-Runde 19.11.2026, Team B): Eingang als „vor 4 Min.“ statt Datum (Reaktionszeit sichtbar),
// ein Text für den nächsten Schritt je Zeile und die Reihenfolge der Ansicht „Zu erledigen“ (Dringendes zuerst).

import type { Prisma } from "@/generated/prisma/client";
import { LOST_STATUSES } from "@/lib/lead-lost";

const MIN = 60_000;
const berlinTag = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);

/** „gerade eben“, „vor 4 Min.“, „vor 3 Std.“ (unter 12 Stunden), „gestern“, sonst „19.11.“ bzw. „19.11.2025“. */
export function eingangKurz(created: Date, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - created.getTime());
  if (diff < MIN) return "gerade eben";
  if (diff < 60 * MIN) return `vor ${Math.floor(diff / MIN)} Min.`;
  if (diff < 12 * 60 * MIN) return `vor ${Math.floor(diff / (60 * MIN))} Std.`;
  if (berlinTag(created) === berlinTag(now)) return "heute";
  if (berlinTag(created) === berlinTag(new Date(now.getTime() - 24 * 60 * MIN))) return "gestern";
  const jahr = berlinTag(created).slice(0, 4) !== berlinTag(now).slice(0, 4);
  return new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", ...(jahr ? { year: "numeric" } : {}) }).format(created);
}

/** Frisch und noch niemand hat gesprochen: in der Liste hervorheben (Reaktionszeit). */
export function frischUnberuehrt(l: { createdAt: Date; reached: boolean; closedAt: Date | null; status: string | null }, now: Date = new Date()): boolean {
  return !l.reached && !l.closedAt && (!l.status || l.status === "Neuer Lead") && now.getTime() - l.createdAt.getTime() < 24 * 60 * MIN;
}

export type ZuTunFakten = {
  createdAt: Date;
  reached: boolean;
  closedAt: Date | null;
  status: string | null;
  /** Lead hat im Chat geschrieben und wartet auf den Vermittler */
  waiting?: boolean;
  resultMissing?: boolean;
  followUpAt?: string | null;
  callback?: boolean;
  noNextStep?: boolean;
  /** Assistent ist im Gespräch: ein frischer Lead ist dann schon in Arbeit */
  botActive?: boolean;
};

/** Gehört in „Zu erledigen“: Antwort wartet, frischer Lead ohne Kontakt (und ohne Assistent), Ergebnis fehlt,
 *  Wiedervorlage bis heute, Rückruf, kein nächster Schritt. */
export function istZuTun(l: ZuTunFakten, now: Date = new Date()): boolean {
  return (
    !!l.waiting ||
    (frischUnberuehrt(l, now) && !l.botActive) ||
    !!l.resultMissing ||
    wiedervorlageFaellig(l.followUpAt, now) ||
    !!l.callback ||
    !!l.noNextStep
  );
}

function wiedervorlageFaellig(iso: string | null | undefined, now: Date): boolean {
  return !!iso && berlinTag(new Date(iso)) <= berlinTag(now);
}

/** Rang in „Zu erledigen“ (kleiner = dringender): Antwort wartet, frischer Lead, Ergebnis fehlt, Wiedervorlage, Rückruf, Rest. */
export function zuTunRang(l: ZuTunFakten, now: Date = new Date()): number {
  if (l.waiting) return 0;
  if (frischUnberuehrt(l, now) && !l.botActive) return 1;
  if (l.resultMissing) return 2;
  if (wiedervorlageFaellig(l.followUpAt, now)) return 3;
  if (l.callback) return 4;
  return 5;
}

/** Ansicht der Kontakte-Liste: Standard „Zu erledigen“ (Ole, 19.11.2026); mit Suche oder Filter aus „Zahlen“ alle Treffer. */
export function kontaktAnsicht(view: string | null | undefined, o: { suche?: boolean; filter?: boolean } = {}): string {
  return view || (o.suche || o.filter ? "alle" : "zu-tun");
}

/**
 * Zeitraum der Kontakte-Liste (Wochentest 02.12.2026): eine Bedingung für Liste und alle Zähler der Ansichten
 * (Zu erledigen, Alle, Team-Leads, Neu, Termin), damit „Letzte 30 Tage“ keine Kontakte aus dem Oktober zeigt und
 * die Zahlen zueinander passen. Sichtbarkeit (Berater nur eigene) kommt aus leadScope bzw. den Team-Lead-Regeln.
 */
export function kontakteZeitraumWhere(range: { from: Date; to: Date }): { createdAt: { gte: Date; lte: Date } } {
  return { createdAt: { gte: range.from, lte: range.to } };
}

/**
 * Verlorene und gewonnene Kontakte ausblenden (Ole, 08.12.2026: „damit der Verkäufer eine bessere Übersicht hat“;
 * seit 19.12.2026 auch Abschlüsse, „Nur offene Kontakte“).
 * Verloren = Status „Kein Interesse“ oder „Disqualifiziert“ (inklusive Alt-Werte, LOST_STATUSES in lib/lead-lost.ts):
 * beide setzt der Dialog „Verloren“ je nach Grund (falsche Daten, nicht erreichbar → Disqualifiziert).
 *
 * - URL-Parameter `verlorene`: „aus“ (ausblenden), „zeigen“, „nur“ (nur verlorene).
 * - Ohne Parameter sind Verlorene ausgeblendet (Standard wie offene Deals in Pipedrive); der Chip zeigt das sichtbar
 *   („Ohne Verlorene ד), ein Tipp auf × blendet sie ein.
 * - Ohne Parameter trotzdem alle bei einer Suche (wer einen Namen sucht, will ihn finden), bei Phase „Kein Interesse“
 *   bzw. „Disqualifiziert“ und beim Filter aus „Warum Leads verloren gehen“ (dort geht es genau um Verlorene).
 * - Ein verlorener Kontakt, der im Chat wieder geschrieben hat und auf Antwort wartet, bleibt sichtbar: er ist eine
 *   neue Chance und gehört in „Zu erledigen“.
 */
export const VERLORENE_PARAM = "verlorene";
export type VerloreneModus = "aus" | "zeigen" | "nur";
const VERLORENE_MODI: readonly string[] = ["aus", "zeigen", "nur"];
type VerloreneKontext = { suche?: boolean; verlorenePhase?: boolean; verlustFilter?: boolean; crossSell?: boolean };

export function verloreneModus(param: string | null | undefined, o: VerloreneKontext = {}): VerloreneModus {
  if (o.verlustFilter || o.crossSell) return "zeigen";
  if (param && VERLORENE_MODI.includes(param)) return param as VerloreneModus;
  return verloreneStandard(o);
}

/** Wert ohne Parameter: ausgeblendet, außer bei Suche, verlorener Phase oder Verlust-Filter. */
export function verloreneStandard(o: VerloreneKontext = {}): VerloreneModus {
  return o.suche || o.verlorenePhase || o.verlustFilter || o.crossSell ? "zeigen" : "aus";
}

/** Status eines gewonnenen Kontakts (wie CLOSED_STATUS in lib/products.ts, hier ohne Import, damit die Datei rein bleibt). */
const ABSCHLUSS_STATUS = "Abschluss";

/**
 * Datenbank-Bedingung für Liste und alle Zähler der Ansichten; leer bei „zeigen“.
 * „aus“ blendet seit 19.12.2026 auch gewonnene Kontakte aus (Ole: „Der Filter sollte verlorene und gewonnene Kontakte
 * auch ausblenden“): Status „Abschluss“ oder Abschlussdatum gesetzt. „nur“ zeigt weiter nur die Verlorenen.
 */
export function verloreneWhere(modus: VerloreneModus, faelligBis?: Date): Prisma.LeadWhereInput {
  if (modus === "zeigen") return {};
  const verloren = { status: { in: [...LOST_STATUSES] } };
  if (modus === "nur") return verloren;
  // Status NULL zählt als offen (NOT IN schließt NULL in SQL sonst mit aus)
  const offen: Prisma.LeadWhereInput = {
    AND: [{ OR: [{ status: null }, { NOT: { status: { in: [...LOST_STATUSES, ABSCHLUSS_STATUS] } } }] }, { closedAt: null }],
  };
  // Wartende Antwort im Chat und (mit faelligBis) fällige Wiedervorlage, z. B. „Police erledigt?“ beim Kunden: bleiben
  // sichtbar, das sind Aufgaben für „Zu erledigen“
  return {
    OR: [offen, { conversations: { some: { needsAttention: true } } }, ...(faelligBis ? [{ followUpAt: { lte: faelligBis } }] : [])],
  };
}

/** Kontakte, die „aus“ ausblendet (verloren oder gewonnen), z. B. für „Gibt es überhaupt welche?“. */
export function ausgeblendetWhere(): Prisma.LeadWhereInput {
  return { OR: [{ status: { in: [...LOST_STATUSES, ABSCHLUSS_STATUS] } }, { closedAt: { not: null } }] };
}

/** Phase, deren Kontakte „aus“ sonst ausblenden würde (Kein Interesse, Disqualifiziert, Abschluss): dann alle zeigen. */
export function phaseBlendetAus(statuses: readonly string[] | undefined): boolean {
  return !!statuses?.some((s) => s === ABSCHLUSS_STATUS || (LOST_STATUSES as readonly string[]).includes(s));
}
