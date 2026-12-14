// Gleichmäßig über die Woche liefern und Bestellung aufteilen (Ole, 14.12.2026).
import { describe, expect, it } from "vitest";
import { berlinWochentag, tagesZiel } from "@/lib/ppl/verteilung";
import { betragTeilen } from "@/lib/ppl/bestellung-aufteilen";

describe("Tagesziel", () => {
  it("10 offen am Montag: 2 je Tag; Donnerstag 3 offen: 2; ab Freitag kein Deckel", () => {
    expect(tagesZiel(10, 1)).toBe(2);
    expect(tagesZiel(9, 2)).toBe(3);
    expect(tagesZiel(3, 4)).toBe(2);
    expect(tagesZiel(4, 5)).toBeNull();
    expect(tagesZiel(4, 6)).toBeNull();
    expect(tagesZiel(0, 1)).toBeNull();
  });
  it("Wochentag in Berlin", () => {
    expect(berlinWochentag(new Date("2026-12-14T10:00:00Z"))).toBe(1);
    expect(berlinWochentag(new Date("2026-12-13T23:30:00Z"))).toBe(1); // Sonntag 23:30 UTC = Montag 0:30 Berlin
    expect(berlinWochentag(new Date("2026-12-18T12:00:00Z"))).toBe(5);
  });
});

describe("Betrag teilen", () => {
  it("anteilig, Summe bleibt gleich", () => {
    expect(betragTeilen(1050, 30, 10)).toEqual([350, 700]);
    const [a, b] = betragTeilen(100, 3, 1);
    expect(a + b).toBeCloseTo(100, 2);
  });
});

import { mengenJeWoche } from "@/lib/ppl/bestellung-aufteilen";
import { lieferWochenSatz } from "@/components/offer-document";

describe("Lieferung über mehrere Wochen (Ole, 14.12.2026)", () => {
  it("57 über 4 Wochen: 15, 14, 14, 14", () => {
    expect(mengenJeWoche(57, 4)).toEqual([15, 14, 14, 14]);
    expect(mengenJeWoche(3, 4)).toEqual([1, 1, 1]);
  });
  it("Satz im Angebot ohne Gedankenstriche, leer bei einer Woche", () => {
    expect(lieferWochenSatz({ pplWochen: 4 }, 57)).toBe(" Geliefert über 4 Wochen, je etwa 14 Leads, gleichmäßig verteilt.");
    expect(lieferWochenSatz({ pplWochen: null }, 57)).toBe("");
    expect(lieferWochenSatz({ pplWochen: 4 }, 57)).not.toMatch(/[–—]/);
  });
});

import { ersteBestellungTitel, ihreErsteBestellung, ersteWocheVertragszeile } from "@/lib/ppl/erste-woche-shared";

describe("Überschriften bei mehreren Lieferwochen", () => {
  it("„Leads für 4 Wochen“ statt „Erste Woche“", () => {
    expect(ersteBestellungTitel(false, 4)).toBe("Leads für 4 Wochen");
    expect(ersteBestellungTitel(true, null)).toBe("Erste Bestellung");
    expect(ihreErsteBestellung(false, 4)).toBe("Ihre Leads für 4 Wochen");
    const z = ersteWocheVertragszeile({ productKey: "Privatschutz", price: 35, quantity: 57, wochen: 4, name: "Privatschutz", autoRenew: false }, true);
    expect(z).toMatch(/^Leads für 4 Wochen: 57 Leads/);
    expect(z).toContain("Geliefert über 4 Wochen");
    expect(z).not.toMatch(/[–—]/);
  });
});

import { contractProvision } from "@/lib/provision";

describe("Provision laut Abrechnung (Ole, 14.12.2026)", () => {
  it("von Hand eingetragen geht vor der Schätzung, ohne Bestand bleibt die Schätzung", () => {
    const geschaetzt = contractProvision({ sparte: "haftpflicht", premium: 480 });
    const p = contractProvision({ sparte: "haftpflicht", premium: 480, provisionManuell: 250 });
    expect(p.manuell).toBe(true);
    expect(p.abschluss).toBe(250);
    expect(p.trailPerYear).toBe(geschaetzt.trailPerYear);
    const b = contractProvision({ sparte: "haftpflicht", premium: 480, provisionManuell: 250, bestandManuell: 40 });
    expect(b.trailPerYear).toBe(40);
    expect(contractProvision({ sparte: "haftpflicht", premium: 480, provisionManuell: 250, status: "storniert" }).abschluss).toBe(0);
    expect(geschaetzt.manuell).toBeUndefined();
  });
});
