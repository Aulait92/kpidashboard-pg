// Geführte Einrichtung in zwei Gruppen (Ole, 19.12.2026): Reihenfolge, Gruppen, Wiedereinstieg, Vorausfüllung.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  ANGABEN_TEILE,
  angabenNachbarn,
  angabenStart,
  bestaetigteTeile,
  einrichtungGruppen,
  erstinfoTeile,
  GEMEINSAM_KEYS,
  istGemeinsam,
  provisionKurz,
  pruefeAngabenTeil,
  SCHRITT_TITEL,
  SELBST_KEYS,
  schrittHref,
  schrittStelle,
} from "@/lib/einrichtung-ablauf";
import { CUSTOMER_SETUP_KEYS } from "@/lib/onboarding";
import { SETUP_STEPS } from "@/lib/selbst-einrichtung";

const s = (key: string, done = false) => ({ key, done });

describe("Gruppen", () => {
  it("Meta, WhatsApp, Kalender und Postfach machen wir gemeinsam, der Rest ist selbst", () => {
    expect([...GEMEINSAM_KEYS]).toEqual(["metaAccess", "whatsapp", "calendar", "mailbox"]);
    const g = einrichtungGruppen(["calendar", "app", "questionnaire", "whatsapp", "provision", "mailbox", "metaAccess", "erstinfo"].map((k) => s(k)));
    expect(g.gemeinsam.map((x) => x.key)).toEqual(["metaAccess", "whatsapp", "calendar", "mailbox"]);
    expect(g.selbst.map((x) => x.key)).toEqual(["questionnaire", "provision", "erstinfo", "app"]);
  });

  it("Selbst in Oles Reihenfolge: Angaben, Provisionen, Erstinformation, Service-Mails, Kranken/BU/Leben, Beratungsdoku, App", () => {
    const g = einrichtungGruppen(["app", "beratungsdoku", "policenGesundheit", "serviceMails", "erstinfo", "provision", "questionnaire"].map((k) => s(k)));
    expect(g.selbst.map((x) => x.key)).toEqual(["questionnaire", "provision", "erstinfo", "serviceMails", "policenGesundheit", "beratungsdoku", "app"]);
    expect(SELBST_KEYS.at(-1)).toBe("app");
  });

  it("„So arbeitet Ihr Assistent“ und „Einwände im Termin“ sind keine Einrichtungsschritte mehr", () => {
    const g = einrichtungGruppen([s("assistent"), s("einwaende"), s("questionnaire")]);
    expect(g.selbst.map((x) => x.key)).toEqual(["questionnaire"]);
    expect(CUSTOMER_SETUP_KEYS as readonly string[]).not.toContain("assistent");
    expect(CUSTOMER_SETUP_KEYS as readonly string[]).not.toContain("einwaende");
    expect(SETUP_STEPS.map((x) => x.key) as string[]).not.toContain("einwaende");
  });

  it("jeder Schritt hat einen Titel ohne Gedankenstrich", () => {
    for (const k of [...SELBST_KEYS, ...GEMEINSAM_KEYS]) {
      expect(SCHRITT_TITEL[k]).toBeTruthy();
      expect(SCHRITT_TITEL[k]).not.toMatch(/[–—]/);
    }
    expect(istGemeinsam("calendar")).toBe(true);
    expect(istGemeinsam("provision")).toBe(false);
  });
});

describe("Wiedereinstieg und Überspringen erledigter Schritte", () => {
  const selbst = [s("questionnaire", true), s("provision"), s("erstinfo", true), s("serviceMails"), s("app")];

  it("„Weiter machen“ führt zum ersten offenen Selbst-Schritt", () => {
    const g = einrichtungGruppen([...selbst, s("calendar")]);
    expect(g.naechster).toBe("provision");
    expect(g.selbstFertig).toBe(false);
    expect(g.minutenOffen).toBeGreaterThan(0);
  });

  it("nach einem Schritt geht es zum nächsten offenen weiter, erledigte werden übersprungen", () => {
    expect(schrittStelle(selbst, "provision")).toEqual({ nummer: 2, gesamt: 5, zurueck: "questionnaire", weiter: "serviceMails" });
    // Letzter offener: danach ein offener davor, sonst Übersicht
    expect(schrittStelle(selbst, "app").weiter).toBe("provision");
    expect(schrittStelle([s("questionnaire", true), s("app")], "app").weiter).toBeNull();
  });

  it("gemeinsame Schritte zählen nicht für „Ihr Teil ist erledigt“", () => {
    const g = einrichtungGruppen([s("questionnaire", true), s("app", true), s("whatsapp"), s("calendar")]);
    expect(g.selbstFertig).toBe(true);
    expect(g.naechster).toBeNull();
    expect(g.gemeinsamFertig).toBe(false);
  });

  it("Adressen je Bildschirm", () => {
    expect(schrittHref("questionnaire", "telefon")).toBe("/buyer/einrichtung?schritt=questionnaire&teil=telefon");
    expect(schrittHref(null)).toBe("/buyer/einrichtung");
  });
});

describe("Ihre Angaben: ein Bildschirm je Frage", () => {
  it("Reihenfolge, Webex-Link und „Was macht Ihre Agentur besonders?“ sind nicht dabei", () => {
    expect([...ANGABEN_TEILE]).toEqual(["name", "telefon", "anschrift", "register", "vorort", "ansprache"]);
    expect(angabenNachbarn("anschrift")).toEqual({ nummer: 3, gesamt: 6, zurueck: "telefon", weiter: "register" });
    expect(angabenNachbarn("ansprache").weiter).toBeNull();
  });

  it("Wiedereinstieg an der ersten unbestätigten Frage", () => {
    expect(angabenStart([])).toBe("name");
    expect(angabenStart(["name", "telefon"])).toBe("anschrift");
    expect(angabenStart([...ANGABEN_TEILE])).toBe("name");
    expect(bestaetigteTeile({ angabenTeile: ["name", "quatsch", "vorort"] })).toEqual(["name", "vorort"]);
    expect(bestaetigteTeile(null)).toEqual([]);
  });

  it("prüft jede Frage einzeln, Fehler mit nächster Handlung und ohne Gedankenstrich", () => {
    expect(pruefeAngabenTeil("name", { anrede: "Herr", name: " Max   Berger " })).toEqual({ ok: true, werte: { anrede: "Herr", name: "Max Berger" } });
    const fehler = [
      pruefeAngabenTeil("name", { anrede: "", name: "Max Berger" }),
      pruefeAngabenTeil("name", { anrede: "Frau", name: "Berger" }),
      pruefeAngabenTeil("telefon", { telefon: "12" }),
      pruefeAngabenTeil("anschrift", { anschrift: "" }),
      pruefeAngabenTeil("vorort", {}),
      pruefeAngabenTeil("ansprache", { ansprache: "ihr" }),
    ];
    for (const f of fehler) {
      expect(f.ok).toBe(false);
      if (!f.ok) expect(f.error).not.toMatch(/[–—]/);
    }
    expect(pruefeAngabenTeil("vorort", { vorOrt: "ja" })).toEqual({ ok: true, werte: { vorOrt: "ja" } });
    expect(pruefeAngabenTeil("anschrift", { anschrift: "Marienplatz 5\n80331 München", firma: " Agentur  Berger " })).toEqual({ ok: true, werte: { anschrift: "Marienplatz 5\n80331 München", firma: "Agentur Berger" } });
  });

  it("Termine: Telefon und Video immer an, gefragt wird nur nach vor Ort", () => {
    const src = readFileSync("src/app/buyer/einrichtung/actions.ts", "utf8");
    expect(src).toContain('saveTerminFormate(ob.customerId, { telefon: true, vorOrt: w.vorOrt === "ja" })');
  });
});

describe("Erstinformation Schritt für Schritt, Pflichtangaben vollständig", () => {
  it("Versicherer nur bei Vertretern, Bestätigung immer zuletzt", () => {
    expect(erstinfoTeile("makler")).toEqual(["status", "impressum", "ihk", "pflicht", "bestaetigen"]);
    expect(erstinfoTeile("vertreter")).toEqual(["status", "versicherer", "impressum", "ihk", "pflicht", "bestaetigen"]);
    expect(erstinfoTeile("mehrfachvertreter")).toContain("versicherer");
  });

  it("die Bestätigung schickt alle Pflichtfelder nach § 15 VersVermV an dieselbe Prüfung wie bisher", () => {
    const src = readFileSync("src/app/buyer/einrichtung/ablauf.tsx", "utf8");
    for (const f of ["status", "registerNummer", "name", "anschrift", "versicherer", "erlaubnis", "beratung", "verguetung", "ihk"]) expect(src).toContain(`name="${f}"`);
    expect(src).toContain("saveErstinfoAction");
  });
});

describe("Provisionen kurz", () => {
  it("zeigt den Satz in einer Zeile", () => {
    expect(provisionKurz({ kind: "percent", rate: 0.55, trail: 0.1, trailFromYear2: true, defaultPremium: 600 })).toBe("55 % Abschluss, 10 % Bestand ab dem 2. Jahr");
    expect(provisionKurz({ kind: "percent", rate: 0, trail: 0.05, defaultPremium: 600 })).toBe("5 % Bestand pro Jahr");
    expect(provisionKurz({ kind: "monthly", months: 9, fallbackAmount: 2500 })).toBe("9 Monatsbeiträge");
    expect(provisionKurz({ kind: "beitragssumme", promille: 25, trail: 0.015, defaultMonthly: 100, defaultYears: 30, haftungMonate: 60 })).toBe("25 ‰ der Beitragssumme, 1,5 % Bestand");
  });
});
