import { describe, expect, it } from "vitest";
import {
  ausgeblendetWhere,
  eingangKurz,
  phaseBlendetAus,
  frischUnberuehrt,
  istZuTun,
  kontaktAnsicht,
  kontakteZeitraumWhere,
  verloreneModus,
  verloreneStandard,
  verloreneWhere,
  zuTunRang,
} from "@/lib/kontakt-liste";
import { LOST_STATUSES } from "@/lib/lead-lost";

describe("Verlorene ausblenden (Ole, 08.12.2026)", () => {
  it("ohne Parameter ausgeblendet, außer bei Suche, verlorener Phase und Verlust-Filter", () => {
    expect(verloreneModus(undefined)).toBe("aus");
    expect(verloreneModus("")).toBe("aus");
    expect(verloreneModus(null, { suche: true })).toBe("zeigen");
    expect(verloreneModus(null, { verlorenePhase: true })).toBe("zeigen");
    expect(verloreneStandard({ suche: true })).toBe("zeigen");
    expect(verloreneStandard()).toBe("aus");
  });

  it("Parameter gewinnt (bleibt beim Neuladen), unbekannte Werte fallen auf den Standard", () => {
    expect(verloreneModus("zeigen")).toBe("zeigen");
    expect(verloreneModus("nur")).toBe("nur");
    expect(verloreneModus("aus", { suche: true })).toBe("aus");
    expect(verloreneModus("quatsch")).toBe("aus");
    // Filter aus „Warum Leads verloren gehen“ zeigt immer Verlorene
    expect(verloreneModus("aus", { verlustFilter: true })).toBe("zeigen");
  });

  it("Bedingung: Kein Interesse und Disqualifiziert (auch Alt-Werte) sind verloren, NULL-Status bleibt sichtbar", () => {
    expect(verloreneWhere("zeigen")).toEqual({});
    expect(verloreneWhere("nur")).toEqual({ status: { in: [...LOST_STATUSES] } });
    expect(LOST_STATUSES).toEqual(expect.arrayContaining(["Kein Interesse", "Disqualifiziert", "Disqualified", "Nicht qualifiziert"]));
    const aus = verloreneWhere("aus") as { OR: { AND?: { OR?: unknown[] }[] }[] };
    const offen = aus.OR[0].AND!;
    expect(offen[0].OR).toContainEqual({ status: null });
    expect(offen[0].OR).toContainEqual({ NOT: { status: { in: [...LOST_STATUSES, "Abschluss"] } } });
    // wartende Antwort im Chat: bleibt sichtbar
    expect(aus.OR).toContainEqual({ conversations: { some: { needsAttention: true } } });
  });
});

describe("Nur offene Kontakte: auch Abschlüsse ausblenden (Ole, 19.12.2026)", () => {
  it("„aus“ blendet Status Abschluss und gesetztes Abschlussdatum aus", () => {
    const aus = verloreneWhere("aus") as { OR: { AND?: unknown[] }[] };
    expect(aus.OR[0].AND).toContainEqual({ closedAt: null });
    expect(JSON.stringify(aus.OR[0])).toContain("Abschluss");
  });
  it("fällige Wiedervorlage (z. B. Police beim Kunden) bleibt sichtbar, ohne Datum keine solche Ausnahme", () => {
    const bis = new Date("2026-12-19T23:59:59+01:00");
    expect((verloreneWhere("aus", bis) as { OR: unknown[] }).OR).toContainEqual({ followUpAt: { lte: bis } });
    expect((verloreneWhere("aus") as { OR: unknown[] }).OR).toHaveLength(2);
  });
  it("„nur“ zeigt weiter nur Verlorene, alte Links mit verlorene=aus|zeigen|nur gelten weiter", () => {
    expect(verloreneWhere("nur")).toEqual({ status: { in: [...LOST_STATUSES] } });
    expect(verloreneModus("aus")).toBe("aus");
    expect(verloreneModus("zeigen")).toBe("zeigen");
    expect(verloreneModus("nur")).toBe("nur");
  });
  it("Suche, Phase Abschluss/Kein Interesse und der Filter „Weiteres Produkt anbieten“ zeigen alle", () => {
    expect(verloreneModus(null, { suche: true })).toBe("zeigen");
    expect(phaseBlendetAus(["Abschluss"])).toBe(true);
    expect(phaseBlendetAus(["Kein Interesse"])).toBe(true);
    expect(phaseBlendetAus(["Termin vereinbart"])).toBe(false);
    expect(phaseBlendetAus(undefined)).toBe(false);
    expect(verloreneModus("aus", { crossSell: true })).toBe("zeigen");
  });
  it("ausgeblendet = verloren oder gewonnen", () => {
    expect(ausgeblendetWhere()).toEqual({ OR: [{ status: { in: [...LOST_STATUSES, "Abschluss"] } }, { closedAt: { not: null } }] });
  });
});

const now = new Date("2026-11-19T15:00:00+01:00");
const vor = (min: number) => new Date(now.getTime() - min * 60_000);

describe("eingangKurz", () => {
  it("zeigt frische Leads relativ", () => {
    expect(eingangKurz(vor(0.5), now)).toBe("gerade eben");
    expect(eingangKurz(vor(4), now)).toBe("vor 4 Min.");
    expect(eingangKurz(vor(59), now)).toBe("vor 59 Min.");
    expect(eingangKurz(vor(3 * 60 + 10), now)).toBe("vor 3 Std.");
  });
  it("ältere als Tag", () => {
    expect(eingangKurz(new Date("2026-11-19T01:00:00+01:00"), now)).toBe("heute");
    expect(eingangKurz(new Date("2026-11-18T09:00:00+01:00"), now)).toBe("gestern");
    expect(eingangKurz(new Date("2026-11-10T09:00:00+01:00"), now)).toBe("10.11.");
    expect(eingangKurz(new Date("2025-12-30T09:00:00+01:00"), now)).toBe("30.12.2025");
  });
  it("heute, aber länger als 12 Stunden her", () => {
    const spaet = new Date("2026-11-19T23:30:00+01:00");
    expect(eingangKurz(new Date("2026-11-19T00:10:00+01:00"), spaet)).toBe("heute");
  });
});

describe("Zu erledigen", () => {
  const basis = { createdAt: vor(3 * 24 * 60), reached: true, closedAt: null, status: "Erreicht" };
  it("frisch und unberührt nur unter 24 Stunden", () => {
    expect(frischUnberuehrt({ ...basis, reached: false, status: "Neuer Lead", createdAt: vor(10) }, now)).toBe(true);
    expect(frischUnberuehrt({ ...basis, reached: false, status: "Neuer Lead", createdAt: vor(25 * 60) }, now)).toBe(false);
    expect(frischUnberuehrt({ ...basis, createdAt: vor(10) }, now)).toBe(false);
  });
  it("gehört dazu bei Antwort, Ergebnis, fälliger Wiedervorlage, Rückruf, ohne Schritt", () => {
    expect(istZuTun(basis, now)).toBe(false);
    expect(istZuTun({ ...basis, waiting: true }, now)).toBe(true);
    expect(istZuTun({ ...basis, resultMissing: true }, now)).toBe(true);
    expect(istZuTun({ ...basis, followUpAt: new Date("2026-11-19T20:00:00+01:00").toISOString() }, now)).toBe(true);
    expect(istZuTun({ ...basis, followUpAt: new Date("2026-11-20T09:00:00+01:00").toISOString() }, now)).toBe(false);
    expect(istZuTun({ ...basis, callback: true }, now)).toBe(true);
    expect(istZuTun({ ...basis, noNextStep: true }, now)).toBe(true);
    // frischer Lead ohne Kontakt gehört dazu, außer der Assistent schreibt schon
    const frisch = { ...basis, reached: false, status: "Neuer Lead", createdAt: vor(4) };
    expect(istZuTun(frisch, now)).toBe(true);
    expect(istZuTun({ ...frisch, botActive: true }, now)).toBe(false);
  });
  it("Rang: Antwort wartet vor neuem Lead vor Ergebnis vor Wiedervorlage", () => {
    const liste = [
      { k: "rest", ...basis, noNextStep: true },
      { k: "wv", ...basis, followUpAt: vor(60).toISOString() },
      { k: "neu", ...basis, reached: false, status: "Neuer Lead", createdAt: vor(5), noNextStep: true },
      { k: "erg", ...basis, resultMissing: true },
      { k: "antwort", ...basis, waiting: true },
    ];
    expect(liste.sort((a, b) => zuTunRang(a, now) - zuTunRang(b, now)).map((x) => x.k)).toEqual(["antwort", "neu", "erg", "wv", "rest"]);
  });
});

describe("Standardansicht", () => {
  it("ohne Parameter „Zu erledigen“, mit Suche oder Filter alle, sonst wie gewählt", () => {
    expect(kontaktAnsicht("")).toBe("zu-tun");
    expect(kontaktAnsicht(undefined)).toBe("zu-tun");
    expect(kontaktAnsicht("", { suche: true })).toBe("alle");
    expect(kontaktAnsicht("", { filter: true })).toBe("alle");
    expect(kontaktAnsicht("alle")).toBe("alle");
    expect(kontaktAnsicht("ohne-schritt")).toBe("ohne-schritt");
  });
});

describe("kontakteZeitraumWhere", () => {
  it("eine Zeitraum-Bedingung für Liste und alle Zähler (Wochentest 02.12.2026)", () => {
    const range = { from: new Date("2026-11-02T00:00:00+01:00"), to: new Date("2026-12-02T23:59:59+01:00") };
    const w = kontakteZeitraumWhere(range);
    expect(w).toEqual({ createdAt: { gte: range.from, lte: range.to } });
    // Kontakt aus dem Oktober fällt heraus, einer aus dem Zeitraum bleibt
    const passt = (d: Date) => d >= w.createdAt.gte && d <= w.createdAt.lte;
    expect(passt(new Date("2026-10-20T10:00:00+02:00"))).toBe(false);
    expect(passt(new Date("2026-11-20T10:00:00+01:00"))).toBe(true);
  });
});
