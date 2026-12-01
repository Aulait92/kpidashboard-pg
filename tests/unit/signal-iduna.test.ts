import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  extractAgencyContact,
  findImpressumLink,
  isCorporatePhone,
  isSignalIdunaContact,
  isSignalIdunaHq,
  mergeAgencyContacts,
  signalIdunaPages,
  signalIdunaSlug,
} from "@/lib/vertrieb/signal-iduna";
import { addressFill, applySignalIdunaFindings, fetchSignalIdunaFindings } from "@/lib/vertrieb/signal-iduna-server";
import { extractAddress } from "@/lib/vertrieb/address-enrich";
import { isCorporateImprint } from "@/lib/vertrieb/contact-enrich";
import { htmlToText } from "@/lib/impressum";

const fixture = (name: string) => readFileSync(path.join(__dirname, "../fixtures/signal-iduna", name), "utf8");

describe("Signal Iduna: Kontakt erkennen und Agenturseite ableiten", () => {
  it("Versicherer, Konzern-E-Mail oder Agenturseite", () => {
    expect(isSignalIdunaContact({ insurer: "Signal Iduna" })).toBe(true);
    expect(isSignalIdunaContact({ insurer: "SIGNAL IDUNA" })).toBe(true);
    expect(isSignalIdunaContact({ email: "levent.balkan@signal-iduna.net" })).toBe(true);
    expect(isSignalIdunaContact({ url: "https://signal-iduna-agentur.de/levent.balkan/" })).toBe(true);
    expect(isSignalIdunaContact({ insurer: "Allianz", email: "max.muster@allianz.de" })).toBe(false);
  });

  it("Kennung aus gespeicherter Website, sonst aus der E-Mail", () => {
    expect(signalIdunaSlug({ email: "levent.balkan@signal-iduna.net" })).toBe("levent.balkan");
    expect(signalIdunaSlug({ url: "https://www.signal-iduna.de/levent.balkan/impressum/", email: "info@agentur.de" })).toBe("levent.balkan");
    expect(signalIdunaSlug({ url: "https://signal-iduna-agentur.de/levent.balkan/impressum/?advnr=123", email: null })).toBe("levent.balkan");
    // Konzernseiten und Sammeladressen sind keine Agenturseiten
    expect(signalIdunaSlug({ url: "https://www.signal-iduna.de/versicherungen/", email: "info@signal-iduna.de" })).toBeNull();
    expect(signalIdunaSlug({ email: "max.muster@gmail.com" })).toBeNull();
  });

  it("Seiten: Agenturseite zuerst, signal-iduna.de als Ersatz", () => {
    expect(signalIdunaPages("levent.balkan").map((p) => p.impressum)).toEqual([
      "https://signal-iduna-agentur.de/levent.balkan/impressum/",
      "https://www.signal-iduna.de/levent.balkan/impressum/",
    ]);
  });

  it("Impressum-Link der Agentur mit Vermittlernummer", () => {
    expect(findImpressumLink(fixture("agentur-start.html"), "https://signal-iduna-agentur.de/max.muster/")).toBe(
      "https://signal-iduna-agentur.de/max.muster/impressum/?advnr=1234567",
    );
  });
});

describe("Signal Iduna: Agenturseite lesen", () => {
  it("Startseite: Telefon, Mobil (auch WhatsApp), Adresse aus schema.org; Fax und Konzernnummern nicht", () => {
    const c = extractAgencyContact(fixture("agentur-start.html"));
    expect(c.phones.map((p) => [p.e164, p.label])).toEqual([
      ["+492345678900", "Telefon"],
      ["+491701234567", "WhatsApp"],
    ]);
    expect(c).toMatchObject({ street: "Kortumstraße 12", zip: "44787", city: "Bochum" });
  });

  it("Agentur-Impressum mit Versicherer, Vorstand und Aufsichtsrat: Agenturwerte statt nichts", () => {
    const html = fixture("agentur-impressum.html");
    // Genau daran scheiterte die allgemeine Anreicherung (alles verworfen)
    expect(isCorporateImprint(htmlToText(html))).toBe(true);
    const c = extractAgencyContact(html);
    expect(c.phones.map((p) => p.e164)).toEqual(["+494161554433", "+4915122334455"]);
    expect(c.phones[1].label).toBe("Mobil");
    expect(c).toMatchObject({ street: "Am Markt 3", zip: "21614", city: "Buxtehude" });
  });

  it("Konzern-Impressum: keine Nummer, keine Adresse", () => {
    const c = extractAgencyContact(fixture("konzern-impressum.html"));
    expect(c.phones).toEqual([]);
    expect(c.zip).toBeNull();
  });

  it("Text ohne Links: Telefon, Tel., Mobil, WhatsApp, Handy", () => {
    const c = extractAgencyContact(
      "<p>Musterweg 5<br>50667 Köln</p><p>Telefon: 0221 / 123 45-6 · Fax: 0221 / 123 45-7</p><p>Handy 0160 9876543</p><p>WhatsApp: +49 171 2223334</p>",
    );
    expect(c.phones.map((p) => [p.e164, p.label])).toEqual([
      ["+49221123456", "Telefon"],
      ["+491609876543", "Mobil"],
      ["+491712223334", "WhatsApp"],
    ]);
    expect(c).toMatchObject({ street: "Musterweg 5", zip: "50667", city: "Köln" });
  });

  it("Konzernsitz und Konzernnummern erkennen", () => {
    expect(isSignalIdunaHq({ street: "Joseph-Scherer-Straße 3", zip: "44139" })).toBe(true);
    expect(isSignalIdunaHq({ street: "Neue Rabenstraße 15-19", zip: "20354" })).toBe(true);
    expect(isSignalIdunaHq({ street: "Kortumstraße 12", zip: "44787" })).toBe(false);
    expect(isCorporatePhone("0231 135-0")).toBe(true);
    expect(isCorporatePhone("+49 40 4124-0")).toBe(true);
    expect(isCorporatePhone("0800 2 135 135")).toBe(true);
    expect(isCorporatePhone("0234 5678900")).toBe(false);
  });

  it("extractAddress überspringt den Konzernsitz und sucht weiter", () => {
    const t = "SIGNAL IDUNA\nJoseph-Scherer-Straße 3\n44139 Dortmund\nAgentur Muster\nHauptstraße 1\n12345 Musterstadt";
    expect(extractAddress(t).zip).toBe("44139");
    expect(extractAddress(t, { skipAddress: isSignalIdunaHq })).toMatchObject({ street: "Hauptstraße 1", zip: "12345", city: "Musterstadt" });
  });

  it("Seiten zusammenführen: Nummern vereinigt, erste Adresse", () => {
    const m = mergeAgencyContacts([extractAgencyContact(fixture("agentur-start.html")), extractAgencyContact(fixture("agentur-impressum.html"))]);
    expect(m.phones).toHaveLength(4);
    expect(m.zip).toBe("44787");
  });
});

describe("Signal Iduna: abrufen und eintragen", () => {
  it("liest Startseite und Impressum laut Link, signal-iduna.de nur bei Bedarf", async () => {
    const seen: string[] = [];
    const pages: Record<string, string> = {
      "https://signal-iduna-agentur.de/max.muster/": fixture("agentur-start.html"),
      "https://signal-iduna-agentur.de/max.muster/impressum/?advnr=1234567": fixture("agentur-impressum.html"),
    };
    const f = await fetchSignalIdunaFindings("max.muster", { delayMs: 0, fetch: async (u) => (seen.push(u), pages[u] ?? null) });
    expect(seen).toEqual(Object.keys(pages));
    expect(f.sourceUrl).toBe("https://signal-iduna-agentur.de/max.muster/");
    expect(f.found.phones.length).toBeGreaterThanOrEqual(2);
  });

  it("Seite nicht erreichbar: weiter mit signal-iduna.de, keine Ausnahme", async () => {
    const seen: string[] = [];
    const f = await fetchSignalIdunaFindings("x.y", {
      delayMs: 0,
      fetch: async (u) => {
        seen.push(u);
        if (u.includes("agentur")) throw new Error("timeout");
        return u.endsWith("/impressum/") ? fixture("konzern-impressum.html") : null;
      },
    });
    expect(seen).toHaveLength(4);
    expect(f.found.phones).toEqual([]);
    expect(f.sourceUrl).toBeNull();
  });

  it("Adresse nur in leere Felder, nie mit anderer PLZ mischen", () => {
    const f = { street: "Kortumstraße 12", zip: "44787", city: "Bochum" };
    expect(addressFill({ street: null, zip: null, city: null }, f)).toEqual(f);
    expect(addressFill({ street: null, zip: "44787", city: "Bochum" }, f)).toEqual({ street: "Kortumstraße 12" });
    expect(addressFill({ street: null, zip: "10115", city: null }, f)).toEqual({});
  });

  it("Probelauf: erste Nummer Haupt, bekannte und entfernte nicht", async () => {
    const found = extractAgencyContact(fixture("agentur-impressum.html"));
    const base = { id: "c1", name: "Erika Beispiel", street: null, zip: null, city: null, detectedData: null, phones: [] };
    const a = await applySignalIdunaFindings({ ...base, phone: null }, { found, sourceUrl: "x", pages: [] }, { dryRun: true });
    expect(a.phones.map((p) => p.result)).toEqual(["main", "added"]);
    expect(a.addressFields).toEqual(["zip", "city", "street"]);
    const b = await applySignalIdunaFindings(
      { ...base, phone: "04161 554433", detectedData: { removed: ["+4915122334455"] } },
      { found, sourceUrl: "x", pages: [] },
      { dryRun: true },
    );
    expect(b.phones.map((p) => p.result)).toEqual(["known", "known"]);
  });
});
