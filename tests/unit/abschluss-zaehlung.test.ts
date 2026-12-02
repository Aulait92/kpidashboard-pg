import { describe, expect, it } from "vitest";
import { istAbschluss, zaehleAbschluesse } from "@/lib/abschluss-zaehlung";

// Wochentest 02.12.2026: „Neue Kunden 1“, Trichter „2 Kunden“, Team 1 Abschluss, tatsächlich 3 Abschlüsse.
// Kachel, Trichter und Team zählen jetzt alle mit derselben Funktion.
const range = { from: new Date("2026-11-02T00:00:00+01:00"), to: new Date("2026-12-02T23:59:59+01:00") };
const imZeitraum = new Date("2026-11-20T10:00:00+01:00");

describe("istAbschluss", () => {
  it("closedAt, Status „Abschluss“ (beliebige Schreibweise) oder bestätigte Übertragung zählen", () => {
    expect(istAbschluss({ closedAt: imZeitraum, status: "Termin vereinbart" })).toBe(true);
    expect(istAbschluss({ closedAt: null, status: "Abschluss" })).toBe(true);
    expect(istAbschluss({ closedAt: null, status: " abschluss " })).toBe(true);
    expect(istAbschluss({ closedAt: null, status: "Neuer Lead", uebertragung: true })).toBe(true);
  });
  it("Storno und offene Leads zählen nicht", () => {
    expect(istAbschluss({ closedAt: imZeitraum, status: "Storno" })).toBe(false);
    expect(istAbschluss({ closedAt: null, status: "storniert" })).toBe(false);
    expect(istAbschluss({ closedAt: null, status: "Termin vereinbart" })).toBe(false);
    expect(istAbschluss({ closedAt: null, status: null })).toBe(false);
  });
});

describe("zaehleAbschluesse", () => {
  const leads = [
    // bezahlt, nur closedAt (früher: Team zählte ihn nicht)
    { createdAt: imZeitraum, closedAt: imZeitraum, status: "Angebot", source: "PKV" },
    // bezahlt, nur Status (früher: Trichter zählte ihn nicht)
    { createdAt: imZeitraum, closedAt: null, status: "Abschluss", source: "PKV" },
    // Empfehlung (früher: nur in der Kachel)
    { createdAt: imZeitraum, closedAt: imZeitraum, status: "Abschluss", source: "Empfehlung" },
    // vor dem Zeitraum eingegangen: zählt nicht, auch wenn im Zeitraum abgeschlossen
    { createdAt: new Date("2026-10-15T10:00:00+02:00"), closedAt: imZeitraum, status: "Abschluss", source: "PKV" },
    // storniert
    { createdAt: imZeitraum, closedAt: imZeitraum, status: "Storno", source: "PKV" },
    // offen
    { createdAt: imZeitraum, closedAt: null, status: "Neuer Lead", source: "PKV" },
  ];

  it("zählt drei Abschlüsse, davon zwei bezahlt und eine Empfehlung", () => {
    expect(zaehleAbschluesse(leads, range)).toEqual({ gesamt: 3, paid: 2, empfehlung: 1, bestand: 0, eigen: 0 });
  });

  it("Gesamt ist immer die Summe der Herkünfte (Kachel = Trichter + Zusatzzeilen)", () => {
    const z = zaehleAbschluesse(leads, range);
    expect(z.paid + z.empfehlung + z.bestand + z.eigen).toBe(z.gesamt);
  });
});
