// „Ihre erste Woche“ im Angebot Pay-per-Lead + Software (Ole, 20.11.2026): Anzeige- und Prüfregeln ohne Datenbank,
// gemeinsam für Admin-Formular, Angebotsseite, Annahme (lib/offers.ts) und Tests. Ablauf: lib/ppl/erste-woche.ts.

import { bestellBetrag, bezugSteuer, bruttoJeLead, isKindersparplan, type BestellBetrag, type Steuer } from "@/lib/ppl/steuer";

/** Mindestmenge wie bei Wochenbestellungen (lib/ppl/orders.ts MIN_ORDER; hier ohne Server-Import). */
export const ERSTE_WOCHE_MIN = 5;
export const ERSTE_WOCHE_MAX = 2000;
export const ERSTE_WOCHE_STANDARD = 20;

/** Lead-Produkte zur Auswahl im Angebot (wie Bezüge; freie Eingabe bleibt möglich). */
export const ERSTE_WOCHE_PRODUKTE = ["PKV-Tarifoptimierung", "TKV-Katze", "TKV-Hund", "TKV-Pferd", "Privatschutz", "Sterbegeld", "Kindersparplan"] as const;

export type ErsteWoche = { productKey: string; label: string | null; price: number; quantity: number; /** geliefert über so viele Wochen (Ole, 14.12.2026) */ wochen?: number | null };

/** Erste Woche aus einem Angebot (null = ohne). */
export function ersteWocheAus(o: { package?: string | null; pplProductKey?: string | null; pplLabel?: string | null; pplPrice?: unknown; pplQuantity?: number | null; pplWochen?: number | null }): ErsteWoche | null {
  // Pay-per-Lead + Software und „Nur Leads“ (dort heißt sie „Erste Bestellung“)
  if ((o.package !== "ppl_software" && o.package !== "ppl") || !o.pplProductKey?.trim() || o.pplPrice == null) return null;
  const price = Number(o.pplPrice);
  if (!Number.isFinite(price) || price <= 0) return null;
  return { productKey: o.pplProductKey.trim(), label: o.pplLabel?.trim() || null, price, quantity: o.pplQuantity ?? ERSTE_WOCHE_STANDARD, ...(o.pplWochen && o.pplWochen > 1 ? { wochen: o.pplWochen } : {}) };
}

export const ersteWocheName = (w: Pick<ErsteWoche, "productKey" | "label">) => w.label || w.productKey;

/**
 * Betrag der ersten Woche für die Angebotsseite. Der Registerstatus ist vor der Annahme nicht geprüft: Angezeigt wird
 * nach dem Kennzeichen des Produkts (steuerfrei für geprüfte Vermittler), mit Hinweis.
 */
export function ersteWocheBetrag(w: Pick<ErsteWoche, "productKey" | "price">, quantity: number): BestellBetrag & { steuer: Steuer } {
  return bestellBetrag({ price: w.price, quantity, credit: 0, steuer: bezugSteuer({ productKey: w.productKey }) });
}

/** Menge der ersten Woche prüfen (ganze Zahl, 5 bis 2000). */
export function ersteWocheMenge(raw: unknown): number | null {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) && n >= ERSTE_WOCHE_MIN && n <= ERSTE_WOCHE_MAX ? n : null;
}

// ─── Texte zur ersten Woche (Ole, 20.11.2026): Annahme, Angebot, Auftragsbestätigung, Angebotsmail ─────────────
// Steuer nach lib/ppl/steuer.ts: Versicherungssparten sind nur für geprüfte Vertreter/Makler steuerfrei, sonst 19 %
// (Kindersparplan und andere Nicht-Versicherungen immer 19 %). Abgebucht wird erst nach der Registerprüfung
// (lib/ppl/erste-woche.ts wartendeFreigeben), außer bei reinem Kindersparplan (siehe unten). Keine Gedankenstriche.

/** Erste Woche mit der Wahl des Kunden (Anzahl, jede Woche wiederholen). */
export type ErsteWocheWahl = Pick<ErsteWoche, "productKey" | "price" | "quantity" | "wochen"> & { name: string; autoRenew: boolean };

/** „510,00 €“ (immer mit Cent, wie im Kundenbereich). */
export const eurCent = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Abbuchungszeitpunkt der ersten Woche. */
// Abbuchung gleich nach der Registerprüfung, auch bei späterem Start (Ole, 15.12.2026: „wir prüfen schnell, fällig bei Annahme“)
export const ERSTE_WOCHE_ABBUCHUNG = "abgebucht nach Prüfung Ihrer Registernummer";
/** „Nur Leads“: abgebucht wird zum Lieferstart, frühestens nach der Prüfung (Lieferstart wählbar seit 24.11.2026). */
export const NUR_LEADS_ABBUCHUNG = "abgebucht nach Prüfung Ihrer Registernummer";

// Kindersparplan ohne Registerprüfung (Ole, 22.12.2026: „bei Kindersparplänen muss die Registernummer nicht geprüft
// werden“): Kindersparplan ist immer steuerpflichtig (lib/ppl/steuer.ts) und keine Versicherungssparte, die Prüfung
// ändert dort nichts. Besteht die erste Bestellung nur aus Kindersparplan, entfallen Registernummer und Wartezeit:
// abgebucht wird wie bei geprüften Kunden gleich nach der Annahme (sobald die Zahlungsart da ist), geliefert ab dem Start.
// Gemischte Angebote behalten ihre Texte; ihre Kindersparplan-Bestellung wird trotzdem nicht zurückgehalten (je
// Produkt eigene Bestellung und Rechnung, lib/ppl/erste-woche.ts wartendeFreigeben).

/** Erste Bestellung nur mit Kindersparplan: keine Registernummer, keine Prüfung. */
export const ohneRegisterpruefung = (list: readonly Pick<ErsteWoche, "productKey">[]) => list.length > 0 && list.every((w) => isKindersparplan(w.productKey));

/**
 * Ab hier angelegte Kindersparplan-Bestellungen warten nicht auf die Prüfung. Ältere wartende Bestellungen wurden mit
 * „abgebucht nach Prüfung Ihrer Registernummer“ angenommen und bleiben bei der Prüfung im Admin (keine stille Abbuchung).
 */
export const KINDERSPAR_OHNE_PRUEFUNG_AB = new Date("2026-12-22T09:00:00Z");

/** Wartende Bestellung darf ohne Registerprüfung abgebucht werden (Kindersparplan, nach der Umstellung angelegt). */
export const bestellungOhnePruefung = (o: { productKey: string; createdAt: Date }) => isKindersparplan(o.productKey) && o.createdAt.getTime() >= KINDERSPAR_OHNE_PRUEFUNG_AB.getTime();

/** Abbuchung ohne Prüfung (nur Kindersparplan): wie bei geprüften Kunden gleich nach der Annahme. */
export const ABBUCHUNG_OHNE_PRUEFUNG = "abgebucht mit der Annahme";

/** Abbuchungszeitpunkt passend zu den Produkten der ersten Bestellung. */
export const ersteBestellungAbbuchung = (list: readonly Pick<ErsteWoche, "productKey">[], nurLeads = false) =>
  ohneRegisterpruefung(list) ? ABBUCHUNG_OHNE_PRUEFUNG : nurLeads ? NUR_LEADS_ABBUCHUNG : ERSTE_WOCHE_ABBUCHUNG;

/** Satz in der Angebotsmail: Anzahl wählen und Abbuchung (Sie oder Du). */
function mailWahlSatz(list: readonly Pick<ErsteWoche, "productKey">[], du: boolean): string {
  const jeProdukt = list.length > 1 ? " je Produkt" : "";
  const abbuchung = ohneRegisterpruefung(list)
    ? "abgebucht wird direkt danach."
    : du
      ? "abgebucht wird zum Start, nach Prüfung deiner Registernummer."
      : "abgebucht wird zum Start, nach Prüfung Ihrer Registernummer.";
  return du ? `Die Anzahl${jeProdukt} wählst du bei der Annahme, ${abbuchung}` : `Die Anzahl${jeProdukt} wählen Sie bei der Annahme, ${abbuchung}`;
}

/** Satzende ohne doppelten Punkt („… inkl. 19 % USt.“ endet schon mit Punkt). */
const satz = (t: string) => (t.endsWith(".") ? t : `${t}.`);

/** Steuerhinweis zum Betrag der ersten Woche (ausführlich, mit Bedingung). */
export function ersteWocheSteuerText(steuer: Steuer): string {
  return steuer === "steuerfrei_4_11" ? "umsatzsteuerfrei nach § 4 Nr. 11 UStG für geprüfte Versicherungsvermittler (sonst zzgl. 19 % USt.)" : "inkl. 19 % USt.";
}

/** An die Summe angehängt: „, umsatzsteuerfrei nach …“ bzw. „ inkl. 19 % USt.“ */
const steuerAnhang = (steuer: Steuer) => `${steuer === "steuerfrei_4_11" ? ", " : " "}${ersteWocheSteuerText(steuer)}`;

/** Kurzer Steuerhinweis direkt am Betrag: „umsatzsteuerfrei“ bzw. „inkl. 19 % USt.“ */
export const ersteWocheSteuerKurz = (steuer: Steuer) => (steuer === "steuerfrei_4_11" ? "umsatzsteuerfrei" : "inkl. 19 % USt.");

/** Preis je Lead und Summe der ersten Woche, wie abgebucht (steuerfrei: netto = Betrag; steuerpflichtig: brutto). */
export function ersteWocheZahlen(w: Pick<ErsteWocheWahl, "productKey" | "price" | "quantity">) {
  const b = ersteWocheBetrag(w, w.quantity);
  return { steuer: b.steuer, jeLead: bruttoJeLead(w.price, b.steuer), summe: b.brutto };
}

/**
 * Punkt in „Das vereinbaren Sie mit dem Klick“ und in der Auftragsbestätigung:
 * „Erste Woche: 30 Leads TKV-Katze zu je 17,00 €, zusammen 510,00 €, umsatzsteuerfrei nach § 4 Nr. 11 UStG für geprüfte
 * Versicherungsvermittler (sonst zzgl. 19 % USt.), eigene Rechnung, Abbuchung zum Start, nach Prüfung Ihrer Registernummer.
 * Danach jede Woche dieselbe Menge, in der App jederzeit änderbar.“
 */
/** Überschrift der ersten Bestellung: „Erste Woche“ (Pay-per-Lead + Software) bzw. „Erste Bestellung“ („Nur Leads“). */
export const ersteBestellungTitel = (nurLeads: boolean, wochen?: number | null) =>
  wochen && wochen > 1 ? `Leads für ${wochen} Wochen` : nurLeads ? "Erste Bestellung" : "Erste Woche";
/** Gleiche Überschrift mit „Ihre“ (Angebot, Annahme). */
export const ihreErsteBestellung = (nurLeads: boolean, wochen?: number | null) =>
  wochen && wochen > 1 ? `Ihre Leads für ${wochen} Wochen` : nurLeads ? "Ihre erste Bestellung" : "Ihre erste Woche";
/** „Geliefert über 4 Wochen, je etwa 14 Leads, gleichmäßig verteilt.“ (leer bei einer Woche) */
export function lieferWochenText(wochen: number | null | undefined, menge: number): string {
  if (!wochen || wochen < 2 || menge < wochen) return "";
  return `Geliefert über ${wochen} Wochen, je etwa ${Math.round(menge / wochen)} Leads, gleichmäßig verteilt.`;
}

export function ersteWocheVertragszeile(w: ErsteWocheWahl, nurLeads = false): string {
  const z = ersteWocheZahlen(w);
  const danach = w.wochen && w.wochen > 1
    ? `${lieferWochenText(w.wochen, w.quantity)} Ohne automatische Wiederholung, weitere Leads bestellen Sie in der App.`
    : w.autoRenew ? "Danach jede Woche dieselbe Menge, in der App jederzeit änderbar." : "Einmalig, ohne automatische Wiederholung. Weitere Leads bestellen Sie in der App.";
  return `${ersteBestellungTitel(nurLeads, w.wochen)}: ${w.quantity} Leads ${w.name} zu je ${eurCent(z.jeLead)}, zusammen ${eurCent(z.summe)}${steuerAnhang(z.steuer)}, eigene Rechnung, ${ersteBestellungAbbuchung([w], nurLeads)}. ${danach}`;
}

/**
 * Zeile über dem Annahmeknopf statt „Jetzt fällig: 0 €“: Betrag fett, Rest als Zusatz.
 * „Erste Woche: 510,00 € (30 Leads, umsatzsteuerfrei), Abbuchung zum Start, nach Prüfung Ihrer Registernummer“
 */
export function ersteWocheFaellig(w: Pick<ErsteWocheWahl, "productKey" | "price" | "quantity" | "wochen">, nurLeads = false): { label: string; betrag: string; zusatz: string } {
  const z = ersteWocheZahlen(w);
  return { label: `${ersteBestellungTitel(nurLeads, w.wochen)}: `, betrag: eurCent(z.summe), zusatz: ` (${w.quantity} Leads, ${ersteWocheSteuerKurz(z.steuer)}), ${ersteBestellungAbbuchung([w], nurLeads)}` };
}

/**
 * Zeile in der Angebotsmail (Sie oder Du, ohne Gedankenstriche): „Erste Woche: 20 Leads TKV-Katze zu je 17,00 €,
 * zusammen 340,00 €, umsatzsteuerfrei nach § 4 Nr. 11 UStG für geprüfte Versicherungsvermittler (sonst zzgl. 19 % USt.).
 * Die Anzahl wählen Sie bei der Annahme, abgebucht wird zum Start, nach Prüfung Ihrer Registernummer.“
 * Nur Kindersparplan: „… abgebucht wird direkt danach.“ Steuerpflichtig ohne doppelten Punkt („inkl. 19 % USt.“).
 */
export function ersteWocheMailzeile(w: Omit<ErsteWocheWahl, "autoRenew">, du: boolean, nurLeads = false): string {
  const z = ersteWocheZahlen(w);
  const geliefert = lieferWochenText(w.wochen, w.quantity);
  return `${ersteBestellungTitel(nurLeads, w.wochen)}: ${satz(`${w.quantity} Leads ${w.name} zu je ${eurCent(z.jeLead)}, zusammen ${eurCent(z.summe)}${steuerAnhang(z.steuer)}`)} ${geliefert ? `${geliefert} ` : ""}${mailWahlSatz([w], du)}`;
}

// ─── Mehrere Produkte in der ersten Bestellung (Ole, 04.12.2026) ──────────────────────────────────────────────────
// Das erste Produkt steht wie bisher in Offer.pplProductKey/pplLabel/pplPrice/pplQuantity, weitere in Offer.pplWeitere
// (Json). Alte Angebote ohne weitere verhalten sich exakt wie vorher (alle Texte bei einem Produkt unverändert).
// Bei der Annahme bekommt jedes Produkt einen eigenen Bezug und eine eigene erste Bestellung (eigene Rechnung,
// lib/ppl/erste-woche.ts ersteWocheAnlegen); Wiederholung und Registernummer gelten für alle Produkte.

/** Höchstens so viele Produkte in der ersten Bestellung (erstes + weitere). */
export const ERSTE_BESTELLUNG_MAX_PRODUKTE = 5;

/**
 * Schlüssel Produkt + Bezeichnung: so unterscheiden sich Bezüge (LeadSubscription.productKey + label). Ohne
 * Bezeichnung zählt nur das Produkt. Groß- und Kleinschreibung zählen nicht, damit „TKV-Katze“ nicht zweimal kommt.
 */
export const ersteBestellungSchluessel = (w: { productKey: string; label?: string | null }) => `${w.productKey.trim().toLowerCase()}|${(w.label ?? "").trim().toLowerCase()}`;

/** Weitere Produkte aus Offer.pplWeitere (Json); Ungültiges fällt weg, höchstens 4. */
export function weitereErsteBestellungenAus(raw: unknown): ErsteWoche[] {
  if (!Array.isArray(raw)) return [];
  const out: ErsteWoche[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const e = r as { productKey?: unknown; label?: unknown; price?: unknown; quantity?: unknown };
    const productKey = typeof e.productKey === "string" ? e.productKey.trim() : "";
    const price = Number(e.price);
    if (!productKey || !Number.isFinite(price) || price <= 0) continue;
    const q = Math.round(Number(e.quantity));
    out.push({ productKey, label: typeof e.label === "string" && e.label.trim() ? e.label.trim() : null, price, quantity: Number.isFinite(q) && q > 0 ? q : ERSTE_WOCHE_STANDARD });
  }
  return out.slice(0, ERSTE_BESTELLUNG_MAX_PRODUKTE - 1);
}

/** Alle Produkte der ersten Bestellung (erstes + weitere); leer = ohne erste Bestellung. */
export function ersteBestellungen(o: Parameters<typeof ersteWocheAus>[0] & { pplWeitere?: unknown }): ErsteWoche[] {
  const erste = ersteWocheAus(o);
  return erste ? [erste, ...weitereErsteBestellungenAus(o.pplWeitere).map((w) => (erste.wochen ? { ...w, wochen: erste.wochen } : w))] : [];
}

/** Prüft Anzahl der Produkte und doppelte Kombinationen Produkt + Bezeichnung (null = in Ordnung). */
export function ersteBestellungenFehler(list: Pick<ErsteWoche, "productKey" | "label">[]): string | null {
  if (list.length > ERSTE_BESTELLUNG_MAX_PRODUKTE) return `Höchstens ${ERSTE_BESTELLUNG_MAX_PRODUKTE} Produkte in der ersten Bestellung.`;
  // Schlüssel → Name des ersten Vorkommens (so, wie es zuerst eingetragen wurde)
  const gesehen = new Map<string, string>();
  for (const w of list) {
    const k = ersteBestellungSchluessel(w);
    const erst = gesehen.get(k);
    if (erst) return `${erst} steht doppelt in der ersten Bestellung. Für dasselbe Produkt bitte eine andere Bezeichnung wählen.`;
    gesehen.set(k, w.label?.trim() || w.productKey.trim());
  }
  return null;
}

/** Summe aller Produkte, wie abgebucht (je Produkt eine Rechnung, dann addiert), Leads gesamt und gemeinsame Steuer. */
export function ersteBestellungSumme(list: Pick<ErsteWocheWahl, "productKey" | "price" | "quantity">[]) {
  const zahlen = list.map((w) => ersteWocheZahlen(w));
  const summe = Math.round(zahlen.reduce((n, z) => n + z.summe, 0) * 100) / 100;
  const steuern = [...new Set(zahlen.map((z) => z.steuer))];
  return { summe, leads: list.reduce((n, w) => n + w.quantity, 0), steuer: steuern.length === 1 ? steuern[0] : null };
}

/** „30 Leads TKV-Katze zu je 17,00 €, zusammen 510,00 €, umsatzsteuerfrei …“ für ein Produkt. */
function produktTeil(w: Pick<ErsteWocheWahl, "productKey" | "price" | "quantity" | "name">): string {
  const z = ersteWocheZahlen(w);
  return `${w.quantity} Leads ${w.name} zu je ${eurCent(z.jeLead)}, zusammen ${eurCent(z.summe)}${steuerAnhang(z.steuer)}`;
}

/**
 * Vertragszeile für alle Produkte. Ein Produkt: genau wie {@link ersteWocheVertragszeile}. Mehrere: „Erste Woche:
 * 30 Leads TKV-Katze zu je 17,00 €, zusammen 510,00 €, …; 20 Leads Sterbegeld zu je 29,75 €, zusammen 595,00 € inkl.
 * 19 % USt. Zusammen 1.105,00 €, je Produkt eine eigene Rechnung, Abbuchung …“
 */
export function ersteBestellungVertragszeile(list: ErsteWocheWahl[], nurLeads = false): string {
  if (list.length <= 1) return ersteWocheVertragszeile(list[0], nurLeads);
  const s = ersteBestellungSumme(list);
  const danach = list[0].autoRenew ? "Danach jede Woche dieselben Mengen, in der App jederzeit änderbar." : "Einmalig, ohne automatische Wiederholung. Weitere Leads bestellen Sie in der App.";
  return `${ersteBestellungTitel(nurLeads, list[0].wochen)}: ${satz(list.map(produktTeil).join("; "))} Zusammen ${eurCent(s.summe)}, je Produkt eine eigene Rechnung, ${ersteBestellungAbbuchung(list, nurLeads)}. ${danach}`;
}

/** Zeile über dem Annahmeknopf für alle Produkte (ein Produkt: wie {@link ersteWocheFaellig}). */
export function ersteBestellungFaellig(list: Pick<ErsteWocheWahl, "productKey" | "price" | "quantity" | "wochen">[], nurLeads = false): { label: string; betrag: string; zusatz: string } {
  if (list.length <= 1) return ersteWocheFaellig(list[0], nurLeads);
  const s = ersteBestellungSumme(list);
  return {
    label: `${ersteBestellungTitel(nurLeads, list[0]?.wochen)}: `,
    betrag: eurCent(s.summe),
    zusatz: ` (${s.leads} Leads, ${list.length} Produkte${s.steuer ? `, ${ersteWocheSteuerKurz(s.steuer)}` : ""}), ${ersteBestellungAbbuchung(list, nurLeads)}`,
  };
}

/** Zeile in der Angebotsmail für alle Produkte (ein Produkt: wie {@link ersteWocheMailzeile}). */
export function ersteBestellungMailzeile(list: Omit<ErsteWocheWahl, "autoRenew">[], du: boolean, nurLeads = false): string {
  if (list.length <= 1) return ersteWocheMailzeile(list[0], du, nurLeads);
  const s = ersteBestellungSumme(list);
  const geliefert = lieferWochenText(list[0].wochen, s.leads);
  return `${ersteBestellungTitel(nurLeads, list[0].wochen)}: ${satz(list.map(produktTeil).join("; "))} Zusammen ${eurCent(s.summe)}. ${geliefert ? `${geliefert} ` : ""}${mailWahlSatz(list, du)}`;
}
