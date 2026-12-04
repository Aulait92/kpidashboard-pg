// Mehrere Produkte in der ersten Bestellung eines Angebots (Ole, 04.12.2026): Helfer, Prüfung (höchstens 5, Produkt +
// Bezeichnung nur einmal), Vertragszeile, Zeile am Annahmeknopf, Angebotsmail, Angebotsdokument, Formularwerte.
// Alte Angebote mit einem Produkt: Texte exakt wie vorher.
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  ERSTE_BESTELLUNG_MAX_PRODUKTE,
  ersteBestellungen,
  ersteBestellungenFehler,
  ersteBestellungFaellig,
  ersteBestellungMailzeile,
  ersteBestellungSumme,
  ersteBestellungVertragszeile,
  ersteWocheFaellig,
  ersteWocheMailzeile,
  ersteWocheVertragszeile,
  weitereErsteBestellungenAus,
} from "@/lib/ppl/erste-woche-shared";
import { contractSummaryLines, type ContractSummaryInput } from "@/lib/vertrag-laufzeit";
import { offerSummaryInput } from "@/lib/offers";
import { OfferDocument, type OfferDoc } from "@/components/offer-document";
import { entwurfZuFormWerte, formWerteZuInput, standardFormWerte, type OfferEntwurf } from "@/lib/offer-form-werte";
import { hatGedankenstrich } from "@/lib/gedankenstriche";

const nb = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const text = (html: string) => nb(html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'")).replace(/\s+/g, " ");

const katze = { productKey: "TKV-Katze", name: "TKV-Katze", price: 17, quantity: 30, autoRenew: true };
const spar = { productKey: "Kindersparplan", name: "Kindersparplan", price: 20, quantity: 20, autoRenew: true };
const alt = { package: "ppl_software", pplProductKey: "TKV-Katze", pplLabel: null, pplPrice: 17, pplQuantity: 30 };

describe("ersteBestellungen", () => {
  it("altes Angebot mit einem Produkt: genau dieses, ohne weitere", () => {
    expect(ersteBestellungen(alt)).toEqual([{ productKey: "TKV-Katze", label: null, price: 17, quantity: 30 }]);
    expect(ersteBestellungen({ ...alt, pplWeitere: null })).toHaveLength(1);
    expect(ersteBestellungen({ ...alt, pplWeitere: [] })).toHaveLength(1);
  });
  it("erstes und weitere in Reihenfolge; Ungültiges fällt weg", () => {
    const l = ersteBestellungen({
      ...alt,
      pplWeitere: [{ productKey: "Sterbegeld", label: "Bayern", price: "25", quantity: 10 }, { productKey: "", price: 5 }, { productKey: "X", price: 0 }, "kaputt", { productKey: "Privatschutz", price: 30 }],
    });
    expect(l.map((w) => [w.productKey, w.label, w.price, w.quantity])).toEqual([
      ["TKV-Katze", null, 17, 30],
      ["Sterbegeld", "Bayern", 25, 10],
      ["Privatschutz", null, 30, 20],
    ]);
  });
  it("ohne erstes Produkt oder falsches Paket: keine (weitere zählen nicht allein)", () => {
    expect(ersteBestellungen({ ...alt, pplProductKey: null, pplWeitere: [{ productKey: "Sterbegeld", price: 25, quantity: 10 }] })).toEqual([]);
    expect(ersteBestellungen({ ...alt, package: "software", pplWeitere: [{ productKey: "Sterbegeld", price: 25, quantity: 10 }] })).toEqual([]);
  });
  it("höchstens 4 weitere", () => {
    expect(weitereErsteBestellungenAus(Array.from({ length: 7 }, (_, i) => ({ productKey: `P${i}`, price: 10, quantity: 5 })))).toHaveLength(ERSTE_BESTELLUNG_MAX_PRODUKTE - 1);
  });
});

describe("ersteBestellungenFehler", () => {
  it("Produkt + Bezeichnung nur einmal (ohne Groß/Klein); gleiches Produkt mit anderer Bezeichnung geht", () => {
    expect(ersteBestellungenFehler([{ productKey: "TKV-Katze", label: null }, { productKey: "Sterbegeld", label: null }])).toBeNull();
    expect(ersteBestellungenFehler([{ productKey: "TKV-Katze", label: null }, { productKey: "tkv-katze ", label: "" }])).toMatch(/TKV-Katze steht doppelt/);
    expect(ersteBestellungenFehler([{ productKey: "PKV-Tarifoptimierung", label: "Bayern" }, { productKey: "PKV-Tarifoptimierung", label: "NRW" }])).toBeNull();
    expect(ersteBestellungenFehler([{ productKey: "PKV-Tarifoptimierung", label: "Bayern" }, { productKey: "PKV-Tarifoptimierung", label: "bayern" }])).toMatch(/doppelt/);
  });
  it("höchstens 5 Produkte", () => {
    const l = Array.from({ length: 6 }, (_, i) => ({ productKey: `P${i}`, label: null }));
    expect(ersteBestellungenFehler(l.slice(0, 5))).toBeNull();
    expect(ersteBestellungenFehler(l)).toMatch(/Höchstens 5 Produkte/);
  });
});

describe("Texte mit mehreren Produkten", () => {
  it("ein Produkt: exakt wie bisher", () => {
    expect(ersteBestellungVertragszeile([katze])).toBe(ersteWocheVertragszeile(katze));
    expect(ersteBestellungVertragszeile([katze], true)).toBe(ersteWocheVertragszeile(katze, true));
    expect(ersteBestellungFaellig([katze])).toEqual(ersteWocheFaellig(katze));
    expect(ersteBestellungMailzeile([katze], false)).toBe(ersteWocheMailzeile(katze, false));
  });
  it("Vertragszeile: je Produkt Menge, Preis, Summe und Steuer; Summe zusammen; je Produkt eigene Rechnung", () => {
    expect(nb(ersteBestellungVertragszeile([katze, spar]))).toBe(
      "Erste Woche: 30 Leads TKV-Katze zu je 17,00 €, zusammen 510,00 €, umsatzsteuerfrei nach § 4 Nr. 11 UStG für geprüfte Versicherungsvermittler (sonst zzgl. 19 % USt.); 20 Leads Kindersparplan zu je 23,80 €, zusammen 476,00 € inkl. 19 % USt. Zusammen 986,00 €, je Produkt eine eigene Rechnung, Abbuchung zum Start, nach Prüfung Ihrer Registernummer. Danach jede Woche dieselben Mengen, in der App jederzeit änderbar.",
    );
    const einmal = ersteBestellungVertragszeile([{ ...katze, autoRenew: false }, { ...spar, autoRenew: false }], true);
    expect(einmal).toMatch(/^Erste Bestellung: /);
    expect(einmal).toContain("Abbuchung zum Lieferstart");
    expect(einmal).toContain("Einmalig, ohne automatische Wiederholung.");
    expect(hatGedankenstrich(einmal)).toBe(false);
  });
  it("Summe = Summe der Einzelbeträge (je Produkt wie abgebucht); gemeinsame Steuer nur, wenn gleich", () => {
    expect(ersteBestellungSumme([katze, spar])).toEqual({ summe: 986, leads: 50, steuer: null });
    expect(ersteBestellungSumme([katze, { ...katze, productKey: "Sterbegeld", price: 25, quantity: 10 }])).toEqual({ summe: 760, leads: 40, steuer: "steuerfrei_4_11" });
  });
  it("Zeile am Annahmeknopf und Angebotsmail (Sie/Du)", () => {
    const f = ersteBestellungFaellig([katze, spar]);
    expect(nb(`${f.label}${f.betrag}${f.zusatz}`)).toBe("Erste Woche: 986,00 € (50 Leads, 2 Produkte), Abbuchung zum Start, nach Prüfung Ihrer Registernummer");
    const sie = nb(ersteBestellungMailzeile([katze, spar], false));
    expect(sie).toContain("; 20 Leads Kindersparplan zu je 23,80 €");
    expect(sie).toContain("Zusammen 986,00 €. Die Anzahl je Produkt wählen Sie bei der Annahme");
    expect(ersteBestellungMailzeile([katze, spar], true)).toContain("wählst du");
    expect(hatGedankenstrich(sie)).toBe(false);
  });
});

describe("Zusammenfassung und Angebotsdokument", () => {
  const base: ContractSummaryInput = { term: "none", startIso: "2026-12-01", setup: 0, monthlyTotal: 349, intro: null, annual: false, freeMonths: 0, paket: "ppl_software" };
  it("contractSummaryLines: ohne weitere wie bisher, mit weiteren ein gemeinsamer Punkt", () => {
    const ein = contractSummaryLines({ ...base, ersteWoche: katze });
    expect(ein).toContain(ersteWocheVertragszeile(katze));
    const zwei = contractSummaryLines({ ...base, ersteWoche: katze, ersteWocheWeitere: [spar] });
    expect(zwei).toContain(ersteBestellungVertragszeile([katze, spar]));
    expect(zwei.filter((l) => l.startsWith("Erste Woche"))).toHaveLength(1);
  });
  it("offerSummaryInput: gewählte Anzahl je Produkt, Wiederholung für alle", () => {
    const offer = { ...alt, pplAutoRenew: true, pplWeitere: [{ productKey: "Kindersparplan", label: null, price: 20, quantity: 10 }], term: "none", startDate: null, setupFee: 0, introMonthlyFee: null, introMonths: null, annualPrepay: false, annualFreeMonths: null, monthlyFee: 349, seats: null, seatsIncluded: null, seatMonthly: null, bestandMonthly: null };
    const s = offerSummaryInput(offer as unknown as Parameters<typeof offerSummaryInput>[0], { ersteWoche: { quantity: 25, quantities: [25, 40], autoRenew: false } });
    expect(s.ersteWoche).toMatchObject({ productKey: "TKV-Katze", quantity: 25, autoRenew: false });
    expect(s.ersteWocheWeitere).toEqual([{ productKey: "Kindersparplan", name: "Kindersparplan", price: 20, quantity: 40, autoRenew: false }]);
    const alleinAlt = offerSummaryInput({ ...offer, pplWeitere: null } as unknown as Parameters<typeof offerSummaryInput>[0]);
    expect(alleinAlt.ersteWocheWeitere).toBeUndefined();
  });
  it("Angebotsdokument: Deckblatt mit Summe, Leistungsteil je Produkt, fällig mit beiden", () => {
    const doc = {
      number: "PG-2026-0701",
      version: 1,
      status: "sent",
      contactName: "Paula Pay",
      company: "Agentur Pay",
      street: null,
      zip: null,
      city: null,
      package: "ppl_software",
      vermittlerTyp: "vertreter",
      term: "none",
      products: [],
      setupFee: 0,
      monthlyFee: 349,
      softwareFee: 349,
      introMonthlyFee: null,
      introMonths: null,
      specialTerms: null,
      startDate: new Date("2026-12-01T12:00:00Z"),
      validUntil: new Date("2026-12-03T12:00:00Z"),
      createdAt: new Date("2026-11-19T16:00:00Z"),
      acceptedAt: null,
      acceptedName: null,
      termsUrl: null,
      dpaUrl: null,
      seats: 3,
      seatsIncluded: 3,
      seatMonthly: 49,
      bestandMonthly: null,
      annualPrepay: false,
      annualFreeMonths: null,
      customerChoosesTerm: true,
      customerChoosesStart: true,
      pplProductKey: "TKV-Katze",
      pplLabel: null,
      pplPrice: 17,
      pplQuantity: 30,
      pplWeitere: [{ productKey: "Kindersparplan", label: null, price: 20, quantity: 20 }],
    } as OfferDoc;
    const t = text(renderToStaticMarkup(createElement(OfferDocument, { offer: doc }))).split("Allgemeine Geschäftsbedingungen")[0];
    expect(t).toMatch(/Erste Woche 986,00 € 30 Leads TKV-Katze, 20 Leads Kindersparplan · Anzahl je Produkt wählen Sie bei der Annahme/);
    expect(t).toContain("30 Leads TKV-Katze à 17,00 €, zusammen 510,00 € umsatzsteuerfrei");
    expect(t).toContain("20 Leads Kindersparplan à 23,80 €, zusammen 476,00 € inkl. 19 % USt.");
    expect(t).toMatch(/Leads der ersten Woche: 986,00 € \(50 Leads, 2 Produkte\), je Produkt eine eigene Rechnung, Abbuchung zum Start/);
    expect(hatGedankenstrich(t)).toBe(false);
  });
});

describe("Formularwerte (Admin)", () => {
  it("neues Angebot ohne weitere Zeilen; weitere gehen in die Eingabe, leere fallen weg", () => {
    const w0 = standardFormWerte({ contactName: "A", company: "B", email: "a@b.de" }, null);
    expect(w0.wocheWeitere).toEqual([]);
    const w = { ...w0, pkg: "ppl_software" as const, term: "none" as const, wocheProdukt: "TKV-Katze", wochePreis: "17", wocheMenge: "30" };
    expect(formWerteZuInput(w, { referral: false, ueberweisungVerfuegbar: false }).weitereErsteBestellungen).toEqual([]);
    const mit = {
      ...w,
      wocheWeitere: [
        { produkt: "Kindersparplan", label: "", preis: "23,80", brutto: true, menge: "20" },
        { produkt: " ", label: "", preis: "", brutto: false, menge: "20" },
      ],
    };
    expect(formWerteZuInput(mit, { referral: false, ueberweisungVerfuegbar: false }).weitereErsteBestellungen).toEqual([{ productKey: "Kindersparplan", label: null, price: 20, quantity: 20 }]);
  });
  it("Entwurf bearbeiten: weitere Produkte kommen zurück ins Formular", () => {
    const o = {
      contactName: "A", company: null, email: null, street: null, zip: null, city: null, package: "ppl_software", vermittlerTyp: "vertreter", term: "none", products: [], setupFee: 0, monthlyFee: 349,
      introMonthlyFee: null, introMonths: null, specialTerms: null, isTest: false, startDate: null, billingDay: null, billingFreeStart: false, paymentInArrears: false, customerChoosesTerm: false,
      customerChoosesStart: true, customerChoosesProducts: false, seats: 3, bestandMonthly: null, empfehlungMonthly: null, annualPrepay: false, annualChoice: false, setupDiscount: null,
      allowPayLater: false, allowBankTransfer: false, bankTransferDays: 14, abschlussBonus: null, abschlussBonusBis: null, pplProductKey: "TKV-Katze", pplLabel: null, pplPrice: 17, pplQuantity: 30,
      pplWeitere: [{ productKey: "Sterbegeld", label: "Bayern", price: 25, quantity: 10 }], validUntil: new Date(Date.now() + 5 * 86_400_000),
    } as OfferEntwurf;
    expect(entwurfZuFormWerte(o, null).wocheWeitere).toEqual([{ produkt: "Sterbegeld", label: "Bayern", preis: "25", brutto: false, menge: "10" }]);
    expect(entwurfZuFormWerte({ ...o, pplWeitere: null }, null).wocheWeitere).toEqual([]);
  });
});
