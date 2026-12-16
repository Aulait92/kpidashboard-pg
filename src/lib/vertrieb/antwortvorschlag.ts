// Antwortvorschläge auf Cold-Mail-Antworten (Ole, 24.11.2026): „Auf diese Mails brauche ich automatische
// Antwortvorschläge, die ich direkt raussenden kann und wo dann die nötigen Aktionen (Löschung etc.) vollzogen werden.“
//
// Reine Funktionen ohne Datenbank (Tests: tests/unit/antwortvorschlag.test.ts). Versand und Aktionen in
// lib/vertrieb/antwortvorschlag-server.ts, Anzeige in der Karte „Cold Mails“ der Kontaktakte.
//
// Einordnung nur nach Regeln, ohne KI (keine Mailinhalte an einen KI-Anbieter, Datenminimierung): Datenschutz und
// Recht aus lib/vertrieb/nie-kontaktieren.ts (dsgvoAusAntwort) bzw. der gespeicherten Kategorie (SalesEmail.rechtsArt),
// Abmeldung aus demselben Befund, sonst die gespeicherte Einordnung (positiv, später, negativ, neutral, automatisch).
// Texte: Rechtstexte aus lib/vertrieb/datenschutz-recht.ts (geprüft, docs/recht/2026-11-24-antwortvorschlaege.md),
// Vertriebstexte hier. Sie- oder Du-Form wie in der Anfrage, ohne Gedankenstriche, unterschrieben von Ole.

import { PROVIDER } from "@/lib/legal-texts";
import { anredeZeileMail as anredeZeile, type AnredeKontakt } from "@/lib/ansprache";
import { dsgvoAusAntwort, datumDe } from "@/lib/vertrieb/nie-kontaktieren";
import { eigenerText } from "@/lib/vertrieb/spaeter";
import {
  ABMAHNUNG_HINWEIS,
  istRechtsArt,
  rechtsArtAusBefund,
  rechtsFrist,
  vorlageAuskunft,
  vorlageLoeschung,
  vorlageWiderspruch,
  type AuskunftAkte,
  type RechtsArt,
  type Vorlage,
} from "@/lib/vertrieb/datenschutz-recht";

export const VORSCHLAG_ARTEN = ["auskunft", "loeschung", "widerspruch", "abmahnung", "kein_interesse", "positiv", "frage", "spaeter", "abwesenheit"] as const;
export type VorschlagArt = (typeof VORSCHLAG_ARTEN)[number];

export const VORSCHLAG_LABEL: Record<VorschlagArt, string> = {
  auskunft: "Auskunft (Art. 15)",
  loeschung: "Löschung (Art. 17)",
  widerspruch: "Widerspruch bzw. Abmeldung",
  abmahnung: "Beschwerde bzw. Abmahnung",
  kein_interesse: "Kein Interesse",
  positiv: "Interesse",
  frage: "Frage",
  spaeter: "Später",
  abwesenheit: "Abwesenheit",
};

/** Arten, nach denen der Kontakt gesperrt wird („Nie kontaktieren“, Instantly-Blocklist, Verloren). */
export const SPERR_ARTEN: readonly VorschlagArt[] = ["auskunft", "loeschung", "widerspruch", "kein_interesse"];

export type Einordnung = {
  art: VorschlagArt;
  /** Fall „Datenschutz und Recht“ (Nachweisprotokoll, Frist) oder null (z. B. reine Abmeldung) */
  rechtsArt: RechtsArt | null;
  /** ausdrückliches Löschverlangen (Art. 17): nach dem Senden löschen */
  loeschen: boolean;
};

export type AntwortMail = {
  text: string | null;
  subject: string | null;
  sentiment: string | null;
  isAutoReply: boolean;
  /** gespeicherte Kategorie „Datenschutz/Recht“ */
  rechtsArt?: string | null;
};

/**
 * Einordnung einer eingehenden Antwort. Reihenfolge: Datenschutz und Recht (Abmahnung vor Auskunft vor Löschung vor
 * Widerspruch), Abmeldung, Abwesenheit, dann die gespeicherte Einordnung.
 */
export function antwortEinordnen(m: AntwortMail): Einordnung {
  const befund = dsgvoAusAntwort(m.text, m.subject);
  const gespeichert = istRechtsArt(m.rechtsArt) ? m.rechtsArt : null;
  const rechtsArt = gespeichert ?? (m.isAutoReply ? null : rechtsArtAusBefund(befund));
  const loeschen = befund.loeschen || rechtsArt === "loeschung";
  if (rechtsArt) return { art: rechtsArt, rechtsArt, loeschen };
  if (m.isAutoReply) return { art: "abwesenheit", rechtsArt: null, loeschen: false };
  if (befund.grund === "austragen") return { art: "widerspruch", rechtsArt: null, loeschen: false };
  switch (m.sentiment) {
    case "POSITIV":
      return { art: "positiv", rechtsArt: null, loeschen: false };
    case "SPAETER":
      return { art: "spaeter", rechtsArt: null, loeschen: false };
    case "NEGATIV":
      return { art: "kein_interesse", rechtsArt: null, loeschen: false };
    default:
      return { art: "frage", rechtsArt: null, loeschen: false };
  }
}

/** Schreibt der Kontakt per Du (nur eigener Text, ohne Zitat und Signatur)? Dann antworten wir auch per Du. */
export function duErkannt(text: string | null | undefined): boolean {
  const t = eigenerText(text);
  // Großgeschriebenes „Sie“/„Ihnen“/„Ihre“ mitten im Satz = Sie-Form; sonst Du-Wörter
  if (/(?:^|[^.!?\n]\s)(Sie|Ihnen|Ihre[mnrs]?)\b/.test(t)) return false;
  return /\b(du|dich|dir|dein\w*|euch|euer|eure\w*)\b/i.test(t);
}

/** Gesetzliche Frist für die Antwort (Art. 12 Abs. 3 DSGVO): ein Monat ab Eingang. Intern gilt rechtsFrist (7 Tage). */
export function gesetzlicheFrist(eingang: Date): Date {
  const d = new Date(eingang);
  const tag = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const letzter = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(tag, letzter));
  return d;
}

/** Fristen zur Anzeige (Rechtsfälle außer Abmahnung): intern 7 Tage, gesetzlich ein Monat. */
export function fristen(e: Einordnung, eingang: Date): { intern: string; gesetzlich: string } | null {
  if (!e.rechtsArt || e.rechtsArt === "abmahnung") return null;
  return { intern: datumDe(rechtsFrist(e.rechtsArt, eingang)), gesetzlich: datumDe(gesetzlicheFrist(eingang)) };
}

export type VorschlagKontext = {
  kontakt: AnredeKontakt;
  du: boolean;
  /** Betreff der eingehenden Antwort (für „Re: …“) */
  betreffAntwort: string | null;
  /** persönlicher Buchungslink (Interesse, Frage) */
  buchungslink: string | null;
  /** Akte für die Auskunft (Art. 15) */
  akte?: AuskunftAkte | null;
  /** persönlicher Kontakt außer Mails laut Akte (Anrufe, Termine) */
  persoenlicherKontakt?: boolean;
  /** geplantes Später-Follow-up (Text „im März 2027“) */
  spaeterAm?: Date | null;
  /** Löschung kann nicht automatisch erfolgen (Kunde, Lead eines Kunden …): dann Widerspruchstext statt Löschbestätigung */
  loeschAusnahme?: boolean;
  now: Date;
};

const GRUSS_VERTRIEB = `Viele Grüße\n${PROVIDER.manager}\n${PROVIDER.name}`;
const re = (betreff: string | null, fallback: string) => {
  const b = (betreff ?? "").trim();
  if (!b) return fallback;
  return /^(re|aw|antw)\s*:/i.test(b) ? b : `Re: ${b}`;
};
const monat = (d: Date) => d.toLocaleDateString("de-DE", { month: "long", year: "numeric", timeZone: "Europe/Berlin" });

/** Ergebnis: Vorlage zum Senden, oder kein Text mit Hinweis (Abmahnung: nie selbst antworten; Abwesenheit: nichts tun). */
export type Vorschlag = { vorlage: Vorlage | null; hinweis: string | null };

/**
 * Text des Antwortvorschlags. Rechtstexte aus datenschutz-recht.ts (Auskunft mit kurzer Antwort auf die Fragen vorab,
 * bei Löschverlangen mit Ankündigung der Löschung), Vertriebstexte kurz mit Termin-Link.
 */
export function antwortVorschlag(e: Einordnung, ctx: VorschlagKontext): Vorschlag {
  // Rechtstexte (Auskunft, Löschung, Widerspruch) gibt es nur in Sie-Form (datenschutz-recht.ts), Anrede passend dazu
  const recht = e.art === "auskunft" || e.art === "loeschung" || e.art === "widerspruch";
  const an = ctx.du && !recht ? "du" : "sie";
  // Mails „Hallo Herr …“ (Ole, 16.12.2026), Rechtstexte bleiben förmlich „Guten Tag Herr …“
  const anrede = recht ? anredeZeile(an, ctx.kontakt).replace(/^Hallo /, "Guten Tag ") : anredeZeile(an, ctx.kontakt);
  const t = (sie: string, du: string) => (ctx.du ? du : sie);
  const link = ctx.buchungslink;
  switch (e.art) {
    case "abwesenheit":
      return { vorlage: null, hinweis: "Automatische Antwort: nichts zu tun." };
    case "abmahnung":
      return { vorlage: null, hinweis: `${ABMAHNUNG_HINWEIS} Nicht selbst antworten. Der Kontakt ist gesperrt.` };
    case "auskunft": {
      if (!ctx.akte) return { vorlage: null, hinweis: "Akte für die Auskunft nicht verfügbar." };
            return { vorlage: vorlageAuskunft(anrede, ctx.akte), hinweis: null };
    }
    case "loeschung":
      if (ctx.loeschAusnahme) return { vorlage: vorlageWiderspruch(anrede), hinweis: null };
      return { vorlage: vorlageLoeschung(anrede, ctx.now), hinweis: null };
    case "widerspruch":
      return { vorlage: vorlageWiderspruch(anrede), hinweis: null };
    case "kein_interesse":
      return {
        vorlage: {
          betreff: re(ctx.betreffAntwort, t("Ihre Rückmeldung", "Deine Rückmeldung")),
          text: [
            anrede,
            t(
              "danke für Ihre Rückmeldung. Dann schreibe ich Sie nicht mehr an, Ihre Adresse ist aus unserem Verteiler entfernt.",
              "danke für deine Rückmeldung. Dann schreibe ich dich nicht mehr an, deine Adresse ist aus unserem Verteiler entfernt.",
            ),
            t("Alles Gute für Ihre Agentur.", "Alles Gute für deine Agentur."),
            GRUSS_VERTRIEB,
          ].join("\n\n"),
        },
        hinweis: null,
      };
    case "positiv":
    case "frage": {
      const einstieg =
        e.art === "positiv"
          ? t("danke für Ihre Rückmeldung, das freut mich.", "danke für deine Rückmeldung, das freut mich.")
          : t("danke für Ihre Nachricht.", "danke für deine Nachricht.");
      const termin = link
        ? t(
            `Am einfachsten zeige ich Ihnen alles in einem kurzen Gespräch. Hier können Sie sich direkt einen passenden Termin aussuchen:\n${link}`,
            `Am einfachsten zeige ich dir alles in einem kurzen Gespräch. Hier kannst du dir direkt einen passenden Termin aussuchen:\n${link}`,
          )
        : t(
            "Am einfachsten zeige ich Ihnen alles in einem kurzen Gespräch. Wann passt es Ihnen in den nächsten Tagen?",
            "Am einfachsten zeige ich dir alles in einem kurzen Gespräch. Wann passt es dir in den nächsten Tagen?",
          );
      return {
        vorlage: { betreff: re(ctx.betreffAntwort, t("Ihre Rückmeldung", "Deine Rückmeldung")), text: [anrede, einstieg, termin, GRUSS_VERTRIEB].join("\n\n") },
        hinweis: link ? null : "Kein Buchungslink eingerichtet: Terminvorschlag ohne Link.",
      };
    }
    case "spaeter": {
      const wann = ctx.spaeterAm ? ` im ${monat(ctx.spaeterAm)}` : " zu einem späteren Zeitpunkt";
      return {
        vorlage: {
          betreff: re(ctx.betreffAntwort, t("Ihre Rückmeldung", "Deine Rückmeldung")),
          text: [anrede, t(`danke für Ihre Rückmeldung. Gern melde ich mich${wann} wieder bei Ihnen.`, `danke für deine Rückmeldung. Gern melde ich mich${wann} wieder bei dir.`), GRUSS_VERTRIEB].join(
            "\n\n",
          ),
        },
        hinweis: null,
      };
    }
  }
}

/** Was „Senden und erledigen“ danach tut (eine Zeile unter dem Knopf). */
export function aktionenText(e: Einordnung, opts: { loeschAusnahme?: boolean } = {}): string {
  if (SPERR_ARTEN.includes(e.art)) {
    const teile = ["Nie kontaktieren", "Instantly gestoppt", "Aufgaben erledigt", "Verloren"];
    if (e.loeschen && !opts.loeschAusnahme) teile.push("danach alle Daten gelöscht (Art. 17)");
    return `Danach: ${teile.join(", ")}.`;
  }
  if (e.art === "positiv" || e.art === "frage") return "Danach: Antwort-Aufgabe erledigt, Nachfassen in 2 Werktagen.";
  if (e.art === "spaeter") return "Danach: Antwort-Aufgabe erledigt, das Später-Follow-up bleibt.";
  return "";
}

/** Gibt es zur Art etwas zu senden? */
export const sendbareArt = (a: VorschlagArt) => a !== "abmahnung" && a !== "abwesenheit";
