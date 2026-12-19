// Einrichtung in zwei Gruppen (Ole, 19.12.2026: „Das erschlägt einen“, 12 bis 13 Punkte untereinander):
//   1. „Machen wir gemeinsam im Einrichtungstermin“: Meta, WhatsApp, Kalender, E-Mail-Postfach (Ole mit dem Kunden).
//   2. „Erledigen Sie selbst“: geführter Ablauf, EIN Bildschirm je Schritt bzw. je Frage, Wiedereinstieg am ersten
//      offenen Schritt. Reihenfolge nach Oles Vorgabe: Angaben, Provisionen, Erstinformation, Service-Mails, Kranken/BU/
//      Leben, Beratungsdokumentation, App. Maklervollmacht (nur Makler) folgt der Erstinformation, gebuchte Module
//      (Kundenliste, Bewertungslink, Team) stehen vor der App.
// „So arbeitet Ihr Assistent“ und „Einwände im Termin“ sind keine Einrichtungsschritte mehr (bleiben unter Einstellungen
// bzw. auf der Präsentationsseite erreichbar).
// Rein (ohne DB), auch im Browser nutzbar.

import type { RateSpec } from "@/lib/provision";

/** Gemeinsam im Einrichtungstermin (Reihenfolge der Liste). */
export const GEMEINSAM_KEYS = ["metaAccess", "whatsapp", "calendar", "mailbox"] as const;

/** Selbst, in dieser Reihenfolge (nur, was beim Kunden vorkommt). */
export const SELBST_KEYS = [
  "questionnaire",
  "provision",
  "erstinfo",
  "maklervollmacht",
  "serviceMails",
  "policenGesundheit",
  "beratungsdoku",
  "bestandImport",
  "reviewLink",
  "team",
  "app",
] as const;

export type GemeinsamKey = (typeof GEMEINSAM_KEYS)[number];
export type SelbstKey = (typeof SELBST_KEYS)[number];
export type Schritt = { key: string; done: boolean };

/** Kurze Titel (Übersicht und Schrittkopf). */
export const SCHRITT_TITEL: Record<string, string> = {
  questionnaire: "Ihre Angaben",
  provision: "Provisionen prüfen",
  erstinfo: "Erstinformation für Ihre Leads",
  maklervollmacht: "Maklervollmacht",
  serviceMails: "Service-Mails in Ihrem Namen",
  policenGesundheit: "Kranken, BU und Leben",
  beratungsdoku: "Beratungsdokumentation",
  bestandImport: "Kundenliste hochladen",
  reviewLink: "Google-Bewertungslink",
  team: "Team einladen",
  app: "App aufs Handy",
  metaAccess: "Meta-Konto freigeben",
  whatsapp: "WhatsApp verbinden",
  calendar: "Kalender verbinden",
  mailbox: "E-Mail-Postfach verbinden",
};

/** Ungefähre Dauer je Selbst-Schritt in Minuten (Übersicht „noch ca. 12 Minuten“). */
const MINUTEN: Record<string, number> = {
  questionnaire: 2,
  provision: 1,
  erstinfo: 3,
  maklervollmacht: 1,
  serviceMails: 2,
  policenGesundheit: 1,
  beratungsdoku: 1,
  bestandImport: 3,
  reviewLink: 1,
  team: 2,
  app: 2,
};

const ordne = <K extends string>(keys: readonly K[], items: Schritt[]): (Schritt & { key: K })[] =>
  keys.map((k) => items.find((i) => i.key === k)).filter((i): i is Schritt & { key: K } => !!i);

/** Schritte des Kunden in die zwei Gruppen teilen, je Gruppe in fester Reihenfolge. Unbekannte Schlüssel fallen weg. */
export function einrichtungGruppen(items: Schritt[]) {
  const gemeinsam = ordne(GEMEINSAM_KEYS, items);
  const selbst = ordne(SELBST_KEYS, items);
  const offenSelbst = selbst.filter((s) => !s.done);
  return {
    gemeinsam,
    selbst,
    /** Erster offener Selbst-Schritt (Wiedereinstieg, „Weiter machen“); null = alles selbst Erledigbare fertig */
    naechster: offenSelbst[0]?.key ?? null,
    selbstFertig: offenSelbst.length === 0,
    gemeinsamFertig: gemeinsam.every((s) => s.done),
    minutenOffen: offenSelbst.reduce((sum, s) => sum + (MINUTEN[s.key] ?? 1), 0),
  };
}

export const istGemeinsam = (key: string): key is GemeinsamKey => (GEMEINSAM_KEYS as readonly string[]).includes(key);
export const istSelbst = (key: string): key is SelbstKey => (SELBST_KEYS as readonly string[]).includes(key);

/**
 * Stelle eines Selbst-Schritts im Ablauf: Nummer, Gesamtzahl, vorheriger Schritt und der nächste offene danach
 * (erledigte Schritte werden beim Weitergehen übersprungen; nichts mehr offen = zurück zur Übersicht).
 */
export function schrittStelle(selbst: Schritt[], key: string) {
  const i = selbst.findIndex((s) => s.key === key);
  const nach = i < 0 ? [] : selbst.slice(i + 1);
  const offenDanach = nach.find((s) => !s.done) ?? selbst.slice(0, Math.max(i, 0)).find((s) => !s.done) ?? null;
  return {
    nummer: i + 1,
    gesamt: selbst.length,
    zurueck: i > 0 ? selbst[i - 1].key : null,
    weiter: offenDanach?.key ?? null,
  };
}

/** Adresse eines Schritts (ein Bildschirm). Ohne Schritt: Übersicht. */
export const schrittHref = (key: string | null, teil?: string | null) =>
  key ? `/buyer/einrichtung?schritt=${encodeURIComponent(key)}${teil ? `&teil=${encodeURIComponent(teil)}` : ""}` : "/buyer/einrichtung";

// ─── „Ihre Angaben“: ein Bildschirm je Frage ───────────────────────────────────────────────────────────────────────

/** Fragen in „Ihre Angaben“ (Ole: „ein Screen, dann noch ein Screen“). Webex/Video-Link steht im Kalenderschritt. */
export const ANGABEN_TEILE = ["name", "telefon", "anschrift", "register", "vorort", "ansprache"] as const;
export type AngabenTeil = (typeof ANGABEN_TEILE)[number];
export const asAngabenTeil = (v: unknown): AngabenTeil | null => ((ANGABEN_TEILE as readonly string[]).includes(String(v)) ? (v as AngabenTeil) : null);

/** Bestätigte Fragen aus Onboarding.questionnaire.angabenTeile (Wiedereinstieg). */
export function bestaetigteTeile(questionnaire: unknown): AngabenTeil[] {
  const raw = questionnaire && typeof questionnaire === "object" ? (questionnaire as { angabenTeile?: unknown }).angabenTeile : null;
  return Array.isArray(raw) ? raw.map(asAngabenTeil).filter((x): x is AngabenTeil => !!x) : [];
}

/** Wo „Ihre Angaben“ weitergeht: erste unbestätigte Frage (alle bestätigt: erste Frage, zum Durchsehen). */
export function angabenStart(bestaetigt: readonly string[]): AngabenTeil {
  return ANGABEN_TEILE.find((t) => !bestaetigt.includes(t)) ?? ANGABEN_TEILE[0];
}

export function angabenNachbarn(teil: AngabenTeil) {
  const i = ANGABEN_TEILE.indexOf(teil);
  return { nummer: i + 1, gesamt: ANGABEN_TEILE.length, zurueck: ANGABEN_TEILE[i - 1] ?? null, weiter: ANGABEN_TEILE[i + 1] ?? null };
}

const einzeilig = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** Prüfung je Frage (rein). Fehlertexte in Sie-Form, ohne Gedankenstriche, mit nächster Handlung. */
export function pruefeAngabenTeil(teil: AngabenTeil, w: Record<string, string>): { ok: true; werte: Record<string, string> } | { ok: false; error: string } {
  if (teil === "name") {
    const anrede = (w.anrede ?? "").trim();
    if (!["Herr", "Frau", "keine"].includes(anrede)) return { ok: false, error: "Bitte Ihre Anrede wählen. Ihre Kunden lesen z. B. „Herr Berger“." };
    const name = einzeilig(w.name).slice(0, 160);
    if (name.split(" ").length < 2) return { ok: false, error: "Bitte Vor- und Nachnamen eintragen." };
    return { ok: true, werte: { anrede, name } };
  }
  if (teil === "telefon") {
    const telefon = einzeilig(w.telefon).slice(0, 60);
    if (telefon.replace(/\D/g, "").length < 6) return { ok: false, error: "Bitte Ihre Telefonnummer eintragen, z. B. 0171 1234567." };
    return { ok: true, werte: { telefon } };
  }
  if (teil === "anschrift") {
    const anschrift = (w.anschrift ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 400);
    if (anschrift.replace(/\s/g, "").length < 6) return { ok: false, error: "Bitte Straße, Hausnummer, PLZ und Ort eintragen." };
    return { ok: true, werte: { anschrift, firma: einzeilig(w.firma).slice(0, 160) } };
  }
  if (teil === "register") return { ok: true, werte: { registerNummer: (w.registerNummer ?? "").trim() } };
  if (teil === "vorort") {
    if (w.vorOrt !== "ja" && w.vorOrt !== "nein") return { ok: false, error: "Bitte Ja oder Nein wählen." };
    return { ok: true, werte: { vorOrt: w.vorOrt } };
  }
  if (w.ansprache !== "sie" && w.ansprache !== "du") return { ok: false, error: "Bitte Sie oder Du wählen." };
  return { ok: true, werte: { ansprache: w.ansprache } };
}

// ─── Erstinformation: Schritt für Schritt ─────────────────────────────────────────────────────────────────────────

/**
 * Bildschirme der Erstinformation: Status bestätigen, Versicherer (nur Vertreter), Impressum bestätigen, IHK, die
 * übrigen Pflichtangaben mit Standardwerten auf einen Blick, zuletzt die Bestätigung mit Vorschau. Pflichtangaben nach
 * § 15 Abs. 1 VersVermV bleiben vollständig (gleiche Prüfung wie bisher: saveErstinfo, erstinfoFehlt).
 */
export function erstinfoTeile(status: string | null | undefined): string[] {
  const mitVersicherer = status === "vertreter" || status === "mehrfachvertreter";
  return ["status", ...(mitVersicherer ? ["versicherer"] : []), "impressum", "ihk", "pflicht", "bestaetigen"];
}

// ─── Provisionen: Satz kurz ───────────────────────────────────────────────────────────────────────────────────────

const zahl = (n: number) => (Math.round(n * 1000) / 1000).toLocaleString("de-DE");
const prozent = (anteil: number) => `${zahl(anteil * 100)} %`;

/** Satz eines Produkts in einer Zeile, z. B. „55 % Abschluss, 10 % Bestand ab dem 2. Jahr“. */
export function provisionKurz(r: RateSpec): string {
  const bestand = (t?: number, ab2 = false) => (t ? `, ${prozent(t)} Bestand${ab2 ? " ab dem 2. Jahr" : ""}` : "");
  if (r.kind === "percent") return r.rate > 0 ? `${prozent(r.rate)} Abschluss${bestand(r.trail, r.trailFromYear2)}` : `${prozent(r.trail ?? 0)} Bestand pro Jahr`;
  if (r.kind === "monthly") return `${zahl(r.months)} Monatsbeiträge${bestand(r.trail)}`;
  if (r.kind === "beitragssumme") return `${zahl(r.promille)} ‰ der Beitragssumme${bestand(r.trail)}`;
  if (r.kind === "honorar") return r.fixedAmount ? `Honorar ${zahl(r.fixedAmount)} €` : `Honorar: ${zahl(r.months)} Monate Ersparnis`;
  return `${zahl(r.amount)} € je Abschluss`;
}
