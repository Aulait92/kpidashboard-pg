// Vermittler-Nennung gegenüber Leads und Kunden (Ole, 17.11.2026), zentral für WhatsApp-Assistent, Vorlagen,
// Buchungsbestätigung, Erinnerungen, Policen-Nachricht, Kalendereintrag und Mails an Leads:
//   Sie  → immer „Herr/Frau Nachname“, richtig gebeugt: „Herr Kannapinn zeigt Ihnen …“ (nom), „der digitale Assistent
//          von Herrn Kannapinn“, „Termin mit Herrn Kannapinn“, „für Herrn Kannapinn“ (dat bzw. akk, bei Herr gleich)
//          Nie „Vorname Nachname“. Quelle: Anrede in den Anbieterangaben (Einrichtung, Erstinformation.anrede).
//          Anrede fehlt oder bewusst keine (divers): Vor- und Nachname. Ohne Personennamen: der Agenturname.
//   Du   → der Vorname („Ole zeigt dir …“).
// Ausnahmen: Dateiname der Erstinformation, Signaturen und Absendername von Mails (dort steht die Person mit vollem Namen).
// Rein, ohne Datenbank.

import type { Ansprache, Salutation } from "@/lib/ansprache";
import { vornameAus } from "@/lib/advisor-name";

/**
 * Der Vermittler gegenüber Leads: nom „Herr Kannapinn“, dat „Herrn Kannapinn“ (mit, von, für), Du „Ole“.
 * Kindersparplan (kspExperte): ohne Personennamen, akk eigens („für einen Kindersparplan-Experten“), von = Firma für
 * „KI-Assistent von …“.
 */
export type VermittlerName = { nom: string; dat: string; akk?: string; experte?: boolean; von?: string };

/**
 * Kindersparplan (Ole, 30.12.2026: „statt einem namen, wie herr wendt einfach ein kindersparplan-experte schreiben“):
 * gegenüber Kindersparplan-Leads nennen Assistent und Nachrichten keine Person, sondern „ein Kindersparplan-Experte“,
 * in Du und Sie gleich. Die Erstinformation (§ 15 VersVermV) bleibt unverändert.
 */
export const KSP_EXPERTE = { nom: "ein Kindersparplan-Experte", dat: "einem Kindersparplan-Experten", akk: "einen Kindersparplan-Experten" } as const;

/** „ein Kindersparplan-Experte“ als Vermittler; von = Firma („digitaler KI-Assistent von Valtureon“). Rein. */
export function kspExperte(von?: string | null): VermittlerName {
  return { ...KSP_EXPERTE, experte: true, ...(von?.trim() && !istExperte(von) ? { von: von.trim() } : {}) };
}

/** Steht für den Vermittler „ein Kindersparplan-Experte“ (in einem der Fälle)? Rein. */
export function istExperte(s: string | null | undefined): boolean {
  return /\bKindersparplan-Experten?\b/i.test(s ?? "");
}

/** Vermittler im Akkusativ („für Herrn Kannapinn“, „für einen Kindersparplan-Experten“). */
export function akkVon(person: VermittlerName): string {
  return person.akk ?? person.dat;
}

/** Nach „KI-Assistent von …“: die Person im Dativ, beim Kindersparplan-Experten die Firma. */
export function assistentVon(person: VermittlerName, firm?: string | null): string {
  return person.experte ? person.von || firm?.trim() || "uns" : person.dat;
}

/**
 * „die Erstinformation zu Herrn Kannapinn als Versicherungsvermittler“; beim Kindersparplan-Experten ohne Person
 * („unsere Erstinformation als Versicherungsvermittler“), denn sie gehört zum Vermittler der Anbieterangaben. Rein.
 */
export function erstinfoBezug(dat: string): string {
  return istExperte(dat) ? "unsere Erstinformation als Versicherungsvermittler" : `die Erstinformation zu ${dat} als ${vermittlerBeruf(dat)}`;
}

/** Erster Buchstabe groß (Satzanfang). */
export function gross(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Sicherheitsnetz beim Versand: „ein Kindersparplan-Experte“ am Satzanfang groß („Ein Kindersparplan-Experte hält sich
 * …“). Nach einer Begrüßung mit Komma bleibt es klein. Rein.
 */
export function expertenSatzanfang(text: string): string {
  if (!text || !/Kindersparplan-Experte/.test(text)) return text;
  return text.replace(/(^|[.!?]\s+)([*_]?)ein(?=(?:em|en)? Kindersparplan-Experte)/g, "$1$2Ein");
}

/**
 * Vermittler als Person: Sie „Herr/Frau Nachname“ mit Anrede aus den Anbieterangaben, ohne Anrede Vor- und Nachname;
 * Du der Vorname. Der Agenturname (fallback) nur, wenn kein Personenname bekannt ist.
 */
export function vermittlerName(an: Ansprache, opts: { name?: string | null; anrede?: Salutation | null; fallback: string; experte?: boolean }): VermittlerName {
  // Kindersparplan (lead-anrede.ts ansprechpartner, vermittler.experte): fallback ist dann die Firma
  if (opts.experte) return kspExperte(opts.fallback);
  const name = (opts.name ?? "").replace(/\s+/g, " ").trim();
  const words = name.split(" ").filter(Boolean);
  const person = words.length >= 2 && !!vornameAus(name);
  if (an === "du") {
    const v = vornameAus(name);
    const n = v ?? opts.fallback;
    return { nom: n, dat: n };
  }
  if (!person) return { nom: opts.fallback, dat: opts.fallback };
  if (opts.anrede) {
    const last = words.at(-1)!;
    return { nom: `${opts.anrede} ${last}`, dat: `${opts.anrede === "Herr" ? "Herrn" : "Frau"} ${last}` };
  }
  return { nom: name, dat: name };
}

/** „Versicherungsvermittlerin“, wenn der Vermittler als „Frau …“ genannt wird, sonst „Versicherungsvermittler“ (Go-live-Prüfung 19.11.2026). */
export function vermittlerBeruf(genannt: string | null | undefined): string {
  return /^Frau\s\S/.test((genannt ?? "").trim()) ? "Versicherungsvermittlerin" : "Versicherungsvermittler";
}

/** Wird der Vermittler mit Herr/Frau genannt (dann gilt die Regel „nie Vorname Nachname“)? */
export function mitAnrede(person: VermittlerName): boolean {
  return /^(Herr|Frau) \S/.test(person.nom);
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Wörter, nach denen der Name gebeugt steht (Dativ bzw. Akkusativ: bei „Herr“ beide „Herrn“). */
const GEBEUGT_NACH =
  /(?:^|[\s(„"])(mit|von|vom|bei|für|an|zu|gegenüber|über|durch|ohne|um|nach|aus|seit|vor|hinter|neben|auf|dem|den|habe|hat|haben|erreichen|erreicht|kontaktieren|fragen|informiere|informiert)\s+$/i;

/**
 * Sicherheitsnetz (wie ohneGedankenstriche): ersetzt „Ole Kannapinn“ (auch „Herr Ole Kannapinn“) in einem Text an einen
 * gesiezten Lead durch „Herr Kannapinn“ bzw. nach Präposition „Herrn Kannapinn“. Nur wenn die Anrede bekannt ist
 * (sonst ist Vor- und Nachname richtig). Dateinamen (…pdf) und Adressen bleiben unverändert. Rein.
 */
export function vermittlerNennungKorrigieren(text: string, o: { voll: string | null | undefined; person: VermittlerName; an: Ansprache }): string {
  const voll = (o.voll ?? "").replace(/\s+/g, " ").trim();
  if (o.an !== "sie" || !text || !mitAnrede(o.person) || voll.split(" ").length < 2) return text;
  const re = new RegExp(`(?:\\b(?:Herrn?|Frau)\\s+)?${esc(voll).replace(/ /g, "\\s+")}(?![\\w.-]*\\.pdf)(?![\\w-])`, "g");
  return text.replace(re, (hit, offset: number, all: string) => {
    const vor = all.slice(Math.max(0, offset - 40), offset);
    // Teil einer Adresse oder eines Dateinamens: lassen
    if (/[/_=]$/.test(vor) || /https?:\/\/\S*$/.test(vor)) return hit;
    return GEBEUGT_NACH.test(vor) ? o.person.dat : o.person.nom;
  });
}

/**
 * Prompt-Regel für den Assistenten (feste Regel, Ole 17.11.2026). voll = Vor- und Nachname des Vermittlers.
 */
export function nennungsRegel(an: Ansprache, person: VermittlerName, voll: string | null | undefined): string {
  const name = (voll ?? "").trim();
  if (person.experte)
    return [
      `- Feste Regel (hat Vorrang): Beim Kindersparplan nennst du keinen Personennamen für den Berater, auch keinen aus dem Wissen, den Anweisungen oder der Erstinformation. Schreib stattdessen „${person.nom}“ (am Satzanfang „Ein Kindersparplan-Experte“), nach mit, von, bei: „${person.dat}“, nach für: „${akkVon(person)}“.`,
      `  Beispiele: „In einem kurzen Videotermin zeigt ${an === "du" ? "dir" : "Ihnen"} ${person.nom}, wie …“, „Termin mit ${person.dat}“.`,
    ].join("\n");
  if (an === "du") return `- Den Vermittler nennst du beim Vornamen („${person.nom}“), nie mit Vor- und Nachnamen.`;
  if (!mitAnrede(person)) return `- Den Vermittler nennst du „${person.nom}“.`;
  return [
    `- Feste Regel (hat Vorrang): Den Vermittler nennst du immer „${person.nom}“ (Nominativ: „${person.nom} zeigt Ihnen …“), nach mit, von, für, bei: „${person.dat}“ („Termin mit ${person.dat}“).`,
    name && name !== person.nom ? `  Nie „${name}“, nie den Vornamen allein, nie „${person.nom.split(" ")[0]} ${name}“.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}


const FIRMA_WORT = /^(company|co\.?|inc\.?|ltd\.?|ag|ug|gmbh|kg|ohg|gbr|e\.?\s?k\.?|group|gruppe|holding|services?|solutions|consulting|partner|agentur|versicherung(en)?|finanz\w*|makler\w*|büro|buero|&|und|test)$/i;

/**
 * Name in der Begrüßung des Vermittlers in der App („Guten Abend, Herr Kannapinn“, Ole 18.11.2026): Sie mit Anrede
 * „Herr/Frau Nachname“, ohne Anrede Vor- und Nachname; Du der Vorname. Kein plausibler Personenname (z. B. Firmenname
 * im Namensfeld, nur ein Wort): null, dann nur „Guten Abend“.
 */
export function grussName(o: { name?: string | null; anrede?: Salutation | null; du?: boolean }): string | null {
  const name = (o.name ?? "").replace(/\s+/g, " ").trim();
  const words = name.split(" ").filter(Boolean);
  const vorname = vornameAus(name);
  if (words.length < 2 || !vorname || !/^\p{Lu}[\p{L}'-]+$/u.test(words.at(-1)!) || words.some((w) => FIRMA_WORT.test(w))) return null;
  if (o.du) return vorname;
  return o.anrede ? `${o.anrede} ${words.at(-1)}` : name;
}
