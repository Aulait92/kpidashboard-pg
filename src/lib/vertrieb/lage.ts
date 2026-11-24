// „Lage erkennen“ im Vertriebs-CRM (Ole, 24.11.2026): „Die Nachfassemails und WhatsApps müssen noch smarter werden. Das
// Tool muss anhand des bisherigen Verlaufs erkennen, was der nächste Schritt ist und die Mail entsprechend anpassen.“
//
// Rein (ohne Datenbank, ohne KI): aus Stufe, Verlauf, Aufgaben, Antworten aus Instantly, Angeboten, Terminen, Video bzw.
// Präsentation und früheren „Nicht erreicht“-Nachrichten wird die Lage bestimmt (erkenneLage), dazu je Lage ein Text
// für Mail und WhatsApp (lageText, lageWhatsApp) in Sie- und Du-Form, ohne Gedankenstriche. Daten laden:
// lib/vertrieb/lage-server.ts. Genutzt im Fenster „Eintragen“ → Anruf → „Nicht erreicht“ (nicht-erreicht-server.ts)
// und im E-Mail-Fenster der Kontaktakte (crm-mail-server.ts, email-knopf.tsx).
//
// Reihenfolge der Regeln (die erste passende gilt): Termin geplant, Termin verpasst, mehrfach ohne Antwort (letzter
// Versuch), Angebot offen (geöffnet bzw. nicht geöffnet), nach dem Termin, Video geschickt (gesehen bzw. nicht),
// Mail beantwortet, positive Antwort, später, Anfrage, sonst allgemein (dann gilt der bisherige Text).
//
// A/B-Test (AGENTS.md, Lernbuch docs/firma/ab-tests.md, Test vertrieb_nachfassen_lage): Die Texte je Lage hat Ole
// direkt beauftragt, sie sind Standard (Fassung A: erst „ich habe eben versucht, Sie anzurufen“, dann der Bezug). Fassung
// B ändert genau eins: Der Bezug (Video, Angebot, Termin …) steht vorn, der Anrufversuch nur als Satz am Ende.

import { createHash } from "node:crypto";
import { a, type Ansprache } from "@/lib/ansprache";
import { terminKurz, terminTagZeit } from "@/lib/vertrieb/entscheidungs-call";

const TAG = 86_400_000;

export type LageArt =
  | "termin_geplant"
  | "termin_verpasst"
  | "letzter_versuch"
  | "angebot_offen"
  | "angebot_geoeffnet"
  | "nach_termin"
  | "video_gesehen"
  | "video_geschickt"
  | "mail_beantwortet"
  | "positive_antwort"
  | "spaeter"
  | "anfrage"
  | "allgemein";

export const LAGE_ARTEN: LageArt[] = [
  "termin_geplant",
  "termin_verpasst",
  "letzter_versuch",
  "angebot_offen",
  "angebot_geoeffnet",
  "nach_termin",
  "video_gesehen",
  "video_geschickt",
  "mail_beantwortet",
  "positive_antwort",
  "spaeter",
  "anfrage",
  "allgemein",
];

/** Was wir über den Kontakt wissen (nur, was die Regeln brauchen; keine Mailtexte). */
export type LageFakten = {
  stage: string;
  meetings: { startAt: Date; status: string; createdAt?: Date; verschiebenUrl?: string | null; videoWatchedAt?: Date | null }[];
  /** Verlaufseinträge (outcome wie gespeichert, z. B. „Termin: nicht erschienen“) */
  activities: { outcome: string | null; occurredAt: Date }[];
  /** Offene Aufgaben (Titel) */
  offeneAufgaben: string[];
  offers: { status: string; isTest?: boolean; sentAt: Date | null; viewedAt: Date | null; acceptedAt: Date | null; createdAt: Date; url?: string | null }[];
  /** Mails mit dem Kontakt: IN = Antwort des Kontakts (ohne Abwesenheitsnotizen), OUT = von uns (Instantly-Unibox) */
  emails: { richtung: "IN" | "OUT"; sentiment: string | null; sentAt: Date; subject: string | null; video: boolean }[];
  /** Eingehende WhatsApps im Support-Chat */
  waEingehend: Date[];
  /** Aufrufe der Verkaufspräsentation */
  praesentationAufrufe: Date[];
  /** Formular-Anfrage (Meta, Website …) */
  anfrageAm: Date | null;
  /** Frühere „Nicht erreicht“-Mails bzw. -WhatsApps (je Sendung ein Datum) */
  neNachrichten: Date[];
};

export type Lage = {
  art: LageArt;
  /** Eine Zeile für Ole: „Video geschickt, noch nicht besprochen“ */
  hinweis: string;
  termin?: { startAt: Date; verschiebenUrl: string | null };
  /** Tage seit dem Anlass (Angebot gesendet) */
  tage?: number;
  /** „zur Neukundengewinnung“ aus dem Betreff, sonst null */
  thema?: string | null;
  angebotUrl?: string | null;
  bedenkzeit?: boolean;
};

// Aufgaben- und Verlaufstitel (lib/vertrieb/crm.ts OUTCOMES, lib/vertrieb/instantly-eigene-antwort.ts)
const NACHFASSEN_VIDEO = "Nachfassen: Video angesehen?";
const NACHFASSEN_MAIL = "Nachfassen nach Antwort per Mail";
const NICHT_ERSCHIENEN = /nicht erschienen/i;
const BEDENKZEIT = /Bedenkzeit/i;
const UNTERLAGEN = /^Unterlagen gesendet/i;
const ANGEBOT_ZU = ["draft", "declined", "superseded", "accepted"];

const tageSeit = (d: Date, now: Date) => Math.max(0, Math.floor((now.getTime() - d.getTime()) / TAG));
const neuer = (d: Date | null | undefined, als: Date) => !!d && d.getTime() > als.getTime();
const binnen = (d: Date | null | undefined, now: Date, tage: number) => !!d && now.getTime() - d.getTime() <= tage * TAG && d.getTime() <= now.getTime();

/** „AW: Frage zur Neukundengewinnung“ → „zur Neukundengewinnung“; sonst null. */
export function videoThema(subject: string | null | undefined): string | null {
  const s = (subject ?? "").replace(/^\s*((AW|RE|WG|FW|FWD)\s*:\s*)+/i, "").trim();
  const m = /\b(zur|zum)\s+([A-ZÄÖÜ][\wÄÖÜäöüß-]{2,40})\b/.exec(s);
  return m ? `${m[1]} ${m[2]}` : null;
}

/** Lage aus dem Verlauf bestimmen (deterministisch, erste passende Regel). */
export function erkenneLage(f: LageFakten, now: Date): Lage {
  // Termin geplant
  const kommend = f.meetings
    .filter((m) => m.status === "GEPLANT" && m.startAt.getTime() > now.getTime())
    .sort((x, y) => x.startAt.getTime() - y.startAt.getTime())[0];
  if (kommend) {
    return { art: "termin_geplant", hinweis: `Termin am ${terminKurz(kommend.startAt)} geplant`, termin: { startAt: kommend.startAt, verschiebenUrl: kommend.verschiebenUrl ?? null } };
  }

  // Termin verpasst: letzter Termin der letzten 30 Tage, danach „nicht erschienen“ (oder Aufgabe „Neuen Termin vereinbaren“)
  const vergangen = f.meetings
    .filter((m) => m.status === "GEPLANT" && m.startAt.getTime() <= now.getTime() && binnen(m.startAt, now, 30))
    .sort((x, y) => y.startAt.getTime() - x.startAt.getTime())[0];
  const nichtErschienen = vergangen
    ? f.activities.some((x) => NICHT_ERSCHIENEN.test(x.outcome ?? "") && x.occurredAt.getTime() >= vergangen.startAt.getTime() - 3_600_000)
    : f.activities.some((x) => NICHT_ERSCHIENEN.test(x.outcome ?? "") && binnen(x.occurredAt, now, 30));
  if (nichtErschienen || (vergangen && f.offeneAufgaben.includes("Neuen Termin vereinbaren"))) {
    const am = vergangen?.startAt ?? null;
    return { art: "termin_verpasst", hinweis: am ? `Termin am ${terminKurz(am)} verpasst` : "Termin verpasst", termin: am ? { startAt: am, verschiebenUrl: null } : undefined };
  }

  // Mehrfach ohne Antwort: schon zwei „Nicht erreicht“-Nachrichten (60 Tage) ohne Antwort danach
  const antworten = [...f.emails.filter((e) => e.richtung === "IN").map((e) => e.sentAt), ...f.waEingehend];
  const letzteAntwort = antworten.reduce<Date | null>((m, d) => (!m || d.getTime() > m.getTime() ? d : m), null);
  // Mail und WhatsApp derselben Runde (gleicher Tag) zählen als ein Versuch
  const runden = [...new Map(f.neNachrichten.map((d) => [d.toISOString().slice(0, 10), d])).values()];
  const ohneAntwort = runden.filter((d) => binnen(d, now, 60) && (!letzteAntwort || d.getTime() > letzteAntwort.getTime()));
  if (ohneAntwort.length >= 2) return { art: "letzter_versuch", hinweis: `${ohneAntwort.length} Nachrichten ohne Antwort, letzter Versuch` };

  // Angebot offen (gesendet in den letzten 60 Tagen, nicht angenommen oder abgelehnt)
  const angebot = f.offers
    .filter((o) => !o.isTest && !ANGEBOT_ZU.includes(o.status) && !o.acceptedAt && binnen(o.sentAt, now, 60))
    .sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime())[0];
  if (angebot?.sentAt) {
    const tage = tageSeit(angebot.sentAt, now);
    const seit = tage === 0 ? "seit heute" : tage === 1 ? "seit gestern" : `seit ${tage} Tagen`;
    return angebot.viewedAt
      ? { art: "angebot_geoeffnet", hinweis: `Angebot offen ${seit}, geöffnet`, tage, angebotUrl: angebot.url ?? null }
      : { art: "angebot_offen", hinweis: `Angebot offen ${seit}, noch nicht geöffnet`, tage, angebotUrl: angebot.url ?? null };
  }

  // Nach dem Termin: „Bedenkzeit“ bzw. Termin in den letzten 21 Tagen gehabt
  const bedenkzeit = f.activities.some((x) => BEDENKZEIT.test(x.outcome ?? "") && binnen(x.occurredAt, now, 30));
  const gehabt = vergangen && binnen(vergangen.startAt, now, 21) ? vergangen : null;
  if (bedenkzeit || gehabt) {
    return {
      art: "nach_termin",
      hinweis: bedenkzeit ? "Termin gehabt, Bedenkzeit" : `Termin am ${terminKurz(gehabt!.startAt)} gehabt, noch keine Entscheidung`,
      bedenkzeit,
      termin: gehabt ? { startAt: gehabt.startAt, verschiebenUrl: null } : undefined,
    };
  }

  // Video geschickt (Mail mit Video, Aufgabe „Nachfassen: Video angesehen?“ oder „Unterlagen gesendet“, 30 Tage)
  const videoMail = f.emails
    .filter((e) => e.richtung === "OUT" && e.video && binnen(e.sentAt, now, 30))
    .sort((x, y) => y.sentAt.getTime() - x.sentAt.getTime())[0];
  const unterlagen = f.activities.filter((x) => UNTERLAGEN.test(x.outcome ?? "") && binnen(x.occurredAt, now, 30)).sort((x, y) => y.occurredAt.getTime() - x.occurredAt.getTime())[0];
  const videoAm = videoMail?.sentAt ?? unterlagen?.occurredAt ?? null;
  if (videoAm || f.offeneAufgaben.includes(NACHFASSEN_VIDEO)) {
    const ab = videoAm ?? new Date(now.getTime() - 30 * TAG);
    const gesehen = f.praesentationAufrufe.some((d) => neuer(d, ab)) || f.meetings.some((m) => neuer(m.videoWatchedAt, ab));
    // Thema aus dem Betreff unserer Mail bzw. der Antwort davor („AW: Frage zur Neukundengewinnung“)
    const thema = videoThema(videoMail?.subject) ?? videoThema(f.emails.filter((e) => e.richtung === "IN").sort((x, y) => y.sentAt.getTime() - x.sentAt.getTime())[0]?.subject);
    return gesehen
      ? { art: "video_gesehen", hinweis: "Video geschickt und angesehen, noch nicht besprochen", thema }
      : { art: "video_geschickt", hinweis: "Video geschickt, noch nicht besprochen", thema };
  }

  // Auf eine Antwort per Mail geantwortet (ohne Video), seitdem nichts
  const letzteIn = f.emails.filter((e) => e.richtung === "IN").sort((x, y) => y.sentAt.getTime() - x.sentAt.getTime())[0];
  const outNachIn = letzteIn ? f.emails.some((e) => e.richtung === "OUT" && e.sentAt.getTime() > letzteIn.sentAt.getTime()) : false;
  if ((letzteIn && binnen(letzteIn.sentAt, now, 30) && outNachIn) || f.offeneAufgaben.includes(NACHFASSEN_MAIL)) {
    return { art: "mail_beantwortet", hinweis: "Auf die Antwort per Mail reagiert, noch keine Rückmeldung" };
  }

  // Positive Antwort, noch nicht beantwortet
  if (letzteIn && letzteIn.sentiment === "POSITIV" && binnen(letzteIn.sentAt, now, 30)) {
    return { art: "positive_antwort", hinweis: "Positive Antwort per Mail, noch kein Gespräch" };
  }

  // Später
  if (f.stage === "SPAETER" || (letzteIn && letzteIn.sentiment === "SPAETER")) {
    return { art: "spaeter", hinweis: "Wollte später wieder sprechen" };
  }

  // Anfrage über ein Formular (30 Tage)
  if (binnen(f.anfrageAm, now, 30)) return { art: "anfrage", hinweis: "Anfrage über das Formular, noch kein Gespräch" };

  return { art: "allgemein", hinweis: "Kein besonderer Anlass, allgemeine Nachricht" };
}

// ─── Texte je Lage ───────────────────────────────────────────────────────

export type LageFassung = "a" | "b";
export type LageTextOpts = {
  du: boolean;
  /** „nicht_erreicht“: nach einem erfolglosen Anruf; „mail“: Mail aus der Kontaktakte (ohne Anrufbezug) */
  anlass: "nicht_erreicht" | "mail";
  buchungslink: string | null;
  fassung?: LageFassung;
};
export type LageText = { subject: string; paragraphs: string[]; button: { label: string; url: string } | null };

type Bausteine = {
  subject: string;
  /** Bezug (erster Satz nach dem Anrufversuch) */
  kontext: string;
  /** Bezug, wenn kein Anruf vorausging (Mail aus der Kontaktakte); sonst kontext */
  kontextMail?: string;
  /** Nächster Schritt (Satz vor dem Knopf) */
  aktion: string;
  button: { label: string; url: string } | null;
  /** Anrufversuch (Fassung A vorn, Fassung B als Satz am Ende) */
  anruf?: string;
  anrufEnde?: string;
};

const PRONOMEN_GROSS = /^(Sie|Ihnen|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihres)\b/;
/** Erster Absatz nach der Anrede („Hallo Herr Weber,“) beginnt klein, außer mit Sie/Ihnen/Ihr. */
export function klein(s: string): string {
  return !s || PRONOMEN_GROSS.test(s) ? s : s[0].toLowerCase() + s.slice(1);
}

function bausteine(l: Lage, an: Ansprache, link: string | null): Bausteine | null {
  const termin = (label = "Termin aussuchen") => (link ? { label, url: link } : null);
  const buchen = link
    ? a(an, "Such dir dafür gern direkt einen passenden Termin aus.", "Suchen Sie sich dafür gern direkt einen passenden Termin aus.")
    : a(an, "Antworte mir gern mit einer Zeit, zu der ich dich gut erreiche.", "Antworten Sie mir gern mit einer Zeit, zu der ich Sie gut erreiche.");
  const gespraech = a(an, "Am einfachsten klären wir das in einem kurzen Gespräch von 15 Minuten.", "Am einfachsten klären wir das in einem kurzen Gespräch von 15 Minuten.");
  switch (l.art) {
    case "termin_geplant": {
      const t = terminTagZeit(l.termin!.startAt);
      const url = l.termin!.verschiebenUrl;
      return {
        subject: `Unser Termin am ${t.tag}`,
        kontext: `Wir sprechen uns wie geplant am ${t.tag} um ${t.zeit} Uhr.`,
        kontextMail: `Ich freue mich auf unser Gespräch am ${t.tag} um ${t.zeit} Uhr.`,
        aktion: url
          ? a(an, "Falls der Termin doch nicht mehr passt, kannst du ihn hier mit einem Klick verschieben.", "Falls der Termin doch nicht mehr passt, können Sie ihn hier mit einem Klick verschieben.")
          : a(an, "Falls der Termin doch nicht mehr passt, antworte mir einfach kurz.", "Falls der Termin doch nicht mehr passt, antworten Sie mir einfach kurz."),
        button: url ? { label: "Termin verschieben", url } : null,
      };
    }
    case "termin_verpasst": {
      const tag = l.termin ? `für ${terminTagZeit(l.termin.startAt).tag}` : "kürzlich";
      return {
        subject: "Neuer Termin für unser Gespräch",
        kontext: `Wir hatten ${tag} einen Termin, leider haben wir uns da verpasst. Das kann im Alltag schnell passieren.`,
        aktion: link
          ? a(an, "Such dir gern direkt einen neuen Termin aus, der besser in deinen Tag passt.", "Suchen Sie sich gern direkt einen neuen Termin aus, der besser in Ihren Tag passt.")
          : a(an, "Antworte mir gern kurz, wann es dir besser passt.", "Antworten Sie mir gern kurz, wann es Ihnen besser passt."),
        button: termin(),
      };
    }
    case "letzter_versuch":
      return {
        subject: "Soll ich mich weiter melden?",
        kontext: a(
          an,
          "Ich möchte dir nicht hinterhertelefonieren: Wenn das Thema gerade nicht passt, ist das völlig in Ordnung, ein kurzes Nein reicht mir.",
          "Ich möchte Ihnen nicht hinterhertelefonieren: Wenn das Thema gerade nicht passt, ist das völlig in Ordnung, ein kurzes Nein reicht mir.",
        ),
        kontextMail: a(
          an,
          "Ich habe dich zuletzt einige Male nicht erreicht und möchte dir nicht hinterhertelefonieren. Wenn das Thema gerade nicht passt, ist das völlig in Ordnung, ein kurzes Nein reicht mir.",
          "Ich habe Sie zuletzt einige Male nicht erreicht und möchte Ihnen nicht hinterhertelefonieren. Wenn das Thema gerade nicht passt, ist das völlig in Ordnung, ein kurzes Nein reicht mir.",
        ),
        aktion: link
          ? a(an, "Und wenn doch: Such dir gern direkt einen passenden Termin für ein kurzes Gespräch von 15 Minuten aus.", "Und wenn doch: Suchen Sie sich gern direkt einen passenden Termin für ein kurzes Gespräch von 15 Minuten aus.")
          : a(an, "Und wenn doch: Antworte mir mit einer Zeit, zu der ich dich gut erreiche.", "Und wenn doch: Antworten Sie mir mit einer Zeit, zu der ich Sie gut erreiche."),
        button: termin(),
        anruf: a(an, "ich habe eben noch einmal versucht, dich anzurufen, leider wieder ohne Erfolg.", "ich habe eben noch einmal versucht, Sie anzurufen, leider wieder ohne Erfolg."),
        anrufEnde: "Ich hatte es eben noch einmal telefonisch versucht.",
      };
    case "angebot_offen":
    case "angebot_geoeffnet": {
      const wann = l.tage === 0 ? "heute" : l.tage === 1 ? "gestern" : `vor ${l.tage} Tagen`;
      if (l.art === "angebot_offen") {
        return {
          subject: "Ist mein Angebot angekommen?",
          kontext: a(
            an,
            `Ich hatte dir ${wann} mein Angebot geschickt und wollte kurz nachfragen, ob es gut angekommen ist.`,
            `Ich hatte Ihnen ${wann} mein Angebot geschickt und wollte kurz nachfragen, ob es gut angekommen ist.`,
          ),
          aktion: l.angebotUrl
            ? a(an, "Hier kannst du es dir in Ruhe ansehen. Bei Fragen antworte mir einfach kurz.", "Hier können Sie es sich in Ruhe ansehen. Bei Fragen antworten Sie mir einfach kurz.")
            : a(an, "Bei Fragen antworte mir einfach kurz.", "Bei Fragen antworten Sie mir einfach kurz."),
          button: l.angebotUrl ? { label: "Angebot ansehen", url: l.angebotUrl } : null,
        };
      }
      return {
        subject: a(an, "Fragen zu deinem Angebot?", "Fragen zu Ihrem Angebot?"),
        kontext: a(
          an,
          `Ich hatte dir ${wann} mein Angebot geschickt und wollte kurz hören, ob noch Fragen offen sind.`,
          `Ich hatte Ihnen ${wann} mein Angebot geschickt und wollte kurz hören, ob noch Fragen offen sind.`,
        ),
        aktion: link
          ? a(an, "Wenn du magst, gehen wir es in 15 Minuten gemeinsam durch. Such dir dafür gern direkt einen Termin aus.", "Wenn Sie mögen, gehen wir es in 15 Minuten gemeinsam durch. Suchen Sie sich dafür gern direkt einen Termin aus.")
          : a(an, "Wenn du magst, gehen wir es kurz gemeinsam durch. Antworte mir einfach mit einer Zeit, die dir passt.", "Wenn Sie mögen, gehen wir es kurz gemeinsam durch. Antworten Sie mir einfach mit einer Zeit, die Ihnen passt."),
        button: termin(),
      };
    }
    case "nach_termin":
      return {
        subject: "Kurz nach unserem Gespräch",
        kontext: l.bedenkzeit
          ? a(
              an,
              "Du wolltest nach unserem Gespräch noch in Ruhe überlegen. Ich wollte kurz hören, wie es bei dir aussieht und ob noch Fragen offen sind.",
              "Sie wollten nach unserem Gespräch noch in Ruhe überlegen. Ich wollte kurz hören, wie es bei Ihnen aussieht und ob noch Fragen offen sind.",
            )
          : a(
              an,
              "Wir hatten vor Kurzem gesprochen, und ich wollte hören, wie es bei dir aussieht und ob noch Fragen offen sind.",
              "Wir hatten vor Kurzem gesprochen, und ich wollte hören, wie es bei Ihnen aussieht und ob noch Fragen offen sind.",
            ),
        aktion: link
          ? a(an, "Offene Punkte klären wir gern in einem kurzen Gespräch. Such dir dafür einfach einen Termin aus.", "Offene Punkte klären wir gern in einem kurzen Gespräch. Suchen Sie sich dafür einfach einen Termin aus.")
          : a(an, "Antworte mir gern kurz, dann melde ich mich.", "Antworten Sie mir gern kurz, dann melde ich mich."),
        button: termin(),
      };
    case "video_gesehen":
    case "video_geschickt": {
      const video = l.thema ? `das Video ${l.thema}` : "mein Video";
      const schritt =
        l.art === "video_gesehen"
          ? a(an, "Der nächste Schritt wäre ein kurzes Gespräch von 15 Minuten, in dem wir schauen, wie das konkret für dich aussehen würde.", "Der nächste Schritt wäre ein kurzes Gespräch von 15 Minuten, in dem wir schauen, wie das konkret für Sie aussehen würde.")
          : a(an, "Wenn du magst, zeige ich dir in einem kurzen Gespräch von 15 Minuten, wie das konkret für dich aussehen würde.", "Wenn Sie mögen, zeige ich Ihnen in einem kurzen Gespräch von 15 Minuten, wie das konkret für Sie aussehen würde.");
      return {
        subject: "Kurze Frage zum Video",
        kontext: a(an, `Ich hatte dir ${video} geschickt und wollte kurz hören, wie es dir gefallen hat.`, `Ich hatte Ihnen ${video} geschickt und wollte kurz hören, wie es Ihnen gefallen hat.`),
        aktion: `${schritt} ${buchen}`,
        button: termin(),
      };
    }
    case "mail_beantwortet":
      return {
        subject: "Kurze Rückfrage",
        kontext: a(an, "Ich hatte dir auf deine Nachricht geantwortet und wollte kurz nachhaken, ob noch etwas offen ist.", "Ich hatte Ihnen auf Ihre Nachricht geantwortet und wollte kurz nachhaken, ob noch etwas offen ist."),
        aktion: `${gespraech} ${buchen}`,
        button: termin(),
      };
    case "positive_antwort":
      return {
        subject: a(an, "Danke für deine Rückmeldung", "Danke für Ihre Rückmeldung"),
        kontext: a(an, "Vielen Dank für deine Rückmeldung auf meine Mail. Ich wollte dich dazu gern kurz persönlich sprechen.", "Vielen Dank für Ihre Rückmeldung auf meine Mail. Ich wollte Sie dazu gern kurz persönlich sprechen."),
        aktion: `${gespraech} ${buchen}`,
        button: termin(),
      };
    case "spaeter":
      return {
        subject: "Ich wollte mich noch einmal melden",
        kontext: a(an, "Du hattest mir gesagt, dass das Thema später für dich interessant wird, deshalb melde ich mich noch einmal.", "Sie hatten mir gesagt, dass das Thema später für Sie interessant wird, deshalb melde ich mich noch einmal."),
        aktion: link
          ? a(an, "Ist es bei dir inzwischen aktuell? Dann such dir gern direkt einen Termin für ein kurzes Gespräch von 15 Minuten aus.", "Ist es bei Ihnen inzwischen aktuell? Dann suchen Sie sich gern direkt einen Termin für ein kurzes Gespräch von 15 Minuten aus.")
          : a(an, "Ist es bei dir inzwischen aktuell? Dann antworte mir gern kurz.", "Ist es bei Ihnen inzwischen aktuell? Dann antworten Sie mir gern kurz."),
        button: termin(),
      };
    case "anfrage":
      return {
        subject: a(an, "Deine Anfrage bei performancegrowth", "Ihre Anfrage bei performancegrowth"),
        kontext: a(an, "Du hattest dich bei uns gemeldet, und ich wollte dich dazu gern kurz persönlich sprechen.", "Sie hatten sich bei uns gemeldet, und ich wollte Sie dazu gern kurz persönlich sprechen."),
        aktion: `${gespraech} ${buchen}`,
        button: termin(),
      };
    case "allgemein":
      return null;
  }
}

/**
 * Mail je Lage (Betreff, Absätze nach der Anrede, Knopf). null bei „allgemein“: dann gilt der bisherige Text
 * (nicht-erreicht.ts bzw. die gewählte Vorlage). Fassung A: Anrufversuch vorn, dann Bezug und nächster Schritt;
 * Fassung B: Bezug vorn, Anrufversuch als Satz am Ende. Ohne Anruf (anlass „mail“) gibt es nur eine Fassung.
 */
export function lageText(l: Lage, o: LageTextOpts): LageText | null {
  const an: Ansprache = o.du ? "du" : "sie";
  const b = bausteine(l, an, o.buchungslink);
  if (!b) return null;
  if (o.anlass === "mail") return { subject: b.subject, paragraphs: [klein(b.kontextMail ?? b.kontext), b.aktion], button: b.button };
  const anruf = b.anruf ?? a(an, "ich habe eben versucht, dich anzurufen, leider ohne Erfolg.", "ich habe eben versucht, Sie anzurufen, leider ohne Erfolg.");
  const ende = b.anrufEnde ?? "Ich hatte es eben auch kurz telefonisch versucht.";
  const paragraphs = o.fassung === "b" ? [klein(b.kontext), b.aktion, ende] : [anruf, b.kontext, b.aktion];
  return { subject: b.subject, paragraphs, button: b.button };
}

/**
 * WhatsApp-Freitext je Lage (nur im offenen 24-Stunden-Fenster erlaubt; außerhalb gilt die freigegebene Vorlage).
 * anrede: „Herr Walter“ bzw. Vorname (wie in den Vorlagen). null bei „allgemein“.
 */
export function lageWhatsApp(l: Lage, o: LageTextOpts & { anrede: string }): string | null {
  const an: Ansprache = o.du ? "du" : "sie";
  const t = lageText(l, o);
  const b = bausteine(l, an, o.buchungslink);
  if (!t || !b) return null;
  const gruss = `${o.du ? "Hallo" : "Guten Tag"}${o.anrede ? ` ${o.anrede}` : ""}, hier ist Ole Kannapinn von performancegrowth.`;
  const link = t.button ? ` ${t.button.url}` : "";
  if (o.anlass === "mail") return `${gruss} ${b.kontextMail ?? b.kontext} ${b.aktion}${link}`;
  const anruf = b.anruf
    ? a(an, "Ich habe eben noch einmal versucht, dich anzurufen.", "Ich habe eben noch einmal versucht, Sie anzurufen.")
    : a(an, "Ich habe eben versucht, dich anzurufen.", "Ich habe eben versucht, Sie anzurufen.");
  const ende = b.anrufEnde ?? "Ich hatte es eben auch kurz telefonisch versucht.";
  return o.fassung === "b" ? `${gruss} ${b.kontext} ${b.aktion}${link}\n\n${ende}` : `${gruss} ${anruf} ${b.kontext} ${b.aktion}${link}`;
}

/** Passt die Vorlage „Ich habe eben versucht, Sie anzurufen … Termin aussuchen“ zur Lage? Nicht bei geplantem Termin. */
export function lageErlaubtTerminVorlage(l: Lage): boolean {
  return l.art !== "termin_geplant";
}

// ─── A/B-Test „Nachfassen je Lage“ ───────────────────────────────────────

export const LAGE_AB_TEST = "vertrieb_nachfassen_lage";
/** Nach der Entscheidung hier den Gewinner eintragen (alle bekommen ihn), bis dahin null = Test läuft. */
export const LAGE_GEWINNER: LageFassung | null = null;

/** Feste Fassung je Kontakt (SHA-256 aus Test und contactId), unabhängig vom Test „Nicht erreicht“. */
export function lageZuteilung(contactId: string): LageFassung {
  if (LAGE_GEWINNER) return LAGE_GEWINNER;
  return createHash("sha256").update(`lage:${LAGE_AB_TEST}:${contactId}`).digest()[0] % 2 === 0 ? "a" : "b";
}

/**
 * Vermerk im Verlaufseintrag: „Lage video_geschickt, Lagefassung A“ (Zusätze „, Du“ und „, bearbeitet“). Bewusst ohne
 * „Fassung A“ mit großem F: So zählt die Sendung nicht im Test „Nicht erreicht“ (der vergleicht nur allgemeine Texte).
 */
export const lageVermerk = (art: LageArt, f: LageFassung, o: { du?: boolean; bearbeitet?: boolean } = {}) =>
  `Lage ${art}, Lagefassung ${f.toUpperCase()}${o.du ? ", Du" : ""}${o.bearbeitet ? ", bearbeitet" : ""}`;
const LAGE_VERMERK = /\bLage ([a-z_]+), Lagefassung ([AB])\b((?:, (?:Du|bearbeitet)\b)*)/;
export function lageAusNotiz(note: string | null | undefined): { art: LageArt; fassung: LageFassung; bearbeitet: boolean } | null {
  const m = LAGE_VERMERK.exec(note ?? "");
  if (!m || !LAGE_ARTEN.includes(m[1] as LageArt)) return null;
  return { art: m[1] as LageArt, fassung: m[2].toLowerCase() as LageFassung, bearbeitet: m[3].includes("bearbeitet") };
}
