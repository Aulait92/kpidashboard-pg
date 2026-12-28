// Terminstrecke, neue Texte (Ole, 19.12.2026, freigegeben): Erfolgsseite der Buchung, WhatsApp-Bestätigung „hält sich
// … nur für Sie frei“, Nachfrage nach etwa 3 Stunden, Vortag, Telefontermine mit Anrufnummer, „Nicht erreicht“ beim
// laufenden Telefontermin, Abschluss der Vorbereitung und „unbestätigt“ auf Heute. Rein, ohne Datenbank (testbar).
// Texte an Leads in beiden Fassungen (a(an, du, sie)), ohne Gedankenstriche. Vorlagen dazu: lib/whatsapp/templates.ts.

import { a, type Ansprache } from "@/lib/ansprache";

const TZ = "Europe/Berlin";
const MIN = 60_000;
const HOUR = 60 * MIN;

const teile = (d: Date, o: Intl.DateTimeFormatOptions) =>
  Object.fromEntries(new Intl.DateTimeFormat("de-DE", { timeZone: TZ, ...o }).formatToParts(d).map((p) => [p.type, p.value]));
const tagKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** „10 Uhr“ bzw. „10:30 Uhr“ (Berlin). */
export function uhrText(d: Date): string {
  const p = teile(d, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return p.minute === "00" ? `${Number(p.hour)} Uhr` : `${Number(p.hour)}:${p.minute} Uhr`;
}

/** „Montag, 21.12., 10 Uhr“: Wochentag mit Datum und Uhrzeit (Erfolgsseite, Bestätigung). */
export function wochentagUhrzeit(d: Date): string {
  const p = teile(d, { weekday: "long", day: "2-digit", month: "2-digit" });
  return `${p.weekday}, ${p.day}.${p.month}., ${uhrText(d)}`;
}

/** „heute“, „morgen“, sonst der Wochentag (bis 6 Tage), danach „Montag, 4.1.“ (für „bis Montag“). */
export function wochentagKurz(d: Date, now: Date): string {
  if (tagKey(d) === tagKey(now)) return "heute";
  if (tagKey(d) === tagKey(new Date(now.getTime() + 24 * HOUR))) return "morgen";
  const p = teile(d, { weekday: "long", day: "numeric", month: "numeric" });
  return d.getTime() - now.getTime() < 6 * 24 * HOUR ? p.weekday : `${p.weekday}, ${p.day}.${p.month}.`;
}

// ─── A: Erfolgsseite der Buchung ────────────────────────────────────────────────────────────────────────────────────

/** Kopf der Erfolgsseite: „Ihr Termin steht: Montag, 21.12., 10 Uhr mit Herrn Schmidt.“ und der Satz zum Kalender. */
export function terminStehtText(an: Ansprache, o: { startsAt: Date; beraterDat: string }): { titel: string; satz: string } {
  return {
    titel: `${a(an, "Dein", "Ihr")} Termin steht: ${wochentagUhrzeit(o.startsAt)} mit ${o.beraterDat}.`,
    satz: a(an, "Trag ihn jetzt in deinen Kalender ein, dann geht er nicht unter.", "Tragen Sie ihn jetzt in Ihren Kalender ein, dann geht er nicht unter."),
  };
}

/**
 * „Die Bestätigung geht an +49 171 2345678 und an anna@beispiel.de.“ Nur Kanäle, die wirklich gehen (WhatsApp bzw. SMS:
 * die Nummer, E-Mail: die Adresse). Nur-Handynummer-Buchung (Formular): die Adresse nie zeigen, sondern „an die
 * E-Mail-Adresse aus Ihrer Anfrage“. null = kein Kanal bekannt.
 */
export function bestaetigungAnText(
  an: Ansprache,
  o: { nummer: string | null; mail: string | null; nummerGeht: boolean; mailGeht: boolean; mailAusAnfrage?: boolean; video?: boolean },
): string | null {
  const ziele = [
    o.nummerGeht && o.nummer ? o.nummer : null,
    o.mailGeht ? (o.mailAusAnfrage ? a(an, "die E-Mail-Adresse aus deiner Anfrage", "die E-Mail-Adresse aus Ihrer Anfrage") : o.mail) : null,
  ].filter((x): x is string => !!x);
  if (!ziele.length) return null;
  const was = o.video ? "Die Bestätigung mit dem Link zum Videocall" : "Die Bestätigung";
  return `${was} geht an ${ziele.join(" und an ")}.`;
}

/** WhatsApp-Sternchen *fett* als Teile für die Seite (rein): [{ text, fett }]. */
export function fettTeile(text: string): { text: string; fett: boolean }[] {
  const out: { text: string; fett: boolean }[] = [];
  const re = /\*([^*\n]+)\*/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index), fett: false });
    out.push({ text: m[1], fett: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), fett: false });
  return out.filter((t) => t.text);
}

/** Betreff der Bestätigungs-Mail mit Komplettcheck: „Montag, 10 Uhr: Herr Schmidt schaut, wo Sie sparen können“. */
export function bestaetigungsBetreffKomplettcheck(an: Ansprache, o: { startsAt: Date; now: Date; beraterNom: string }): string {
  const tag = wochentagKurz(o.startsAt, o.now);
  const t = tag === "heute" ? "Heute" : tag === "morgen" ? "Morgen" : tag;
  return `${t}, ${uhrText(o.startsAt)}: ${o.beraterNom} schaut, wo ${a(an, "du", "Sie")} sparen ${a(an, "kannst", "können")}`;
}

// ─── B: WhatsApp-Bestätigung ────────────────────────────────────────────────────────────────────────────────────────

/** Text der Bestätigung ab v8 nach der Anrede: „Herr Schmidt hält sich Montag, 21.12., 10 Uhr, 30 Minuten nur für Sie frei. …“ */
export function bestaetigungV8Text(an: Ansprache, o: { beraterNom: string; startsAt: Date; dauerMin: number }): string {
  return a(
    an,
    `${o.beraterNom} hält sich ${wochentagUhrzeit(o.startsAt)}, ${o.dauerMin} Minuten nur für dich frei. Kannst du den Termin sicher wahrnehmen?`,
    `${o.beraterNom} hält sich ${wochentagUhrzeit(o.startsAt)}, ${o.dauerMin} Minuten nur für Sie frei. Können Sie den Termin sicher wahrnehmen?`,
  );
}

/** Ist das die Bestätigung ab v8 (Frage „sicher wahrnehmen?“)? Für getippte Antworten darauf. */
export function istDabeiFrage(body: string | null | undefined): boolean {
  return /nur für (Sie|dich) frei\. (Können Sie|Kannst du) den Termin sicher wahrnehmen\?/.test(body ?? "");
}

/**
 * Antwort auf „Ja, ich bin da“: bedanken und, solange Angaben fehlen, direkt die Frage nach den Angaben vorab (C), sonst
 * nur der Dank mit der Zeit.
 */
export function dabeiDankText(an: Ansprache, o: { beraterNom: string; startsAt: Date; now: Date; fragenOffen: boolean; mitentscheider?: string | null }): string {
  // Mitentscheider (Ole, 28.12.2026): Satz direkt nach dem Dank, die Frage bleibt am Schluss
  const dank = o.mitentscheider ? `Super, danke! ${o.mitentscheider}` : "Super, danke!";
  if (o.fragenOffen) return `${dank} ${vorbereitungFrageSatz(an, o.beraterNom, true)}`;
  return `${dank} Dann bis ${wochentagKurz(o.startsAt, o.now)}, ${uhrText(o.startsAt)}.`;
}

// ─── C: Frage nach den Angaben vorab ────────────────────────────────────────────────────────────────────────────────

/** „damit Herr Schmidt im Termin schon konkrete Zahlen für Sie hat: Haben Sie eine Minute für 3 kurze Fragen?“ */
export function vorbereitungFrageSatz(an: Ansprache, beraterNom: string, gross = false): string {
  const t = a(
    an,
    `damit ${beraterNom} im Termin schon konkrete Zahlen für dich hat: Hast du eine Minute für 3 kurze Fragen?`,
    `damit ${beraterNom} im Termin schon konkrete Zahlen für Sie hat: Haben Sie eine Minute für 3 kurze Fragen?`,
  );
  return gross ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/** Abschluss der Vorbereitung: „Dann rechnet Herr Schmidt bis Montag schon für Sie. Bis Montag, 10 Uhr!“ */
export function vorbereitungFertigText(an: Ansprache, o: { beraterNom: string; startsAt: Date; now: Date }): string {
  const tag = wochentagKurz(o.startsAt, o.now);
  const bis = tag === "heute" ? "zum Termin" : tag;
  return `Dann rechnet ${o.beraterNom} bis ${bis} schon für ${a(an, "dich", "Sie")}. Bis ${tag}, ${uhrText(o.startsAt)}!`;
}

// ─── D: Vortag ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Sparsatz beim Komplettcheck (Nebensatz nach „schaut … mit Ihnen,“). */
export function sparSatz(an: Ansprache): string {
  return a(an, "wo du bei deinen Versicherungen sparen kannst.", "wo Sie bei Ihren Versicherungen sparen können.");
}

/**
 * Bisheriger Nutzensatz als Nebensatz (ohne Komplettcheck): „In einem kurzen Videotermin zeigt Ihnen Herr Schmidt, was …
 * kostet und worauf Sie achten sollten.“ → „was … kostet und worauf Sie achten sollten.“ Passt der Satz nicht in diese
 * Form, „worauf Sie achten sollten.“
 */
export function nutzenNebensatz(an: Ansprache, nutzen: string): string {
  const m = /,\s+((was|wie|wo|worauf|ob)\b.*)$/i.exec(nutzen.trim());
  if (m) return /[.!?]$/.test(m[1]) ? m[1] : `${m[1]}.`;
  return a(an, "worauf du bei deinem Schutz achten solltest.", "worauf Sie bei Ihrem Schutz achten sollten.");
}

/** Vorlage reminder ab v6, Werte nach dem Namen: Uhrzeit, Vermittler, Nebensatz samt Zusätzen (Anrufnummer, Policen). */
export function vortagV6Params(an: Ansprache, o: { startsAt: Date; beraterNom: string; komplettcheck: boolean; nutzen: string; zusatz?: (string | null | undefined)[] }): [string, string, string] {
  const satz = o.komplettcheck ? sparSatz(an) : nutzenNebensatz(an, o.nutzen);
  return [uhrText(o.startsAt), o.beraterNom, [satz, ...(o.zusatz ?? [])].filter(Boolean).join(" ")];
}

/** Vortag als Freitext (offenes Fenster), gleicher Text wie die Vorlage ab v6. */
export function vortagV6Text(an: Ansprache, hi: string, p: [string, string, string]): string {
  return `${hi} morgen um ${p[0]} schaut ${p[1]} mit ${a(an, "dir", "Ihnen")}, ${p[2]} ${a(an, "Leg dir gern deine Unterlagen bereit.", "Legen Sie sich gern Ihre Unterlagen bereit.")} Passt es weiterhin?`;
}

// ─── E: Telefontermine und kurze Vorlaufzeit ───────────────────────────────────────────────────────────────────────

/** Anrufnummer lesbar und als Ziffern (international ohne +); null, wenn unbrauchbar. */
export function anrufnummerNorm(raw: string | null | undefined): { anzeige: string; ziffern: string } | null {
  const t = (raw ?? "").trim();
  if (!t) return null;
  let d = t.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = `49${d.slice(1)}`;
  d = d.replace(/\D/g, "");
  if (d.length < 8 || d.length > 15) return null;
  const cc = ["49", "43", "41"].find((c) => d.startsWith(c));
  const anzeige = cc ? `+${cc} ${d.slice(cc.length, cc.length + 3)} ${d.slice(cc.length + 3)}` : `+${d}`;
  return { anzeige, ziffern: d };
}

/** „Herr Schmidt ruft Sie von +49 171 2345678 an. Speichern Sie die Nummer gern, dann erkennen Sie den Anruf.“ null ohne Nummer. */
export function anrufnummerSatz(an: Ansprache, beraterNom: string, nummer: string | null | undefined): string | null {
  const n = anrufnummerNorm(nummer);
  if (!n) return null;
  return a(
    an,
    `${beraterNom} ruft dich von ${n.anzeige} an. Speicher dir die Nummer gern, dann erkennst du den Anruf.`,
    `${beraterNom} ruft Sie von ${n.anzeige} an. Speichern Sie die Nummer gern, dann erkennen Sie den Anruf.`,
  );
}

/** Kontaktkarte (vCard) des Beraters für WhatsApp „contacts“ (rein). */
export function beraterKontaktkarte(o: { name: string; firma?: string | null; nummer: string }): { formatted: string; first: string; last: string; firma: string | null; wa: string; anzeige: string } | null {
  const n = anrufnummerNorm(o.nummer);
  const name = o.name.replace(/\s+/g, " ").trim();
  if (!n || !name) return null;
  const w = name.split(" ");
  return { formatted: name, first: w.length > 1 ? w.slice(0, -1).join(" ") : name, last: w.length > 1 ? w[w.length - 1] : "", firma: o.firma?.trim() || null, wa: n.ziffern, anzeige: n.anzeige };
}

/** Kurz vor dem Termin: „einer Stunde“ bzw. bei kurzem Vorlauf „30 Minuten“ (Vorlage reminder_soon ab v6, {{2}}). */
export function bisTerminText(startsAt: Date, now: Date): string {
  return startsAt.getTime() - now.getTime() <= 45 * MIN ? "30 Minuten" : "einer Stunde";
}

/** reminder_soon ab v6 als Freitext: „in 30 Minuten ist Ihr Telefontermin mit Herrn Schmidt. <Zugang> Passt bei Ihnen alles? …“ */
export function kurzVorherText(an: Ansprache, hi: string, p: { bis: string; terminMit: string; zugang: string }): string {
  return (
    `${hi} in ${p.bis} ist ${a(an, "dein", "Ihr")} ${p.terminMit}. ${p.zugang} ` +
    `${a(an, "Passt bei dir alles?", "Passt bei Ihnen alles?")} Falls etwas dazwischengekommen ist, finden wir gern eine neue Zeit.`
  );
}

// ─── F: Telefontermin nicht erreicht ────────────────────────────────────────────────────────────────────────────────

/** „Herr Schmidt hat Sie gerade angerufen. Passt es gerade nicht?“ (nach der Anrede). */
export function nichtErreichtText(an: Ansprache, beraterNom: string): string {
  return a(an, `${beraterNom} hat dich gerade angerufen. Passt es gerade nicht?`, `${beraterNom} hat Sie gerade angerufen. Passt es gerade nicht?`);
}

/** Läuft der Telefontermin gerade (ab 15 Min. vor Beginn bis 30 Min. nach dem Ende)? */
export function telefonterminLaeuft(t: { mode: string; status: string; startsAt: Date; endsAt?: Date | null }, now: Date): boolean {
  if (t.mode !== "phone" || t.status !== "booked") return false;
  const ende = (t.endsAt ?? new Date(t.startsAt.getTime() + 30 * MIN)).getTime();
  return now.getTime() >= t.startsAt.getTime() - 15 * MIN && now.getTime() <= ende + 30 * MIN;
}

/** Antwort an den Lead auf [Jetzt zurückrufen] bzw. [In 15 Min.]. */
export function rueckrufAntwortText(an: Ansprache, o: { art: "jetzt" | "15"; beraterNom: string; nummer?: string | null; um?: Date }): string {
  const n = anrufnummerNorm(o.nummer);
  if (o.art === "jetzt") {
    return n
      ? a(an, `Gern! Du erreichst ${o.beraterNom} unter ${n.anzeige}.`, `Gern! Sie erreichen ${o.beraterNom} unter ${n.anzeige}.`)
      : a(an, `Alles klar, ${o.beraterNom} ruft dich gleich noch einmal an.`, `Alles klar, ${o.beraterNom} ruft Sie gleich noch einmal an.`);
  }
  const um = o.um ? ` um ${uhrText(o.um)}` : " in 15 Minuten";
  return a(an, `Alles klar, ${o.beraterNom} ruft dich${um} noch einmal an.`, `Alles klar, ${o.beraterNom} ruft Sie${um} noch einmal an.`);
}

// ─── Heute: unbestätigte Termine ────────────────────────────────────────────────────────────────────────────────────

/**
 * Termin unbestätigt (Ole, 19.12.2026): Vortags-Erinnerung ging raus, bis 9 Uhr am Termintag (Berlin) keine Bestätigung
 * per „Ja, passt“. Erscheint beim Berater auf „Heute“ als „unbestätigt, vorher kurz anrufen“, bis der Termin beginnt.
 */
export function unbestaetigt(t: { status?: string; startsAt: Date; reminderSentAt: Date | null; confirmedAt: Date | null; rescheduleRequestedAt?: Date | null }, now: Date): boolean {
  if ((t.status ?? "booked") !== "booked" || t.confirmedAt || !t.reminderSentAt || t.rescheduleRequestedAt) return false;
  if (now.getTime() >= t.startsAt.getTime() || tagKey(now) !== tagKey(t.startsAt)) return false;
  return Number(teile(now, { hour: "2-digit", hourCycle: "h23" }).hour) >= 9;
}
export const UNBESTAETIGT_TEXT = "Unbestätigt, vorher kurz anrufen";

// ─── Auftrag 2: Fragen auf der Erfolgsseite ─────────────────────────────────────────────────────────────────────────

/** „Damit Herr Schmidt im Termin schon konkrete Zahlen für Sie hat: 3 kurze Fragen, etwa 1 Minute.“ */
export function seitenFragenIntro(an: Ansprache, beraterNom: string, n: number): string {
  const fragen = n === 1 ? "1 kurze Frage" : `${n} kurze Fragen`;
  const dauer = n <= 4 ? "etwa 1 Minute" : `etwa ${Math.ceil(n / 3)} Minuten`;
  return `Damit ${beraterNom} im Termin schon konkrete Zahlen für ${a(an, "dich", "Sie")} hat: ${fragen}, ${dauer}.`;
}

// ─── Erfolgsseite ganz auf die Fragen (Ole, 19.12.2026): Nutzen als Überschrift, am Ende WhatsApp und Kalender ─────────

/** Überschrift über den Fragen: „Damit Peter im Termin schon dein Angebot dabei hat“. */
export function fragenTitel(an: Ansprache, beraterNom: string): string {
  return `Damit ${beraterNom} im Termin schon ${a(an, "dein", "Ihr")} Angebot dabei hat`;
}

/** Fortschritt: „Frage 1 von 5, etwa 1 Minute“ (Dauer für alle Fragen). */
export function fragenFortschritt(schritt: number, gesamt: number): string {
  const dauer = gesamt <= 4 ? "etwa 1 Minute" : `etwa ${Math.ceil(gesamt / 3)} Minuten`;
  return `Frage ${schritt} von ${gesamt}, ${dauer}`;
}

/**
 * Schritt „Police schicken“ (Ole, 19.12.2026: nach dem Komplettcheck, allein auf dem Bildschirm). Nutzen statt Pflicht,
 * kein Versprechen („vielleicht“). Komplettcheck Ja: mehrere Policen.
 */
export function policeSchritt(an: Ansprache, beraterDat: string, mehrere: boolean): { titel: string; text: string } {
  const police = mehrere ? a(an, "deine aktuellen Policen", "Ihre aktuellen Policen") : a(an, "deine aktuelle Police", "Ihre aktuelle Police");
  return {
    titel: a(an, `Schick ${beraterDat} ${police}`, `Schicken Sie ${beraterDat} ${police}`),
    text: a(an, "Dann ist im Termin sofort klar, wo du vielleicht sparen kannst.", "Dann ist im Termin sofort klar, wo Sie vielleicht sparen können."),
  };
}
export function policeKnopf(mehrere: boolean): string {
  return mehrere ? "Policen per WhatsApp schicken" : "Police per WhatsApp schicken";
}
export const POLICE_SPAETER = "Später";

/** Abschluss ohne Fragen (nichts zu rechnen): Dank ohne Angebot. */
export function abschlussDankOhne(an: Ansprache, beraterNom: string): string {
  return a(an, `Danke, ${beraterNom} freut sich auf dich.`, `Danke, ${beraterNom} freut sich auf Sie.`);
}

/** Ein Satz unter [Termin-Updates per WhatsApp]: wofür, ohne Angebot zu versprechen. */
export function abschlussWaSatz(an: Ansprache, mode: string): string {
  const was = mode === "video" ? "Erinnerung und Videolink" : "die Erinnerung";
  return a(an, `Dann bekommst du ${was} direkt aufs Handy.`, `Dann bekommen Sie ${was} direkt aufs Handy.`);
}
export const ABSCHLUSS_WA_KNOPF = "Termin-Updates per WhatsApp";

/** „Worum geht es?“ (Buchung ohne bekanntes Produkt, Ole 19.12.2026): Frage und Knopf für alles andere. */
export function worumFrage(an: Ansprache): string {
  return a(an, "Worum geht es bei deinem Termin?", "Worum geht es bei Ihrem Termin?");
}
export const WORUM_ANDERES = "Etwas anderes";

/** Ende der Fragen: „Danke, Herr Schmidt rechnet bis Montag schon für Sie.“ */
export function seitenDankText(an: Ansprache, o: { beraterNom: string; startsAt: Date; now: Date }): string {
  const tag = wochentagKurz(o.startsAt, o.now);
  return `Danke, ${o.beraterNom} rechnet bis ${tag === "heute" ? "zum Termin" : tag} schon für ${a(an, "dich", "Sie")}.`;
}

/** Vorbefüllter Satz für [Termin-Updates per WhatsApp] (Ich-Form des Leads, Sie und Du gleich). */
export const UPDATES_TEXT = "Hallo, ich hätte gern die Updates zu meinem Termin hier per WhatsApp.";
/** Vorbefüllter Satz, um die Police per WhatsApp zu schicken (dort gelten die Regeln des Policen-Moduls). */
export const POLICE_TEXT = "Hallo, hier kommt gleich meine aktuelle Police.";
