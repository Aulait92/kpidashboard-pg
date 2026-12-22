// Kindersparplan ohne Registerprüfung (Ole, 22.12.2026: „bei Kindersparplänen muss die Registernummer nicht geprüft
// werden“): reine Kindersparplan-Bestellung ohne Registernummer, ohne Wartezeit und ohne Prüfungstext; gemischte
// Angebote mit Prüfung (Texte wie bisher), dort wartet nur die Versicherungssparte. Dazu: kein doppelter Punkt nach
// „inkl. 19 % USt.“ in der Angebotsmail.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const m = vi.hoisted(() => ({
  orders: [] as { id: string; subscriptionId: string; periodStart: Date; periodEnd: Date; quantity: number; autoRenew: boolean; lieferWochen: number | null; createdAt: Date; subscription: { productKey: string } }[],
  kunde: { name: "Muster", stripeCustomerId: "cus_1", vermittlerGeprueftAt: null as Date | null, bestelltUeber: null },
  placed: [] as string[],
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    leadOrder: {
      findMany: async () => m.orders,
      findUnique: async () => null,
      update: async () => ({}),
    },
    customer: { findUnique: async () => m.kunde },
  },
}));
vi.mock("@/lib/billing", () => ({ billingEnabled: () => true, hasPaymentMethod: async () => true }));
vi.mock("@/lib/ppl/orders", () => ({
  placeOrder: async (o: { subscriptionId: string }) => {
    m.placed.push(o.subscriptionId);
    return { ok: true, orderId: `o_${o.subscriptionId}` };
  },
}));
vi.mock("@/lib/push", () => ({ sendToAdmins: async () => {} }));
vi.mock("@/lib/audit", () => ({ audit: async () => {} }));
vi.mock("@/lib/monitoring", () => ({ reportError: () => {} }));

import {
  ABBUCHUNG_OHNE_PRUEFUNG,
  KINDERSPAR_OHNE_PRUEFUNG_AB,
  bestellungOhnePruefung,
  ersteBestellungFaellig,
  ersteBestellungMailzeile,
  ersteBestellungVertragszeile,
  ersteWocheFaellig,
  ersteWocheMailzeile,
  ersteWocheVertragszeile,
  ohneRegisterpruefung,
} from "@/lib/ppl/erste-woche-shared";
import { wartendeFreigeben } from "@/lib/ppl/erste-woche";
import { ErsteWocheFelder } from "@/app/angebot/[token]/erste-woche-felder";
import { hatGedankenstrich } from "@/lib/gedankenstriche";

const nb = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const katze = { productKey: "TKV-Katze", name: "TKV-Katze", price: 17, quantity: 30, autoRenew: true };
const spar = { productKey: "Kindersparplan", name: "Kindersparplan", price: 20, quantity: 20, autoRenew: true };
const spar2 = { ...spar, name: "Kindersparplan Nord", quantity: 10 };

describe("ohneRegisterpruefung", () => {
  it("nur Kindersparplan: ohne Prüfung; gemischt, Versicherung oder leer: mit Prüfung", () => {
    expect(ohneRegisterpruefung([spar])).toBe(true);
    expect(ohneRegisterpruefung([spar, spar2])).toBe(true);
    expect(ohneRegisterpruefung([katze, spar])).toBe(false);
    expect(ohneRegisterpruefung([katze])).toBe(false);
    expect(ohneRegisterpruefung([])).toBe(false);
  });
  it("Bestellung: Kindersparplan ab der Umstellung, ältere wartende bleiben bei der Prüfung", () => {
    const neu = new Date(KINDERSPAR_OHNE_PRUEFUNG_AB.getTime() + 60_000);
    const alt = new Date(KINDERSPAR_OHNE_PRUEFUNG_AB.getTime() - 60_000);
    expect(bestellungOhnePruefung({ productKey: "Kindersparplan", createdAt: neu })).toBe(true);
    expect(bestellungOhnePruefung({ productKey: "Kindersparplan", createdAt: alt })).toBe(false);
    expect(bestellungOhnePruefung({ productKey: "TKV-Katze", createdAt: neu })).toBe(false);
  });
});

describe("Texte: nur Kindersparplan ohne Registerprüfung", () => {
  it("Vertragszeile, Zeile am Knopf und Angebotsmail (Sie und Du) ohne Registernummer", () => {
    const texte = [
      ersteWocheVertragszeile(spar),
      ersteWocheVertragszeile(spar, true),
      `${ersteWocheFaellig(spar).zusatz}`,
      ersteWocheMailzeile(spar, false),
      ersteWocheMailzeile(spar, true),
      ersteBestellungVertragszeile([spar, spar2]),
      ersteBestellungFaellig([spar, spar2]).zusatz,
      ersteBestellungMailzeile([spar, spar2], false),
      ersteBestellungMailzeile([spar, spar2], true),
    ];
    for (const t of texte) {
      expect(t).not.toMatch(/Registernummer|Prüfung/);
      expect(hatGedankenstrich(t)).toBe(false);
    }
    expect(nb(ersteWocheVertragszeile(spar))).toBe(
      `Erste Woche: 20 Leads Kindersparplan zu je 23,80 €, zusammen 476,00 € inkl. 19 % USt., eigene Rechnung, ${ABBUCHUNG_OHNE_PRUEFUNG}. Danach jede Woche dieselbe Menge, in der App jederzeit änderbar.`,
    );
    const f = ersteWocheFaellig(spar);
    expect(nb(`${f.label}${f.betrag}${f.zusatz}`)).toBe("Erste Woche: 476,00 € (20 Leads, inkl. 19 % USt.), abgebucht mit der Annahme");
    expect(nb(ersteWocheMailzeile(spar, false))).toBe(
      "Erste Woche: 20 Leads Kindersparplan zu je 23,80 €, zusammen 476,00 € inkl. 19 % USt. Die Anzahl wählen Sie bei der Annahme, abgebucht wird direkt danach.",
    );
    expect(nb(ersteWocheMailzeile(spar, true))).toMatch(/inkl\. 19 % USt\. Die Anzahl wählst du bei der Annahme, abgebucht wird direkt danach\.$/);
    expect(nb(ersteBestellungMailzeile([spar, spar2], true))).toMatch(/Die Anzahl je Produkt wählst du bei der Annahme, abgebucht wird direkt danach\.$/);
  });
  it("Annahmefeld ohne Registernummer", () => {
    const html = renderToStaticMarkup(
      createElement(ErsteWocheFelder, { produkte: [spar], softwareMonatlich: 349, registerVorschlag: null, qtys: [20], setQtys: () => {}, autoRenew: true, setAutoRenew: () => {} }),
    );
    expect(html).not.toContain('name="registerNr"');
    const mitKatze = renderToStaticMarkup(
      createElement(ErsteWocheFelder, { produkte: [katze, spar], softwareMonatlich: 349, registerVorschlag: null, qtys: [30, 20], setQtys: () => {}, autoRenew: true, setAutoRenew: () => {} }),
    );
    expect(mitKatze).toContain('name="registerNr"');
  });
});

describe("Texte: gemischt und Versicherung mit Registerprüfung (wie bisher)", () => {
  it("gemischt und TKV: „nach Prüfung Ihrer Registernummer“", () => {
    expect(ersteBestellungVertragszeile([katze, spar])).toContain("abgebucht nach Prüfung Ihrer Registernummer.");
    expect(ersteBestellungFaellig([katze, spar]).zusatz).toMatch(/abgebucht nach Prüfung Ihrer Registernummer$/);
    expect(ersteBestellungMailzeile([katze, spar], false)).toMatch(/abgebucht wird zum Start, nach Prüfung Ihrer Registernummer\.$/);
    expect(ersteBestellungMailzeile([katze, spar], true)).toMatch(/nach Prüfung deiner Registernummer\.$/);
    expect(ersteWocheVertragszeile(katze)).toContain("abgebucht nach Prüfung Ihrer Registernummer.");
  });
});

describe("kein doppelter Punkt", () => {
  it("Angebotsmail nach „inkl. 19 % USt.“ und steuerfrei mit genau einem Punkt", () => {
    for (const t of [ersteWocheMailzeile(spar, false), ersteWocheMailzeile(spar, true), ersteWocheMailzeile(katze, false), ersteBestellungMailzeile([katze, spar], false), ersteWocheVertragszeile(spar)]) {
      expect(t).not.toContain("..");
    }
    expect(nb(ersteWocheMailzeile(katze, false))).toContain("(sonst zzgl. 19 % USt.). Die Anzahl");
  });
});

describe("wartendeFreigeben", () => {
  const neu = new Date(KINDERSPAR_OHNE_PRUEFUNG_AB.getTime() + 3_600_000);
  const jetzt = new Date(KINDERSPAR_OHNE_PRUEFUNG_AB.getTime() + 2 * 86_400_000);
  const order = (id: string, productKey: string, createdAt = neu) => ({
    id,
    subscriptionId: `sub_${id}`,
    periodStart: new Date(jetzt.getTime() + 86_400_000 * 7),
    periodEnd: new Date(jetzt.getTime() + 86_400_000 * 14),
    quantity: 20,
    autoRenew: true,
    lieferWochen: null,
    createdAt,
    subscription: { productKey },
  });
  beforeEach(() => {
    m.placed = [];
    m.kunde.vermittlerGeprueftAt = null;
  });

  it("nur Kindersparplan, nicht geprüft: gleich abgebucht", async () => {
    m.orders = [order("a", "Kindersparplan")];
    const r = await wartendeFreigeben("c1", { role: "system" }, jetzt);
    expect(m.placed).toEqual(["sub_a"]);
    expect(r).toMatchObject({ released: 1, waiting: 0, failed: 0 });
  });
  it("gemischt, nicht geprüft: Kindersparplan abgebucht, Versicherung wartet auf die Prüfung", async () => {
    m.orders = [order("k", "TKV-Katze"), order("s", "Kindersparplan")];
    const r = await wartendeFreigeben("c1", { role: "system" }, jetzt);
    expect(m.placed).toEqual(["sub_s"]);
    expect(r).toMatchObject({ released: 1, waiting: 1, reason: "Registernummer noch nicht geprüft" });
  });
  it("nur Versicherung, nicht geprüft: nichts abgebucht", async () => {
    m.orders = [order("k", "TKV-Katze")];
    const r = await wartendeFreigeben("c1", { role: "system" }, jetzt);
    expect(m.placed).toEqual([]);
    expect(r).toMatchObject({ released: 0, waiting: 1, reason: "Registernummer noch nicht geprüft" });
  });
  it("ältere wartende Kindersparplan-Bestellung (vor der Umstellung): bleibt bei der Prüfung", async () => {
    m.orders = [order("alt", "Kindersparplan", new Date(KINDERSPAR_OHNE_PRUEFUNG_AB.getTime() - 86_400_000))];
    const r = await wartendeFreigeben("c1", { role: "system" }, jetzt);
    expect(m.placed).toEqual([]);
    expect(r.waiting).toBe(1);
  });
  it("geprüft: alles abgebucht", async () => {
    m.kunde.vermittlerGeprueftAt = new Date("2026-12-01");
    m.orders = [order("k", "TKV-Katze"), order("s", "Kindersparplan")];
    const r = await wartendeFreigeben("c1", { role: "system" }, jetzt);
    expect(m.placed).toEqual(["sub_k", "sub_s"]);
    expect(r).toMatchObject({ released: 2, waiting: 0 });
  });
});
