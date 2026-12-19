// „Meta-Konto freigeben“ als geführter Ablauf (Ole, 19.12.2026: „Wir müssen die verschiedenen Pfade abfragen: Hat die
// Person schon ein privates Facebook-Konto? Ein Business-Konto? Eine Facebook-Seite? Danach Screen für Screen durch die
// Einrichtung führen.“). EIN Bildschirm je Frage bzw. je Handgriff bei Meta; welche Bildschirme vorkommen, hängt von den
// Antworten ab. Antworten und erledigte Bildschirme stehen in Onboarding.metaAblauf (Wiedereinstieg an der richtigen Stelle).
// Rein (ohne DB), auch im Browser nutzbar.

export type JaNein = "ja" | "nein";
export type JaNeinUnklar = "ja" | "nein" | "unklar";

export type MetaAblauf = {
  konto?: JaNein;
  zweiFaktor?: JaNeinUnklar;
  business?: JaNeinUnklar;
  seite?: JaNein;
  werbekonto?: JaNeinUnklar;
  /** „spaeter“: ohne Datensatz weiter (legen wir im Termin an) */
  datensatz?: JaNeinUnklar | "spaeter";
  admins?: JaNeinUnklar;
  /** Bestätigte Anleitungs-Bildschirme (z. B. „partner-id“) */
  erledigt?: string[];
};

/** Fragen (ein Tipp beantwortet) und ihre erlaubten Antworten. */
export const META_FRAGEN = {
  konto: ["ja", "nein"],
  zweiFaktor: ["ja", "unklar", "nein"],
  business: ["ja", "nein", "unklar"],
  seite: ["ja", "nein"],
  werbekonto: ["ja", "nein", "unklar"],
  datensatz: ["ja", "nein", "unklar"],
  admins: ["ja", "nein", "unklar"],
} as const satisfies Record<string, readonly string[]>;
export type MetaFrage = keyof typeof META_FRAGEN;

/** Nachsehen-Bildschirme bei „Weiß nicht“: beantworten die Frage nachträglich mit Ja oder Nein. */
export const META_PRUEFEN = { "business-pruefen": "business", "werbekonto-pruefen": "werbekonto" } as const;

export const META_ANLEITUNGEN = [
  "konto-anlegen",
  "zweiFaktor-an",
  "business-pruefen",
  "business-anlegen",
  "seite-anlegen",
  "seite-verbinden",
  "werbekonto-pruefen",
  "werbekonto-anlegen",
  "zahlung",
  "datensatz-anlegen",
  "partner-oeffnen",
  "partner-id",
  "partner-werbekonto",
  "partner-seite",
  "partner-datensatz",
  "admins-bestaetigen",
] as const;
export type MetaAnleitung = (typeof META_ANLEITUNGEN)[number];
/** Letzter Bildschirm: Werbekonto und Seite eintragen, Zugriff prüfen */
export type MetaTeil = MetaFrage | MetaAnleitung | "eintragen";

const istFrage = (t: string): t is MetaFrage => t in META_FRAGEN;
const ALLE: readonly string[] = [...Object.keys(META_FRAGEN), ...META_ANLEITUNGEN, "eintragen"];

/** Gespeicherten Stand lesen (unbekannte Werte fallen weg). */
export function leseMetaAblauf(raw: unknown): MetaAblauf {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const a: MetaAblauf = {};
  for (const f of Object.keys(META_FRAGEN) as MetaFrage[]) {
    const v = r[f];
    const erlaubt: readonly string[] = f === "datensatz" ? [...META_FRAGEN.datensatz, "spaeter"] : META_FRAGEN[f];
    if (typeof v === "string" && erlaubt.includes(v)) (a as Record<string, string>)[f] = v;
  }
  if (Array.isArray(r.erledigt)) a.erledigt = r.erledigt.filter((x): x is string => typeof x === "string" && ALLE.includes(x));
  return a;
}

/**
 * Bildschirme in Reihenfolge für die bisherigen Antworten. Unbeantwortete Fragen zählen wie „Ja“ (kürzester Weg), der
 * Fortschritt wächst also nur, wenn etwas fehlt und angelegt werden muss.
 */
export function metaPfad(a: MetaAblauf): MetaTeil[] {
  const erl = new Set(a.erledigt ?? []);
  const p: MetaTeil[] = ["konto"];
  if (a.konto === "nein") p.push("konto-anlegen");
  p.push("zweiFaktor");
  if (a.zweiFaktor === "nein" || a.zweiFaktor === "unklar") p.push("zweiFaktor-an");
  p.push("business");
  if (a.business === "unklar" || erl.has("business-pruefen")) p.push("business-pruefen");
  if (a.business === "nein") p.push("business-anlegen");
  p.push("seite");
  if (a.seite === "nein") p.push("seite-anlegen");
  // Neues Business-Konto, vorhandene Seite: die Seite muss erst ins Business-Konto
  else if (a.seite === "ja" && a.business === "nein") p.push("seite-verbinden");
  p.push("werbekonto");
  if (a.werbekonto === "unklar" || erl.has("werbekonto-pruefen")) p.push("werbekonto-pruefen");
  if (a.werbekonto === "nein") p.push("werbekonto-anlegen", "zahlung");
  p.push("datensatz");
  if (a.datensatz === "nein" || a.datensatz === "unklar" || a.datensatz === "spaeter") p.push("datensatz-anlegen");
  p.push("partner-oeffnen", "partner-id", "partner-werbekonto", "partner-seite");
  if (a.datensatz !== "spaeter") p.push("partner-datensatz");
  // Wer das Business-Konto gerade selbst angelegt hat, ist dort allein Admin
  if (a.business !== "nein") {
    p.push("admins");
    if (a.admins === "ja" || a.admins === "unklar") p.push("admins-bestaetigen");
  }
  p.push("eintragen");
  return p;
}

/** Bildschirm erledigt? Fragen: beantwortet; Anleitungen: bestätigt. „eintragen“ zählt nie als erledigt. */
export function metaTeilErledigt(a: MetaAblauf, t: MetaTeil): boolean {
  if (t === "eintragen") return false;
  if (istFrage(t)) return a[t] !== undefined;
  return (a.erledigt ?? []).includes(t);
}

// Frage → zugehöriger Nachsehen-Bildschirm
const META_PRUEFEN_FUER = { business: "business-pruefen", werbekonto: "werbekonto-pruefen" } as const;

/** Wiedereinstieg: erster offener Bildschirm auf dem Pfad (alles erledigt: Eintragen und prüfen). */
export function metaStart(a: MetaAblauf): MetaTeil {
  return metaPfad(a).find((t) => !metaTeilErledigt(a, t)) ?? "eintragen";
}

/** Teil aus der Adresse, nur wenn er auf dem aktuellen Pfad liegt. */
export function asMetaTeil(v: unknown, a: MetaAblauf): MetaTeil | null {
  const p = metaPfad(a);
  return p.includes(v as MetaTeil) ? (v as MetaTeil) : null;
}

export function metaNachbarn(a: MetaAblauf, t: MetaTeil) {
  const p = metaPfad(a);
  const i = Math.max(0, p.indexOf(t));
  return { nummer: i + 1, gesamt: p.length, zurueck: p[i - 1] ?? null, weiter: p[i + 1] ?? null };
}

/**
 * Antwort bzw. Bestätigung speichern (rein). Fragen: `wert` aus META_FRAGEN; Nachsehen: „ja“/„nein“ beantwortet die
 * Frage; Datensatz anlegen mit `wert` „spaeter“: ohne Datensatz weiter; sonst wird der Bildschirm als erledigt gemerkt.
 */
export function metaSpeichern(a: MetaAblauf, teil: string, wert: string | null): { ok: true; ablauf: MetaAblauf } | { ok: false; error: string } {
  if (!ALLE.includes(teil)) return { ok: false, error: "Unbekannter Schritt. Bitte die Seite neu laden." };
  const erl = new Set(a.erledigt ?? []);
  const neu: MetaAblauf = { ...a };
  if (istFrage(teil)) {
    if (!wert || !(META_FRAGEN[teil] as readonly string[]).includes(wert)) return { ok: false, error: "Bitte eine Antwort wählen." };
    (neu as Record<string, string>)[teil] = wert;
    // Direkt beantwortet: ein früheres Nachsehen gilt nicht mehr
    if (teil in META_PRUEFEN_FUER) erl.delete(META_PRUEFEN_FUER[teil as keyof typeof META_PRUEFEN_FUER]);
  } else if (teil in META_PRUEFEN) {
    if (wert !== "ja" && wert !== "nein") return { ok: false, error: "Bitte Ja oder Nein wählen." };
    (neu as Record<string, string>)[META_PRUEFEN[teil as keyof typeof META_PRUEFEN]] = wert;
    erl.add(teil);
  } else if (teil === "datensatz-anlegen" && wert === "spaeter") {
    neu.datensatz = "spaeter";
    erl.add(teil);
  } else if (teil !== "eintragen") {
    if (teil === "datensatz-anlegen" && neu.datensatz === "spaeter") neu.datensatz = "ja";
    erl.add(teil);
  }
  neu.erledigt = [...erl];
  return { ok: true, ablauf: neu };
}

/** Titel und ein Satz je Bildschirm (Sie-Form, ohne Gedankenstriche). */
export const META_TEXT: Record<MetaTeil, { titel: string; satz?: string }> = {
  konto: { titel: "Haben Sie ein privates Facebook-Konto?", satz: "Damit melden Sie sich bei Meta an. Ihre Kunden sehen es nicht." },
  "konto-anlegen": { titel: "Facebook-Konto anlegen", satz: "Dauert etwa 3 Minuten." },
  zweiFaktor: { titel: "Ist an Ihrem Facebook-Konto die zweistufige Authentifizierung an?", satz: "Ohne sie lässt Meta keine Freigabe zu." },
  "zweiFaktor-an": { titel: "Zweistufige Authentifizierung einschalten", satz: "Steht dort schon „An“, ist alles bereit." },
  business: { titel: "Hat Ihre Agentur ein Meta Business-Konto?", satz: "Früher hieß es Business Manager, heute Business-Portfolio." },
  "business-pruefen": { titel: "Kurz nachsehen", satz: "Sehen Sie oben links den Namen Ihrer Agentur, ist ein Business-Konto da." },
  "business-anlegen": { titel: "Business-Konto anlegen", satz: "Dauert etwa 3 Minuten." },
  seite: { titel: "Hat Ihre Agentur eine Facebook-Seite?", satz: "In ihrem Namen laufen Ihre Anzeigen." },
  "seite-anlegen": { titel: "Facebook-Seite anlegen", satz: "Name und Logo reichen für den Start." },
  "seite-verbinden": { titel: "Seite ins Business-Konto holen", satz: "Damit Sie die Seite für Anzeigen freigeben können." },
  werbekonto: { titel: "Hat Ihre Agentur ein Werbekonto bei Meta?", satz: "Darüber zahlen Sie das Werbebudget direkt an Meta." },
  "werbekonto-pruefen": { titel: "Kurz nachsehen", satz: "Steht in der Liste ein Werbekonto, ist es da." },
  "werbekonto-anlegen": { titel: "Werbekonto anlegen", satz: "Das Budget bleibt bei Ihnen." },
  zahlung: { titel: "Zahlungsmethode hinterlegen", satz: "Darüber zahlen Sie das Werbebudget direkt an Meta." },
  datensatz: { titel: "Hat Ihr Werbekonto einen Datensatz (Pixel)?", satz: "Damit lernt Meta, welche Leads zu Terminen und Verträgen werden." },
  "datensatz-anlegen": { titel: "Datensatz anlegen", satz: "Eine Webseite brauchen Sie dafür nicht." },
  "partner-oeffnen": { titel: "Partner-Einstellungen öffnen", satz: "Jetzt geben Sie uns Zugriff, in 4 kurzen Schritten." },
  "partner-id": { titel: "Unsere Business-ID eingeben" },
  "partner-werbekonto": { titel: "Werbekonto auswählen", satz: "So schalten wir die Anzeigen in Ihrem Werbekonto." },
  "partner-seite": { titel: "Facebook-Seite mit voller Kontrolle", satz: "Nötig, damit Leads direkt bei Ihnen ankommen." },
  "partner-datensatz": { titel: "Datensatz freigeben und speichern", satz: "Damit melden wir Termine und Abschlüsse an Meta zurück." },
  admins: { titel: "Gibt es in Ihrem Business-Konto weitere Admins?", satz: "Zum Beispiel eine Kollegin oder Ihre Agenturleitung." },
  "admins-bestaetigen": { titel: "Freigabe bestätigen lassen", satz: "Erst nach der Bestätigung eines weiteren Admins ist die Freigabe aktiv." },
  eintragen: { titel: "Werbekonto und Seite eintragen", satz: "Wir prüfen sofort, ob die Freigabe angekommen ist." },
};
