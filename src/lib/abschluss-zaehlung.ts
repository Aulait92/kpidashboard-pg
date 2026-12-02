// Eine Zählweise für Abschlüsse auf „Wachstum“ (Wochentest 02.12.2026): Kachel „Neue Kunden“, Trichter und
// „Team im Zeitraum“ zählten verschieden (Vertrag nach Status, closedAt, nur Status „abschluss“) und kamen auf
// 1, 2 und 1 statt 3. Jetzt überall gleich:
// - Abschluss = Lead nicht storniert und (closedAt gesetzt oder Status „Abschluss“ oder bestätigte Bestandsübertragung)
// - Zeitraum = Eingang des Leads (createdAt), wie der Trichter und die Verträge (periodAt) auch
// Rein (ohne Datenbank), damit testbar.

import { leadOrigin, type LeadOrigin, type LeadOriginInput } from "@/lib/lead-herkunft";

const STORNO = new Set(["storno", "storniert"]);
const ABSCHLUSS = "abschluss";

export type AbschlussLead = {
  createdAt: Date;
  closedAt: Date | null;
  status: string | null;
  /** Bestätigte, aktive Bestandsübertragung (Maklervollmacht) zählt wie ein Abschluss. */
  uebertragung?: boolean;
};

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

export const istStorniert = (status: string | null | undefined) => STORNO.has(norm(status));

/** Zählt dieser Lead als Abschluss? */
export function istAbschluss(l: Pick<AbschlussLead, "closedAt" | "status" | "uebertragung">): boolean {
  if (istStorniert(l.status)) return false;
  return l.closedAt != null || norm(l.status) === ABSCHLUSS || !!l.uebertragung;
}

export const imZeitraum = (d: Date, range: { from: Date; to: Date }) => d >= range.from && d <= range.to;

export type AbschlussZahlen = { gesamt: number } & Record<LeadOrigin, number>;

/** Abschlüsse der Leads, die im Zeitraum eingegangen sind, gesamt und je Herkunft. */
export function zaehleAbschluesse(leads: (AbschlussLead & LeadOriginInput)[], range: { from: Date; to: Date }): AbschlussZahlen {
  const out: AbschlussZahlen = { gesamt: 0, paid: 0, empfehlung: 0, bestand: 0, eigen: 0 };
  for (const l of leads) {
    if (!imZeitraum(l.createdAt, range) || !istAbschluss(l)) continue;
    out.gesamt++;
    out[leadOrigin(l)]++;
  }
  return out;
}
