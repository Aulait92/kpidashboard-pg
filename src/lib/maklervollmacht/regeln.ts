// Maklervollmacht digital (Ole, 18.11.2026): reine Regeln ohne Datenbank, getestet in tests/unit/maklervollmacht.test.ts.
// Sparten, Prüfung der Eingaben auf der öffentlichen Seite, wann die Gesundheits-Einwilligung nötig ist, Platzhalter füllen.
// Texte: lib/maklervollmacht/texte.ts (Grundlage docs/rechtstexte/maklervollmacht-2026-11-18.md).

export type VvSparte = { key: string; label: string; gesundheit: boolean };

/** Sparten für bestehende Verträge. gesundheit: Unterlagen enthalten typischerweise Gesundheitsdaten (Art. 9 DSGVO). */
export const VV_SPARTEN: VvSparte[] = [
  { key: "kranken", label: "Krankenversicherung (auch Zusatz)", gesundheit: true },
  { key: "pflege", label: "Pflegeversicherung", gesundheit: true },
  { key: "leben", label: "Lebens- oder Rentenversicherung", gesundheit: true },
  { key: "bu", label: "Berufsunfähigkeit oder Grundfähigkeit", gesundheit: true },
  { key: "unfall", label: "Unfallversicherung", gesundheit: true },
  { key: "haftpflicht", label: "Privathaftpflicht", gesundheit: false },
  { key: "hausrat", label: "Hausrat", gesundheit: false },
  { key: "wohngebaeude", label: "Wohngebäude", gesundheit: false },
  { key: "kfz", label: "Kfz", gesundheit: false },
  { key: "rechtsschutz", label: "Rechtsschutz", gesundheit: false },
  { key: "tier", label: "Tierversicherung", gesundheit: false },
  { key: "sonstige", label: "Sonstige", gesundheit: false },
];

const SPARTE = new Map(VV_SPARTEN.map((s) => [s.key, s]));
export const sparteLabel = (key: string) => SPARTE.get(key)?.label ?? key;

export type VvVertrag = { versicherer: string; sparte: string; vertragsnummer: string | null };
export type VvDaten = {
  vorname: string;
  nachname: string;
  strasse: string;
  plz: string;
  ort: string;
  geburtsdatum: string;
  email: string | null;
  /** Anrede aus dem Kontakt (nicht im Formular abgefragt), nur für das Schreiben an den Versicherer. Fehlt sie: neutral. */
  anrede?: "Herr" | "Frau" | null;
};

/** Gesundheits-Einwilligung und Schweigepflichtentbindung nur, wenn mindestens ein Vertrag aus einer solchen Sparte dabei ist. */
export const gesundheitNoetig = (vertraege: Pick<VvVertrag, "sparte">[]) => vertraege.some((v) => SPARTE.get(v.sparte)?.gesundheit);

/** Versicherer, je einmal (für die Übertragungsschreiben), in der Reihenfolge der Eingabe. */
export function versichererListe(vertraege: VvVertrag[]): { versicherer: string; vertraege: VvVertrag[] }[] {
  const out = new Map<string, { versicherer: string; vertraege: VvVertrag[] }>();
  for (const v of vertraege) {
    const key = versichererKey(v.versicherer);
    const e = out.get(key) ?? { versicherer: v.versicherer.trim(), vertraege: [] };
    e.vertraege.push(v);
    out.set(key, e);
  }
  return [...out.values()];
}

/** Schlüssel eines Versicherers (Gruppierung, Status je Versicherer): klein, ohne Leerzeichen am Rand. */
export const versichererKey = (name: string) => name.trim().toLowerCase();

/** Status der Übertragung je Versicherer (Maklervollmacht.uebertragung: {versichererKey: ISO-Zeitpunkt „gesendet“}). */
export type VvUebertragung = Record<string, string>;

export function leseUebertragung(raw: unknown): VvUebertragung {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: VvUebertragung = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === "string" && v) out[k] = v;
  return out;
}

export type VvStand = {
  versicherer: { name: string; vertraege: number; gesendetAm: string | null }[];
  vertraegeGesamt: number;
  vertraegeOffen: number;
  offen: number;
  /** Zeile für die Karte, z. B. „3 Verträge, noch nicht übertragen“ */
  zeile: string;
};

const vertraegeText = (n: number) => `${n} ${n === 1 ? "Vertrag" : "Verträge"}`;

/** Stand der Übertragung für die Karte im Kontakt: je Versicherer offen oder gesendet, Zähler der offenen Verträge. */
export function uebertragungsStand(vertraege: VvVertrag[], uebertragung: VvUebertragung): VvStand {
  const gruppen = versichererListe(vertraege).map((g) => ({ name: g.versicherer, vertraege: g.vertraege.length, gesendetAm: uebertragung[versichererKey(g.versicherer)] ?? null }));
  const vertraegeGesamt = gruppen.reduce((s, g) => s + g.vertraege, 0);
  const vertraegeOffen = gruppen.filter((g) => !g.gesendetAm).reduce((s, g) => s + g.vertraege, 0);
  const offen = gruppen.filter((g) => !g.gesendetAm).length;
  const zeile =
    vertraegeOffen === 0
      ? `${vertraegeText(vertraegeGesamt)}, alle Schreiben gesendet`
      : vertraegeOffen === vertraegeGesamt
        ? `${vertraegeText(vertraegeGesamt)}, noch nicht übertragen`
        : `${vertraegeText(vertraegeOffen)} von ${vertraegeGesamt} noch nicht übertragen`;
  return { versicherer: gruppen, vertraegeGesamt, vertraegeOffen, offen, zeile };
}

const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** „12.03.1980“ oder „1980-03-12“ → „12.03.1980“; nur plausible Geburtsdaten (16 bis 110 Jahre), sonst null. */
export function geburtsdatum(raw: string, now = new Date()): string | null {
  const s = raw.trim();
  let d: number, m: number, y: number;
  let x = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (x) [d, m, y] = [Number(x[1]), Number(x[2]), Number(x[3])];
  else if ((x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) [y, m, d] = [Number(x[1]), Number(x[2]), Number(x[3])];
  else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  const age = now.getUTCFullYear() - y;
  if (age < 16 || age > 110) return null;
  return `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`;
}

export type VvFehler = "vorname" | "nachname" | "strasse" | "plz" | "ort" | "geburtsdatum" | "email" | "vertraege" | "versicherer" | "zustimmung" | "unterschrift";

export const FEHLER_TEXT: Record<VvFehler, string> = {
  vorname: "Bitte Ihren Vornamen eintragen.",
  nachname: "Bitte Ihren Nachnamen eintragen.",
  strasse: "Bitte Straße und Hausnummer eintragen.",
  plz: "Bitte eine fünfstellige Postleitzahl eintragen.",
  ort: "Bitte den Ort eintragen.",
  geburtsdatum: "Bitte das Geburtsdatum im Format TT.MM.JJJJ eintragen.",
  email: "Bitte eine gültige E-Mail-Adresse eintragen oder das Feld leer lassen.",
  vertraege: "Bitte mindestens einen Vertrag eintragen.",
  versicherer: "Bitte bei jedem Vertrag den Versicherer eintragen.",
  zustimmung: "Bitte bestätigen Sie die Vollmacht mit dem Häkchen.",
  unterschrift: "Bitte unterschreiben Sie im Feld.",
};

export type VvEingabe = {
  daten: VvDaten;
  vertraege: VvVertrag[];
  gesundheit: boolean;
  zustimmung: boolean;
  signaturPng: Uint8Array;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_VERTRAEGE = 30;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

/** data:image/png;base64,… → Bytes (nur PNG, 200 B bis 400 KB), sonst null. */
export function signaturAusDataUrl(dataUrl: string): Uint8Array | null {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!m) return null;
  const bytes = Uint8Array.from(Buffer.from(m[1], "base64"));
  if (bytes.length < 200 || bytes.length > 400_000) return null;
  return PNG_MAGIC.every((b, i) => bytes[i] === b) ? bytes : null;
}

/** Eingaben der öffentlichen Seite prüfen (Feldnamen wie im Formular; Verträge als JSON-Liste). */
export function pruefeEingabe(get: (k: string) => string | null, now = new Date()): { ok: true; eingabe: VvEingabe } | { ok: false; fehler: VvFehler } {
  const vorname = clean(get("vorname"), 80);
  const nachname = clean(get("nachname"), 80);
  const strasse = clean(get("strasse"), 120);
  const plz = clean(get("plz"), 10);
  const ort = clean(get("ort"), 80);
  const geb = geburtsdatum(clean(get("geburtsdatum"), 20), now);
  const emailRaw = clean(get("email"), 160).toLowerCase();
  if (!vorname) return { ok: false, fehler: "vorname" };
  if (!nachname) return { ok: false, fehler: "nachname" };
  if (!strasse) return { ok: false, fehler: "strasse" };
  if (!/^\d{5}$/.test(plz)) return { ok: false, fehler: "plz" };
  if (!ort) return { ok: false, fehler: "ort" };
  if (!geb) return { ok: false, fehler: "geburtsdatum" };
  if (emailRaw && !EMAIL_RE.test(emailRaw)) return { ok: false, fehler: "email" };

  let rows: unknown;
  try {
    rows = JSON.parse(get("vertraege") || "[]");
  } catch {
    rows = [];
  }
  const vertraege: VvVertrag[] = (Array.isArray(rows) ? rows : [])
    .slice(0, MAX_VERTRAEGE)
    .map((r) => {
      const o = (r ?? {}) as Record<string, unknown>;
      const sparte = SPARTE.has(String(o.sparte)) ? String(o.sparte) : "sonstige";
      return { versicherer: clean(o.versicherer, 80), sparte, vertragsnummer: clean(o.vertragsnummer, 40) || null };
    })
    .filter((v) => v.versicherer || v.vertragsnummer);
  if (!vertraege.length) return { ok: false, fehler: "vertraege" };
  if (vertraege.some((v) => !v.versicherer)) return { ok: false, fehler: "versicherer" };

  const gesundheit = get("gesundheit") === "ja";
  // Einwilligung Gesundheitsdaten ist freiwillig (Art. 7 Abs. 4 DSGVO): ohne sie bleibt die Vollmacht wirksam
  if (get("zustimmung") !== "ja") return { ok: false, fehler: "zustimmung" };
  const signaturPng = signaturAusDataUrl(get("unterschrift") ?? "");
  if (!signaturPng) return { ok: false, fehler: "unterschrift" };

  return {
    ok: true,
    eingabe: {
      daten: { vorname, nachname, strasse, plz, ort, geburtsdatum: geb, email: emailRaw || null },
      vertraege,
      gesundheit: gesundheitNoetig(vertraege) ? gesundheit : false,
      zustimmung: true,
      signaturPng,
    },
  };
}

/** {Platzhalter} füllen; unbekannte Platzhalter bleiben stehen (Test prüft, dass keiner übrig bleibt). */
export function fuelle(text: string, werte: Record<string, string | null | undefined>): string {
  return text.replace(/\{([A-Za-z_]+)\}/g, (m, k: string) => (werte[k] != null && werte[k] !== "" ? String(werte[k]) : m));
}

// ─── Versand per WhatsApp und Entscheidung „Wer schickt sie?“ (Ole, 18.11.2026) ─────────────────────────────

/** Customer.vollmachtVersand: „app“ = die App schickt sie (empfohlen), „eigene“ = eigene Vollmacht (z. B. vom Pool). */
export type VollmachtVersand = "app" | "eigene";
export const asVollmachtVersand = (v: unknown): VollmachtVersand | null => (v === "app" || v === "eigene" ? v : null);

export const VERSAND_FRAGE = "Maklervollmacht: Wer schickt sie Ihren Kunden?";
export const VERSAND_ANTWORTEN: { wert: VollmachtVersand; titel: string; text: string; empfohlen: boolean }[] = [
  {
    wert: "app",
    titel: "Die App, automatisch nach dem Termin",
    text: "Ihr Kunde unterschreibt digital am Handy, Sie bekommen die fertigen Schreiben an die Versicherer. Bitte schicken Sie dann keine eigene Vollmacht mehr.",
    empfohlen: true,
  },
  { wert: "eigene", titel: "Ich nutze meine eigene Vollmacht", text: "Zum Beispiel die von Ihrem Pool. Die App schickt nichts von selbst, die Karte im Kontakt bleibt für Einzelfälle.", empfohlen: false },
];

/** Genau eine Erinnerung, 2 Tage nach dem Senden per WhatsApp, solange nicht unterschrieben. */
export const ERINNERUNG_NACH_TAGE = 2;

export function erinnerungGeplantAm(v: { status: string; waSentAt: Date | null; erinnerungAt: Date | null }): Date | null {
  if (v.status !== "offen" || !v.waSentAt || v.erinnerungAt) return null;
  return new Date(v.waSentAt.getTime() + ERINNERUNG_NACH_TAGE * 86_400_000);
}

/**
 * WhatsApp mit der Vollmacht kam nicht an (Status-Webhook „failed“, z. B. Meta 131049/131026; Ole, 04.12.2026): solange
 * danach weder erneut per WhatsApp noch per E-Mail gesendet wurde. Die Karte zeigt dann „Per WhatsApp nicht zugestellt“
 * mit „Per E-Mail senden“ (lib/maklervollmacht/whatsapp.ts vollmachtNichtZugestellt).
 */
export function waNichtZugestellt(v: { waFehlerAt: Date | null; waSentAt: Date | null; sentAt?: Date | null }): boolean {
  if (!v.waFehlerAt) return false;
  const t = v.waFehlerAt.getTime();
  if (v.waSentAt && v.waSentAt.getTime() > t) return false;
  if (v.sentAt && v.sentAt.getTime() > t) return false;
  return true;
}

/**
 * Platzhalter nach Version der gewählten Vorlage (Ole, 04.12.2026): ab v6 [Name, Berater, Link], die noch freigegebenen
 * v4/v5 (Name fest eingesetzt bzw. „damit wir“) [Name, Link]. neu = templates.neuePlatzhalter(Zweck, Version).
 */
export function vollmachtParams(neu: boolean, name: string, berater: string, link: string): string[] {
  return neu ? [name, berater, link] : [name, link];
}

/** erinnerungStatus, wenn die Vollmacht per WhatsApp nicht zugestellt wurde (Erinnerung ausgesetzt). */
export const ERINNERUNG_NICHT_ZUGESTELLT = "nicht_zugestellt";

// ─── Bearbeiter und Stand je Versicherer (Ole, 03.12.2026, Kundenfall CL Capital Living) ───────────────────

/** Woher der Name des Bearbeiters kommt: zugewiesener Berater, wer die Vollmacht angefordert hat, sonst Erstinformation. */
export type BearbeiterQuelle = "zugewiesen" | "anforderer" | "inhaber";

/**
 * Wer die Vollmacht gegenüber dem Kunden vertritt (Mails, WhatsApp, „Für den Makler“, Übertragungsschreiben):
 * der dem Kontakt zugewiesene Berater, ohne Zuteilung wer die Vollmacht angefordert hat, sonst der Name aus der
 * Erstinformation (Erlaubnisinhaber). Rein.
 */
export function bearbeiterName(o: { zugewiesen?: string | null; anforderer?: string | null; inhaber: string }): { name: string; quelle: BearbeiterQuelle } {
  const n = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
  if (n(o.zugewiesen)) return { name: n(o.zugewiesen), quelle: "zugewiesen" };
  if (n(o.anforderer)) return { name: n(o.anforderer), quelle: "anforderer" };
  return { name: n(o.inhaber), quelle: "inhaber" };
}

/** Stand der Bestandsübertragung je Versicherer bzw. Vertrag (wie UebertragungStand in uebertragung-regeln.ts). */
export type UebStandKurz = "laeuft" | "bestaetigt" | "abgelehnt";
export type UebLabel = { text: string; ton: "offen" | "wartet" | "bestaetigt" | "abgelehnt" };

const tagMonat = (iso: string) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit" }).format(new Date(iso));

/**
 * Beschriftung je Versicherer nach der Unterschrift (Ole, 03.12.2026): „Übertragung läuft“ klang, als sei schon etwas an
 * die Gesellschaft gegangen. Bestätigt und abgelehnt wie bisher; sonst zählt, ob der Vermittler das Schreiben gesendet hat.
 */
export function uebertragungLabel(stand: UebStandKurz | null, gesendetAm: string | null): UebLabel {
  if (stand === "bestaetigt") return { text: "Übertragung bestätigt", ton: "bestaetigt" };
  if (stand === "abgelehnt") return { text: "Übertragung abgelehnt", ton: "abgelehnt" };
  if (gesendetAm) return { text: `Schreiben gesendet am ${tagMonat(gesendetAm)} · wartet auf Bestätigung der Gesellschaft`, ton: "wartet" };
  return { text: "Schreiben noch nicht gesendet", ton: "offen" };
}

/** Gesendet-Zeitpunkt des Schreibens an einen Versicherer aus Maklervollmacht.uebertragung. */
export function gesendetAmFuer(uebertragung: VvUebertragung, versicherer: string | null | undefined): string | null {
  if (!versicherer?.trim()) return null;
  return uebertragung[versichererKey(versicherer)] ?? null;
}
