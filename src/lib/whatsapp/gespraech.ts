// Termin-Strecke des WhatsApp-Assistenten (Ole, 17.11.2026; Reihenfolge P2), reine Textbausteine, testbar ohne LLM:
//   1. Terminvorschlag (von der App, Werkzeug termin_vorschlagen): ein Satz Nutzen, konkret aus den bekannten Angaben
//      („In einem kurzen Videotermin zeigt Ihnen Herr Kannapinn, was Haftpflicht und Hausrat für Ihre Familie kosten und
//      worauf Sie achten sollten.“), genau zwei Videozeiten als Knöpfe plus „Andere Zeit“ (Payload slot:<ISO>).
//   2. Buchungsnachricht kurz (Ole, 17.11.2026 spät, höchstens 3 Zeilen): Termin fett, „hält sich die Zeit nur für Sie
//      frei“, Link. Sofort gebucht, auch ohne E-Mail-Adresse; keine E-Mail, kein Handy-Browser-Satz an dieser Stelle.
//   3. Komplettcheck (Knöpfe „Ja, gern“ / „Nein, danke“), Kennzeichen am Termin (Appointment.komplettcheck).
//   4. Angebotsfragen nach der Rechner-Tabelle (lib/preise/rechner-angaben.ts), eine pro Nachricht, Ja/Nein mit Knöpfen.
//   5. Nur bei Komplettcheck „Ja“: Frage nach bestehenden Verträgen (lib/whatsapp/vorvertraege.ts), Policen-Einladung.
//   6. Schluss (abschlussText): kurze Bereitlegen-Zeile, ggf. Policen-Bitte, dann „Zum Schluss: Die Einladung mit
//      Kalendereintrag geht an … Stimmt die Adresse?“ [Ja, stimmt] [Andere Adresse]; ohne Adresse die freiwillige Frage
//      danach. Ohne Antwort geht die Einladung nach 30 Min. trotzdem raus, ohne Adresse ein Link per WhatsApp
//      (lib/whatsapp/einladung-rueckfall.ts).
// Ablauf und Versand: lib/whatsapp/termin-strecke.ts. Keine Gedankenstriche, kurze Sätze, keine Versprechen.

import { a, type Ansprache } from "@/lib/ansprache";
import type { Variante } from "@/lib/experimente";
import { terminArtRegel, type TerminFormate, type TerminModus } from "@/lib/termin-formate";
import { istKindersparplanProdukt, outreachProdukt } from "@/lib/whatsapp/erstanschreiben";
import { istKfzProdukt, KFZ_FORMULAR } from "@/lib/whatsapp/produkt-fragen";
import { angabenFuerSparte, spartenDesLeads, type AngabenQuelle, type Folgefrage, type RechnerSparte } from "@/lib/preise/rechner-angaben";
import { qualificationPoints, type QualificationKey } from "@/lib/whatsapp/qualification";
import { INTERESSE_LABEL_RE } from "@/lib/interesse-formular";
import { alsTkvUmfang, tkvBaustein, tkvUmfangAusText, tkvUmfangVon, tkvWasKostet } from "@/lib/tkv-umfang";

// Vermittler-Nennung zentral (Ole, 17.11.2026, lib/vermittler-nennung.ts): Sie „Herr/Frau Nachname“, gebeugt; Du Vorname
import { akkVon, type VermittlerName } from "@/lib/vermittler-nennung";
export { vermittlerName, type VermittlerName } from "@/lib/vermittler-nennung";

type Form = { label: string; value: string }[];
const wert = (formular: Form, re: RegExp) => formular.find((x) => re.test(x.label))?.value?.trim() || null;

const SPARTE_WORT: [RegExp, string][] = [
  [/haftpflicht/i, "Haftpflicht"],
  [/hausrat/i, "Hausrat"],
  [/rechtsschutz/i, "Rechtsschutz"],
  [/wohngeb(ä|ae|a)ude/i, "Wohngebäude"],
  [/unfall/i, "Unfall"],
];

/** Sparten im Interesse als Wörter: [„Haftpflicht“, „Hausrat“] (ohne Tierhalterhaftpflicht). */
function spartenWorte(interesse: string | null): string[] {
  const t = (interesse ?? "").replace(/tierhalter-?\s*haftpflicht/gi, "");
  return SPARTE_WORT.filter(([re]) => re.test(t)).map(([, x]) => x);
}

/** „Haftpflicht- und Hausratversicherung“, „Haftpflichtversicherung“, „Haftpflicht-, Hausrat- und Unfallversicherung“. */
export function versicherungWort(interesse: string | null): string {
  const w = spartenWorte(interesse);
  if (!w.length) return "Absicherung";
  if (w.length === 1) return `${w[0]}versicherung`;
  return `${w.slice(0, -2).map((x) => `${x}-, `).join("")}${w.at(-2)}- und ${w.at(-1)}versicherung`;
}

const liste = (w: string[]) => (w.length <= 1 ? (w[0] ?? "") : `${w.slice(0, -1).join(", ")} und ${w.at(-1)}`);

/** Bekannte Angabe aus Formular bzw. Angaben des Assistenten (Conversation.qualificationData). */
function angabe(formular: Form, angaben: unknown, re: RegExp, keys: QualificationKey[]): string | null {
  const f = wert(formular, re);
  if (f) return f;
  const q = qualificationPoints(angaben);
  for (const k of keys) {
    const hit = q.find((p) => p.key === k)?.value;
    if (hit) return hit;
  }
  return null;
}

/** Lebenssituation aus Formular bzw. Chat: „Familie mit Kindern“, „Paar“ … */
export function lebenssituationAus(formular: Form, angaben?: unknown): string | null {
  return angabe(formular, angaben, /lebenssituation|familienstand|zu versichernde|für wen soll/i, ["lebenssituation", "versichern"]);
}

/** Familie mit Kindern (für „Sie und Ihre Familie“)? */
export function istFamilie(formular: Form, angaben?: unknown): boolean {
  return /kind|familie/i.test(lebenssituationAus(formular, angaben) ?? "");
}

const TIER_AKK = { katze: ["deine Katze", "Ihre Katze"], hund: ["deinen Hund", "Ihren Hund"], pferd: ["dein Pferd", "Ihr Pferd"], tier: ["dein Tier", "Ihr Tier"] } as const;

/**
 * Nutzen des Termins in einem Satz, konkret aus den bekannten Angaben (Ole, 17.11.2026): „In einem kurzen Videotermin
 * zeigt Ihnen Herr Kannapinn, was Haftpflicht und Hausrat für Ihre Familie kosten und worauf Sie achten sollten.“
 * Kein „doppelt zahlen“, keine Versprechen zu Preisen, Ersparnis oder Eignung.
 */
export function terminNutzenSatz(o: { source: string | null | undefined; formular: Form; angaben?: unknown; an: Ansprache; person: VermittlerName; video?: boolean; kostenlos?: boolean; tkvUmfang?: string | null }): string {
  const { an, person } = o;
  const p = outreachProdukt(o.source);
  const purpose = p?.purpose ?? null;
  // Splittest terminvorschlag_kostenlos (lib/experimente.ts): Fassung b mit „kostenlosen“
  const kurz = o.kostenlos ? "kurzen, kostenlosen" : "kurzen";
  const art = o.video === false ? `In einem ${kurz} Termin` : `In einem ${kurz} Videotermin`;
  const zeigt = `${art} zeigt ${a(an, "dir", "Ihnen")} ${person.nom},`;
  const achten = a(an, "und worauf du achten solltest", "und worauf Sie achten sollten");
  if (purpose === "outreach_tkv") {
    const name = wert(o.formular, /tiername|name des tieres/i);
    const tier = name ?? TIER_AKK[p?.tier ?? "tier"][an === "du" ? 0 : 1];
    // Gewünschter Umfang (OP, voll, offen) geht vor der Kampagne (Ole, 19.11.2026: Lead „OPeration“, Satz sagte
    // „Krankenversicherung“): Lead.tkvUmfang, sonst Formular bzw. Chat (angaben.tarifwunsch), sonst das Produkt (lib/tkv-umfang.ts)
    const wunsch = angabe(o.formular, o.angaben, /tarifwunsch|umfang|gewünschter schutz|op oder voll/i, ["tarifwunsch"]);
    const umfang = alsTkvUmfang(o.tkvUmfang) ?? tkvUmfangAusText(wunsch) ?? tkvUmfangVon({ source: o.source });
    return `${zeigt} ${tkvWasKostet(umfang, tier)} ${achten}.`;
  }
  if (purpose === "outreach_pkv") {
    const privat = /privat/i.test(angabe(o.formular, o.angaben, /gesetzlich oder privat|aktuelle versicherung/i, ["vorhanden"]) ?? "");
    if (privat) return `${art} geht ${person.nom} ${a(an, "deinen Tarif mit dir", "Ihren Tarif mit Ihnen")} durch und zeigt ${a(an, "dir", "Ihnen")}, worauf ${a(an, "du achten solltest", "Sie achten sollten")}.`;
    return `${zeigt} was eine private Krankenversicherung für ${a(an, "dich", "Sie")} kostet ${achten}.`;
  }
  if (purpose === "outreach_zahn") return `${zeigt} was eine Zahnzusatzversicherung für ${a(an, "dich", "Sie")} kostet ${achten}.`;
  if (purpose === "outreach_privatschutz") {
    const interesse = angabe(o.formular, o.angaben, INTERESSE_LABEL_RE, ["interesse"]) ?? o.source ?? null;
    const leben = (lebenssituationAus(o.formular, o.angaben) ?? "").toLowerCase();
    const fuer = /kind|familie/.test(leben)
      ? a(an, "deine Familie", "Ihre Familie")
      : /paar|partner|verheiratet|zu zweit/.test(leben)
        ? a(an, "euch beide", "Sie beide")
        : a(an, "dich", "Sie");
    const w = spartenWorte(interesse);
    // Tierkranken im Privatschutz (Formularauswahl „Tierkrankenversicherung / Tierhalterhaftpflicht“): nur mit geklärtem
    // Umfang, dann genau dieser (OP, voll, offen), lib/tkv-umfang.ts
    const tkv = /tierkranken|tier-?op/i.test(interesse ?? "") ? tkvUmfangVon({ gespeichert: o.tkvUmfang, angaben: o.angaben }) : null;
    if (tkv && !w.length) {
      const tierTxt = (qualificationPoints(o.angaben).find((x) => x.key === "tier")?.value ?? "").toLowerCase();
      const art = /katze|kater/.test(tierTxt) ? "katze" : /hund/.test(tierTxt) ? "hund" : /pferd/.test(tierTxt) ? "pferd" : "tier";
      return `${zeigt} ${tkvWasKostet(tkv, TIER_AKK[art][an === "du" ? 0 : 1])} ${achten}.`;
    }
    if (tkv) w.push(tkvBaustein(tkv));
    if (!w.length) return `${zeigt} was ein guter Schutz für ${fuer} kostet ${achten}.`;
    return `${zeigt} was ${liste(w)} für ${fuer} ${w.length > 1 ? "kosten" : "kostet"} ${achten}.`;
  }
  // Kfz (Ole, 21.11.2026): greift Anlass und Antwort auf die Einstiegsfrage auf (erstanschreiben.ts, angaben.kfzStart)
  if (istKfzProdukt(o.source)) {
    const q = qualificationPoints(o.angaben);
    const qv = (k: QualificationKey) => q.find((x) => x.key === k)?.value ?? "";
    const anlass = `${wert(o.formular, KFZ_FORMULAR.anlass) ?? ""} ${qv("kfzVertrag")}`;
    const fuer = a(an, "dich", "Sie");
    if (/jahresende/i.test(qv("kfzStart"))) return `${zeigt} was eine neue Kfz-Versicherung ab dem 1. Januar für ${fuer} kostet ${achten}.`;
    if (/wechsel|jetzig/i.test(anlass)) return `${zeigt} was eine neue Kfz-Versicherung für ${fuer} kostet ${achten}.`;
    if (/neu/i.test(anlass) || /neues auto/i.test(qv("kfzStart"))) return `${zeigt} was die Versicherung für ${a(an, "dein", "Ihr")} neues Auto kostet ${achten}.`;
    return `${zeigt} was eine Kfz-Versicherung für ${fuer} kostet ${achten}.`;
  }
  // Kindersparplan (Ole, 30.12.2026, Fall Valtureon): Sparplan-Sprache statt Versicherung (kein „Schutz“, kein „was …
  // kostet“). Mit „wie …“, damit die Vortags-Erinnerung den Nebensatz übernimmt (termin-strecke-texte.ts nutzenNebensatz).
  if (istKindersparplanProdukt(o.source)) return kspNutzenSatz(an, person, art);
  return `${zeigt} was ein passender Schutz für ${a(an, "dich", "Sie")} kostet ${achten}.`;
}

/** Kindersparplan: „In einem kurzen Videotermin zeigt Ihnen ein Kindersparplan-Experte, wie Sie mit einer passenden Sparrate Startkapital zum 18. Geburtstag aufbauen.“ */
function kspNutzenSatz(an: Ansprache, person: VermittlerName, art: string): string {
  return a(
    an,
    `${art} zeigt dir ${person.nom}, wie du mit einer passenden Sparrate Startkapital zum 18. Geburtstag aufbaust.`,
    `${art} zeigt Ihnen ${person.nom}, wie Sie mit einer passenden Sparrate Startkapital zum 18. Geburtstag aufbauen.`,
  );
}

/**
 * Möchte der Lead lieber schreiben statt sprechen (Knopf „Lieber schriftlich“ aus der v12 oder frei getippt)? Rein.
 * Nur der Wunsch, kein Terminwunsch (z. B. „schriftlich? Nein, morgen passt“ zählt nicht).
 */
export function wuenschtSchriftlich(text: string | null | undefined): boolean {
  const t = (text ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!t) return false;
  if (/\b(heute|morgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|\d{1,2}(:\d{2})? ?uhr)\b/.test(t)) return false;
  return /schriftlich|lieber (hier )?(im chat|per chat|schreiben|per whats ?app|per nachricht|per mail|per e-?mail)|(nur|lieber) (per )?text|kein(en)? (anruf|telefonat|termin|video)|nicht telefonieren|nicht anrufen/.test(t);
}

/**
 * Kindersparplan, Lead möchte lieber schriftlich (Ole, 30.12.2026, Fall Valtureon): zuerst darauf eingehen, Fragen im
 * Chat anbieten, dann der Termin als nächster Schritt (persönliches Angebot gemeinsam durchrechnen, ohne Verpflichtung).
 * Ersetzt „Danke!“ und den Nutzensatz im ersten Terminvorschlag. `antwort` = kurze Antwort des Assistenten auf eine
 * Frage des Leads (statt des Angebots, Fragen im Chat zu beantworten).
 */
export function kspSchriftlichText(an: Ansprache, person: VermittlerName, o: { video?: boolean; antwort?: string | null } = {}): string {
  const termin = o.video === false ? "in einem kurzen Termin" : "in einem kurzen Videotermin";
  const antwort = o.antwort?.replace(/\s+/g, " ").trim();
  return [
    "Gern auch schriftlich!",
    antwort || a(an, "Deine Fragen zum Kindersparplan beantworte ich dir gern hier im Chat.", "Ihre Fragen zum Kindersparplan beantworte ich Ihnen gern hier im Chat."),
    a(
      an,
      `Dein persönliches Angebot mit passender Sparrate rechnet ${person.nom} am besten ${termin} mit dir durch, ganz ohne Verpflichtung.`,
      `Ihr persönliches Angebot mit passender Sparrate rechnet ${person.nom} am besten ${termin} mit Ihnen durch, ganz ohne Verpflichtung.`,
    ),
  ].join(" ");
}

const TZ = "Europe/Berlin";
const tagKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** „heute um 16 Uhr“, „morgen um 10:30 Uhr“, „Donnerstag, 19.11. um 10 Uhr“ (deutsche Zeit). */
export function zeitKurz(d: Date, now = new Date()): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("de-DE", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((p) => [p.type, p.value]));
  const uhr = parts.minute === "00" ? `${Number(parts.hour)} Uhr` : `${Number(parts.hour)}:${parts.minute} Uhr`;
  const morgen = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  if (tagKey(d) === tagKey(now)) return `heute um ${uhr}`;
  if (tagKey(d) === tagKey(morgen)) return `morgen um ${uhr}`;
  const tag = new Intl.DateTimeFormat("de-DE", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" }).format(d);
  return `${tag} um ${uhr}`;
}

/** „Mittwoch, 18.11. um 10 Uhr“ (für die Buchungsnachricht, immer mit Wochentag und Datum). */
export function zeitLang(d: Date): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("de-DE", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((p) => [p.type, p.value]));
  const uhr = parts.minute === "00" ? `${Number(parts.hour)} Uhr` : `${Number(parts.hour)}:${parts.minute} Uhr`;
  return `${new Intl.DateTimeFormat("de-DE", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" }).format(d)} um ${uhr}`;
}

/** Knopftitel einer Zeit (WhatsApp: höchstens 20 Zeichen): „Heute 16 Uhr“, „Morgen 10:30 Uhr“, „Do. 19.11. 10 Uhr“. */
export function knopfZeit(d: Date, now = new Date()): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("de-DE", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((p) => [p.type, p.value]));
  const uhr = parts.minute === "00" ? `${Number(parts.hour)} Uhr` : `${Number(parts.hour)}:${parts.minute} Uhr`;
  const morgen = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  if (tagKey(d) === tagKey(now)) return `Heute ${uhr}`;
  if (tagKey(d) === tagKey(morgen)) return `Morgen ${uhr}`;
  const wd = new Intl.DateTimeFormat("de-DE", { timeZone: TZ, weekday: "short" }).format(d);
  const dm = new Intl.DateTimeFormat("de-DE", { timeZone: TZ, day: "2-digit", month: "2-digit" }).format(d);
  const lang = `${wd} ${dm} ${uhr}`;
  return lang.length <= 20 ? lang : `${wd} ${dm} ${uhr.replace(" Uhr", "")}`.slice(0, 20);
}

/** Interaktiver Knopf: id = Payload (lib/whatsapp/knopf.ts), title = Text (höchstens 20 Zeichen). */
export type Knopf = { id: string; title: string };

/** Payload eines Zeit-Knopfs (wie lib/whatsapp/knopf.ts slotPayload). */
const SLOT = (iso: string) => `slot:${iso}`;

/** Knöpfe zum Terminvorschlag: zwei Zeiten (Payload slot:<ISO>) und „Andere Zeit“. */
export function terminKnoepfe(starts: readonly string[], now = new Date()): Knopf[] {
  return [...starts.slice(0, 2).map((iso) => ({ id: SLOT(iso), title: knopfZeit(new Date(iso), now) })), { id: "andere_zeit", title: "Andere Zeit" }];
}

/**
 * Terminvorschlag (Ole, 17.11.2026), von der App geschickt (Werkzeug termin_vorschlagen), mit Knöpfen
 * [Heute 16 Uhr] [Morgen 10 Uhr] [Andere Zeit]: „Danke! In einem kurzen Videotermin zeigt Ihnen Herr Kannapinn, was
 * Haftpflicht und Hausrat für Ihre Familie kosten und worauf Sie achten sollten. Passt Ihnen heute um 16 Uhr oder
 * morgen um 10 Uhr?“ erneut = zweiter Vorschlag (nach „Andere Zeit“): ohne Nutzensatz.
 */
export function terminVorschlagText(o: {
  an: Ansprache;
  source: string | null | undefined;
  formular: Form;
  angaben?: unknown;
  person: VermittlerName;
  zeiten: [string, string];
  dank?: boolean;
  /** Ein kurzer eigener Satz statt „Danke!“ (z. B. Antwort auf eine Frage des Leads) */
  einleitung?: string | null;
  video?: boolean;
  erneut?: boolean;
  /** Splittest terminvorschlag_kostenlos, Fassung b: „In einem kurzen, kostenlosen Videotermin …“ */
  kostenlos?: boolean;
  /** Splittest partner_vor_termin, Fassung b: Halbsatz zum Mitentscheider nach der Zeitfrage (partnerSatzImVorschlag) */
  partnerSatz?: string | null;
  /** Tierkranken: gewählter Umfang (Lead.tkvUmfang, lib/tkv-umfang.ts) */
  tkvUmfang?: string | null;
  /** Kindersparplan, Lead möchte lieber schriftlich: kspSchriftlichText statt „Danke!“ und Nutzensatz */
  schriftlich?: boolean;
}): string {
  const frage = a(o.an, `Passt dir ${o.zeiten[0]} oder ${o.zeiten[1]}?`, `Passt Ihnen ${o.zeiten[0]} oder ${o.zeiten[1]}?`);
  if (o.schriftlich && !o.erneut) return [kspSchriftlichText(o.an, o.person, { video: o.video, antwort: o.einleitung }), frage, o.partnerSatz].filter(Boolean).join(" ");
  const einleitung = o.einleitung?.replace(/\s+/g, " ").trim() || (o.dank === false || o.erneut ? null : "Danke!");
  const nutzen = o.erneut ? null : terminNutzenSatz({ source: o.source, formular: o.formular, angaben: o.angaben, an: o.an, person: o.person, video: o.video, kostenlos: o.kostenlos, tkvUmfang: o.tkvUmfang });
  return [einleitung, nutzen, frage, o.erneut ? null : o.partnerSatz].filter(Boolean).join(" ");
}

/** Nachfassen 2 Std. nach einem unbeantworteten Terminvorschlag (lib/lead-sequences.ts, mit denselben Knöpfen). */
export function terminNachfassText(an: Ansprache, person: VermittlerName, zeiten: [string, string], video = true): string {
  const art = video ? "den Videotermin" : "den Termin";
  return a(an, `Kurze Nachfrage: Passt dir ${zeiten[0]} oder ${zeiten[1]} für ${art} mit ${person.dat}?`, `Kurze Nachfrage: Passt Ihnen ${zeiten[0]} oder ${zeiten[1]} für ${art} mit ${person.dat}?`);
}

/** „Dienstag, 15. Dezember“ (deutsche Zeit). */
const tagLang = (d: Date) => new Intl.DateTimeFormat("de-DE", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(d);

/**
 * Terminwunsch mehr als 7 Tage in der Zukunft (Ole, 22.11.2026, „Terminsuche über 7 Tage“): statt Zeiten in den
 * nächsten Tagen eine Wiedervorlage (bot.ts), der Lead bekommt diese kurze Bestätigung. `am` = Zeitpunkt der
 * Wiedervorlage. Keine Gedankenstriche, keine Zusage zu einem bestimmten Termin.
 */
export function wiedervorlageText(an: Ansprache, person: VermittlerName, am: Date): string {
  const tag = tagLang(am);
  return a(
    an,
    `Alles klar, dann melde ich mich am ${tag} wieder bei dir und wir suchen einen passenden Termin mit ${person.dat}.`,
    `Alles klar, dann melde ich mich am ${tag} wieder bei Ihnen und wir suchen einen passenden Termin mit ${person.dat}.`,
  );
}

/**
 * Kalender voll (Ole, 22.11.2026): findet die App keine zwei freien Zeiten, bekommt der Vermittler eine Aufgabe (bot.ts)
 * und der Lead diesen Satz. einleitung = kurzer Satz des Assistenten vorweg (statt des Danks).
 */
export function kalenderVollText(an: Ansprache, person: VermittlerName, einleitung?: string | null): string {
  const vorweg = einleitung?.replace(/\s+/g, " ").trim() || a(an, "Danke dir!", "Vielen Dank!");
  return `${vorweg} ${a(an, `${person.nom} meldet sich persönlich bei dir, um einen passenden Termin zu finden.`, `${person.nom} meldet sich persönlich bei Ihnen, um einen passenden Termin zu finden.`)}`;
}

/** Höchstens so viele Punkte in der Bereitlegen-Liste (Ole, 17.11.2026). */
export const MAX_BEREITLEGEN = 3;

/** Punkt „bestehende Verträge und Policen“ (nur bei Komplettcheck „Ja“). */
export const VERTRAEGE_BEREITLEGEN_RE = /bestehenden Verträge und Policen/;

/**
 * Was der Lead zum Termin bereitlegen soll (Ole, 17.11.2026; P2): höchstens 3 Punkte je Produkt, die wichtigsten,
 * nichts doppelt zu bereits Erfragtem.
 *   - „bestehende Verträge und Policen“ nur bei Komplettcheck „Ja“ (dann oben),
 *   - bei Familie die Geburtsdaten der Mitversicherten, für alle Sparten (nicht nur Unfall),
 *   - die IBAN immer zuletzt.
 */
export function bereitlegenListe(
  source: string | null | undefined,
  sparten: readonly RechnerSparte[],
  an: Ansprache,
  opts: { quelle?: AngabenQuelle; komplettcheck?: boolean } = {},
): string[] {
  const purpose = outreachProdukt(source)?.purpose;
  const iban = a(an, "deine IBAN, falls du direkt abschließen möchtest", "Ihre IBAN, falls Sie direkt abschließen möchten");
  const vertraege = opts.komplettcheck ? [a(an, "deine bestehenden Verträge und Policen", "Ihre bestehenden Verträge und Policen")] : [];
  const quelle = opts.quelle ?? { formular: [], angaben: null };
  const familie = istFamilie(quelle.formular, quelle.angaben);
  const geburtsdaten = "die Geburtsdaten aller Personen, die mitversichert werden sollen";
  const mit = (extra: string[]) => [...vertraege, ...extra.slice(0, Math.max(0, MAX_BEREITLEGEN - 1 - vertraege.length)), iban];
  if (purpose === "outreach_tkv") return mit([a(an, "die Chipnummer deines Tieres", "die Chipnummer Ihres Tieres")]);
  if (purpose === "outreach_pkv") return mit([a(an, "deine aktuelle Police mit dem letzten Beitragsschreiben", "Ihre aktuelle Police mit dem letzten Beitragsschreiben"), ...(familie ? [geburtsdaten] : [])]);
  if (purpose === "outreach_zahn") return mit(familie ? [geburtsdaten] : []);
  // Kfz (Ole, 21.11.2026): die zwei Unterlagen, die der Rechner braucht
  if (sparten.includes("kfz"))
    return mit([
      a(an, "deinen Fahrzeugschein", "Ihren Fahrzeugschein"),
      a(an, "die letzte Rechnung deiner Kfz-Versicherung (mit SF-Klasse)", "die letzte Rechnung Ihrer Kfz-Versicherung (mit SF-Klasse)"),
    ]);
  if (purpose !== "outreach_privatschutz" && !sparten.length) return vertraege;
  const unbekannt = (sparte: RechnerSparte, key: string) => !angabenFuerSparte(quelle, sparte).find((x) => x.key === key)?.wert;
  return mit([
    ...(sparten.includes("hausrat") && unbekannt("hausrat", "wohnflaeche") ? [a(an, "die Wohnfläche deiner Wohnung", "die Wohnfläche Ihrer Wohnung")] : []),
    ...(familie ? [geburtsdaten] : []),
    ...(sparten.some((s) => s.startsWith("tierhalter")) ? ["die Chipnummer jedes Tieres"] : []),
  ]);
}

/**
 * Bereitlegen-Liste für einen Lead aus Produkt, Formular und Chat-Angaben (eine Quelle für WhatsApp-Schluss,
 * Termin-Mails und die Vorlage „Termin: Vorbereitung“, Ole 18.11.2026, M3). Rein.
 */
export function bereitlegenFuerLead(o: { source: string | null | undefined; formular: Form; angaben?: unknown; an: Ansprache; komplettcheck?: boolean }): string[] {
  const quelle: AngabenQuelle = { formular: o.formular, angaben: o.angaben ?? null };
  return bereitlegenListe(o.source, spartenDesLeads(o.source, quelle), o.an, { quelle, komplettcheck: o.komplettcheck === true });
}

/** Formularantworten (Lead.formData) als Liste aus Beschriftung und Wert; Ungültiges fällt weg. */
export function formularAus(raw: unknown): Form {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => (x && typeof x === "object" && typeof x.label === "string" && typeof x.value === "string" ? [{ label: x.label as string, value: x.value as string }] : []));
}

/** Punkte der Bereitlegen-Liste als Aufzählung (erster Buchstabe groß, z. B. für Mails). */
export function bereitlegenPunkte(liste: readonly string[]): string[] {
  return liste.map((x) => x.charAt(0).toUpperCase() + x.slice(1));
}

/**
 * Komplettcheck-Satz für Termin-Mails (nur bei Komplettcheck „Ja“), ohne Dauer in Minuten (Ole, 17.11.2026; Leitmotiv
 * „doppelt zahlen und sparen“, Ole 19.11.2026, passt zu beiden Fassungen der Frage): „Wie gewünscht schaut Herr
 * Kannapinn im Termin auch kurz, wo Sie vielleicht doppelt zahlen und sparen können und ob Sie insgesamt gut
 * abgesichert sind.“
 */
export function komplettcheckMailSatz(an: Ansprache, person: { nom: string }, familie: boolean): string {
  const wer = familie
    ? a(an, "wo ihr als Familie vielleicht doppelt zahlt und sparen könnt und ob ihr insgesamt gut abgesichert seid", "wo Sie und Ihre Familie vielleicht doppelt zahlen und sparen können und ob Sie insgesamt gut abgesichert sind")
    : a(an, "wo du vielleicht doppelt zahlst und sparen kannst und ob du insgesamt gut abgesichert bist", "wo Sie vielleicht doppelt zahlen und sparen können und ob Sie insgesamt gut abgesichert sind");
  return `Wie gewünscht schaut ${person.nom} im Termin auch kurz, ${wer}.`;
}

/**
 * Video-Link mit Kontext (Fall Lohmann, Ole 27.11.2026: der Link kam „unvermittelt“ mitten in der Vorbereitung): „Ihr
 * Videotermin mit Herrn Lohmann ist am Montag, 30.11. um 14 Uhr. Hier ist der Link: …“. Nur auf ausdrückliche Frage des
 * Leads; sonst steht der Link in der Buchungsnachricht und den Erinnerungen (Vortag, 15 Min. vorher).
 */
export function videoLinkText(an: Ansprache, person: { dat: string }, start: Date, url: string): string {
  return a(an, `Dein Videotermin mit ${person.dat} ist am ${zeitLang(start)}. Hier ist der Link: ${url}`, `Ihr Videotermin mit ${person.dat} ist am ${zeitLang(start)}. Hier ist der Link: ${url}`);
}

/** Fragt der Lead nach dem Link zum Videotermin („Wo finde ich den Link?“, „Schicken Sie mir die Zugangsdaten?“)? */
export function fragtNachVideoLink(text: string | null | undefined): boolean {
  const t = (text ?? "").trim();
  if (!t || t.length > 300 || /https?:\/\//i.test(t)) return false;
  if (!/\b(video-?|meeting-?|webex-?|zoom-?|teams-?)?link\b|\bzugangsdaten\b|\beinwahl\w*|\bvideoraum\b/i.test(t)) return false;
  // Frage bzw. Bitte, nicht nur ein Dank („Danke für den Link“)
  return t.includes("?") || /\b(schick|send|wo\b|find|bekomm|brauch|fehlt|nicht|kein|noch mal|nochmal|bitte)/i.test(t);
}

/**
 * Sätze mit dem Termin-Link (bzw. dem Wort „Link“) aus einer Antwort des Assistenten entfernen: Den Link schickt nur die
 * App, immer mit Termin und Uhrzeit (videoLinkText). Rein.
 */
export function ohneTerminLink(text: string, url: string): string {
  return text
    .split(/\n+/)
    .map((zeile) =>
      zeile
        .split(/(?<=[.!?])\s+/)
        .filter((satz) => !satz.includes(url) && !/\blink\b/i.test(satz))
        .join(" ")
        .trim(),
    )
    .filter(Boolean)
    .join("\n");
}

/** Frühere Kalenderfrage (bis 17.11.2026; Knöpfe in alten Nachrichten werden weiter verarbeitet, kalenderAntwort). */
export function kalenderFrage(an: Ansprache): string {
  return a(an, "*Hast du dir den Termin schon im Kalender eingetragen?*", "*Haben Sie sich den Termin schon im Kalender eingetragen?*");
}

/**
 * Dank nach der Zusage auf die Kalenderfrage (Ole, 17.11.2026): ohne Namen des Leads, Vermittler nach Regel (Dativ),
 * z. B. „Vielen Dank! Ihr Termin mit Herrn Kannapinn am Mittwoch, 18.11. um 10 Uhr ist vermerkt. Bis dahin!“
 */
export function zusageDank(an: Ansprache, person: { dat: string }, start: Date): string {
  return a(an, `Danke dir! Dein Termin mit ${person.dat} am ${zeitLang(start)} ist vermerkt. Bis dahin!`, `Vielen Dank! Ihr Termin mit ${person.dat} am ${zeitLang(start)} ist vermerkt. Bis dahin!`);
}

/** Erkennt die Kalenderfrage in einer Nachricht von uns. */
export const KALENDER_FRAGE_RE = /den Termin schon im Kalender eingetragen\?/;

/** Knöpfe zur Kalenderfrage (Antwort lib/whatsapp/knopf.ts → zugesagt). */
export const KALENDER_KNOEPFE: Knopf[] = [
  { id: "kalender:ja", title: "Ja" },
  { id: "kalender:gleich", title: "Mache ich gleich" },
];

/**
 * Komplettcheck nach der Buchung (Ole, 17.11.2026), zentral zum Feilen; [Person] = „Herr Kannapinn“. Knöpfe
 * „Ja, gern“ / „Nein, danke“. Bei Familie „Sie und Ihre Familie“. Fassung a (bisher) im Splittest komplettcheck_text.
 * Der Nutzen ist fett (Ole, 20.11.2026: „und wo Sie vielleicht sparen können“ fett), in Fassung b der entsprechende Teil
 * ebenso, damit der Splittest fair bleibt.
 */
export const KOMPLETTCHECK_TEXT = {
  sie: "Danke! Soll [Person] im Termin auch kurz schauen, ob Sie insgesamt gut abgesichert sind *und wo Sie vielleicht etwas sparen können?* Das dauert nur ein paar Minuten länger.",
  sieFamilie: "Danke! Soll [Person] im Termin auch kurz schauen, ob Sie und Ihre Familie insgesamt gut abgesichert sind *und wo Sie vielleicht etwas sparen können?* Das dauert nur ein paar Minuten länger.",
  du: "Danke! Soll [Person] im Termin auch kurz schauen, ob du insgesamt gut abgesichert bist *und wo du vielleicht etwas sparen kannst?* Das dauert nur ein paar Minuten länger.",
  duFamilie: "Danke! Soll [Person] im Termin auch kurz schauen, ob du und deine Familie insgesamt gut abgesichert seid *und wo ihr vielleicht etwas sparen könnt?* Das dauert nur ein paar Minuten länger.",
} as const;

/**
 * Fassung b (Ole, 19.11.2026: Kernbotschaft „doppelt zahlen und sparen“), Standard außerhalb des Splittests: Nutzen
 * konkret über doppelte Verträge und Sparen, „können“ statt Versprechen, kostenlos, keine Minutenangabe.
 */
// Fassung b2 (Ole, 20.11.2026: „Bei der Nachricht versteht man nicht, dass es um weitere Versicherungen geht“): erst
// sagen, worum es geht (die anderen Versicherungen, mit Beispielen), dann das Leitmotiv „doppelt zahlen“ als Grund.
// Ersetzt b1 („Oft zahlen Menschen für dieselbe Absicherung doppelt. Soll … drüberschauen, wo Sie … doppelt zahlen …“).
export const KOMPLETTCHECK_TEXT_B = {
  sie: "Danke! Soll [Person] im Termin auch kurz *über Ihre anderen Versicherungen schauen*, etwa Haftpflicht, Hausrat oder Kfz? Oft zahlt man für dieselbe Absicherung doppelt, so sehen Sie, wo Sie sparen können. Kostenlos und nur ein paar Minuten länger.",
  sieFamilie: "Danke! Soll [Person] im Termin auch kurz *über die anderen Versicherungen von Ihnen und Ihrer Familie schauen*, etwa Haftpflicht, Hausrat oder Kfz? Oft zahlt man für dieselbe Absicherung doppelt, so sehen Sie, wo Sie sparen können. Kostenlos und nur ein paar Minuten länger.",
  du: "Danke! Soll [Person] im Termin auch kurz *über deine anderen Versicherungen schauen*, etwa Haftpflicht, Hausrat oder Kfz? Oft zahlt man für dieselbe Absicherung doppelt, so siehst du, wo du sparen kannst. Kostenlos und nur ein paar Minuten länger.",
  duFamilie: "Danke! Soll [Person] im Termin auch kurz *über eure anderen Versicherungen schauen*, etwa Haftpflicht, Hausrat oder Kfz? Oft zahlt man für dieselbe Absicherung doppelt, so seht ihr, wo ihr sparen könnt. Kostenlos und nur ein paar Minuten länger.",
} as const;

/** Komplettcheck-Frage für Ansprache und Lebenssituation; variante a = bisher (KOMPLETTCHECK_TEXT), b = neu (Standard). */
export function komplettcheckFrage(an: Ansprache, person: VermittlerName, familie: boolean, variante: Variante = "b", source?: string | null): string {
  const T = variante === "a" ? KOMPLETTCHECK_TEXT : KOMPLETTCHECK_TEXT_B;
  const t = an === "du" ? (familie ? T.duFamilie : T.du) : familie ? T.sieFamilie : T.sie;
  return t.split("[Person]").join(person.nom).replace("etwa Haftpflicht, Hausrat oder Kfz?", `etwa ${komplettcheckBeispiele(source)}?`);
}

/**
 * Beispiele für „die anderen Versicherungen“ ohne das, was der Lead schon angefragt hat (Ole, 21.11.2026: bei
 * Privatschutz nicht „Haftpflicht, Hausrat“). Drei aus Haftpflicht, Hausrat, Kfz, Rechtsschutz, Unfall, Altersvorsorge.
 */
export function komplettcheckBeispiele(source?: string | null): string {
  const q = (source ?? "").toLowerCase();
  const raus: Record<string, RegExp> = {
    Haftpflicht: /privatschutz|haftpflicht/,
    Hausrat: /privatschutz|hausrat/,
    Kfz: /kfz|auto/,
    Rechtsschutz: /rechtsschutz/,
    Unfall: /unfall/,
    Altersvorsorge: /altersvorsorge|rente/,
  };
  const liste = Object.keys(raus).filter((k) => !raus[k].test(q)).slice(0, 3);
  return `${liste.slice(0, -1).join(", ")} oder ${liste.at(-1)}`;
}

/**
 * Nur ein Dank bzw. eine kurze Bestätigung ohne Inhalt („Danke“, „Danke!“, „ok danke“, „Alles klar“, 👍): braucht keine
 * Antwort, nie eine Wiederholung der letzten Nachricht (Fall Zosel, Ole 29.11.2026).
 */
export function istNurDank(text: string | null | undefined): boolean {
  const t = (text ?? "")
    .toLowerCase()
    .replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f]/gu, " ")
    .replace(/[.!,;:)(]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return !!(text ?? "").trim(); // nur Emojis
  const wort = "(danke|dankeschön|danke schön|dankeschoen|vielen dank|danke sehr|danke dir|danke ihnen|vielen lieben dank|merci|thx|thanks|ok|okay|oki|okey|alles klar|super|top|prima|perfekt|gut|sehr gut|passt|jo|jep|👍)";
  return new RegExp(`^${wort}( ${wort}| (nochmal|nochmals|auch|euch|ihnen|dir|sehr|vielmals|schon mal|im voraus))*$`).test(t);
}

/** Erkennt die Komplettcheck-Frage (beide Fassungen) in einer Nachricht von uns. */
export const KOMPLETTCHECK_RE = /im Termin auch kurz schauen, ob .+ insgesamt gut abgesichert|im Termin kurz drüberschauen, \*?wo .+ doppelt zahl|im Termin auch kurz \*?über .*anderen Versicherungen/;

/** Knöpfe zum Komplettcheck (Payload, damit „Nein, danke“ nicht als „kein Bedarf“ gilt). */
export const KOMPLETTCHECK_KNOEPFE: Knopf[] = [
  { id: "komplettcheck:ja", title: "Ja, gern" },
  { id: "komplettcheck:nein", title: "Nein, danke" },
];

// ─── Wer entscheidet mit? (Ole, 21.11.2026) ──────────────────────────────────────────────────────────────────────────
// „Wenn Partner mit entscheidet, wird Termin mit Partner gemacht, damit eine Entscheidung getroffen werden kann.“
// Eine Frage direkt nach dem Komplettcheck (gleiche Nachricht wie „Super!“), Knöpfe [Ja, gemeinsam] [Nein, ich allein].
// Bei „gemeinsam“: kurzer Satz, dass beide zum Termin kommen, und dass sich eine unpassende Zeit leicht ändern lässt.
// Kein Budget, kein Geld (Ole: „das müssen wir nicht qualifizieren“). Angabe: qualificationData.entscheidung.

/** Gespeicherte Angabe (Terminvorbereitung, Seitenleiste im Chat, Prompt des Assistenten). */
export const ENTSCHEIDUNG = {
  mit: "Partner entscheidet mit, soll beim Termin dabei sein",
  allein: "Entscheidet allein",
} as const;

/** Knöpfe zur Frage „Entscheidet noch jemand mit?“ (Payload partner:ja|nein, Titel höchstens 20 Zeichen). */
export const PARTNER_KNOEPFE: Knopf[] = [
  { id: "partner:ja", title: "Ja, gemeinsam" },
  { id: "partner:nein", title: "Nein, ich allein" },
];

/** Alles, was über Partner bzw. Lebenssituation bekannt ist (Formular und Chat), als ein Text. */
function lebenText(formular: Form, angaben?: unknown): string {
  const f = formular.filter((x) => /lebenssituation|familienstand|zu versichernde|für wen soll/i.test(x.label)).map((x) => x.value);
  const q = qualificationPoints(angaben)
    .filter((p) => p.key === "lebenssituation" || p.key === "versichern")
    .map((p) => p.value);
  return [...f, ...q].join(" ");
}

const SINGLE_RE = /\b(single|alleinstehend|alleinerziehend|allein ?lebend|verwitwet)\b/i;
const PARTNER_RE = /partner|ehe|verheiratet|\bpaar\b|zu zweit|familie|frau|mann|freundin|freund\b|lebensgef/i;

// ─── Mitentscheider schon im Funnel beantwortet (Ole, 28.12.2026, Kindersparplan-Quiz) ─────────────────────────────
// Der Quiz-Funnel fragt „Wer entscheidet beim Geld fürs Kind mit?“ (Feld „Wer entscheidet mit?“, lib/ppl/perspective.ts)
// mit „Ich entscheide allein“ / „Mein Partner oder meine Partnerin entscheidet mit“ / „Oma, Opa oder jemand anderes
// entscheidet mit“. Dann fragt der Assistent nicht noch einmal (partnerFrageNoetig), und Bestätigung, Terminvorschlag
// und Erinnerungen sagen, dass der Mitentscheider beim Termin dabei sein soll (mitentscheiderSatz). Gilt für jedes
// Formular mit einer Frage, deren Bezeichnung „entscheid“ enthält.
// Neue Antworten (Ole, 30.12.2026: „Oma, Opa oder eine andere Person“ ist zu vage): „Ich entscheide allein“, „Mein
// Partner oder meine Partnerin“, „Oma oder Opa“, „Der andere Elternteil (getrennt lebend)“. Der Satz nennt die Person
// dann konkret; die alten Antworten werden weiter erkannt („Oma, Opa oder jemand anderes“ bleibt allgemein).

/** Wer entscheidet mit: Partner bzw. Partnerin, Oma oder Opa, der andere (getrennt lebende) Elternteil oder jemand anderes. */
export type Mitentscheider = "partner" | "grosseltern" | "elternteil" | "andere";

const ENTSCHEIDER_LABEL_RE = /entscheid/i;
const ENTSCHEIDER_PARTNER_RE = /partner|\behe|\bfrau\b|\bmann\b|freund|lebensgef|gemeinsam|zu zweit|beide/i;

/** Antwort aus einem Freitext bzw. einer Formularantwort: allein, Partner, jemand anderes; null = unklar. Rein. */
export function mitentscheiderAusWert(wert: string | null | undefined): Mitentscheider | "allein" | null {
  const t = (wert ?? "").trim();
  if (!t) return null;
  if (/nicht (allein|alleine)/i.test(t)) return ENTSCHEIDER_PARTNER_RE.test(t) ? "partner" : "andere";
  if (/\b(allein|alleine|nur ich|ich selbst)\b/i.test(t)) return "allein";
  // Vor dem Partner prüfen: „Ex-Partner“ bzw. „Vater des Kindes (getrennt)“ ist der andere Elternteil
  if (/elternteil|getrennt|\bex\b|\bex-|kinds(vater|mutter)|(vater|mutter) (des|meines|unseres) kind/i.test(t)) return "elternteil";
  if (ENTSCHEIDER_PARTNER_RE.test(t)) return "partner";
  // „Oma oder Opa“ konkret; die alte Antwort „Oma, Opa oder jemand anderes“ bleibt allgemein
  if (/\b(oma|opa|gro(ß|ss)eltern|gro(ß|ss)mutter|gro(ß|ss)vater)\b/i.test(t) && !/jemand|andere/i.test(t)) return "grosseltern";
  if (/\b(oma|opa|gro(ß|ss)eltern|eltern|mutter|vater|mama|papa|jemand|andere)\b|entscheidet mit|entscheiden mit/i.test(t)) return "andere";
  return null;
}

/** Antwort auf die Mitentscheider-Frage aus dem Leadformular (Funnel); null = nicht gefragt bzw. unklar. Rein. */
export function mitentscheiderAusFormular(formular: Form): Mitentscheider | "allein" | null {
  for (const f of formular) {
    if (!ENTSCHEIDER_LABEL_RE.test(f.label)) continue;
    const art = mitentscheiderAusWert(f.value);
    if (art) return art;
  }
  return null;
}

/**
 * Wer soll beim Termin mit dabei sein? Erst die Angabe aus dem Chat (qualificationData.entscheidung), sonst das Formular.
 * null = niemand bzw. unbekannt (dann kein Satz). Rein.
 */
export function mitentscheiderBekannt(formular: Form, angaben?: unknown): Mitentscheider | null {
  const chat = qualificationPoints(angaben).find((p) => p.key === "entscheidung")?.value;
  const art = chat ? (chat === ENTSCHEIDUNG.mit ? "partner" : (mitentscheiderAusWert(chat) ?? "andere")) : mitentscheiderAusFormular(formular);
  return art && art !== "allein" ? art : null;
}

/**
 * Satz für Bestätigung und Erinnerungen, dass der Mitentscheider beim Termin dabei sein soll (Ole, 28.12.2026: „dass der
 * Entscheider mit dabei sein muss beim Termin“). Splittest mitentscheider_hinweis (lib/experimente.ts): a = Bitte mit
 * Grund (Standard, Ole), b = Nutzen zuerst („kein zweiter Termin“). Keine Gedankenstriche, beide Ansprachen.
 */
export function mitentscheiderSatz(an: Ansprache, wer: Mitentscheider, v: Variante = "a"): string {
  if (v === "b") {
    switch (wer) {
      case "partner":
        return a(an, "Tipp: Ist dein Partner oder deine Partnerin gleich mit dabei, entscheidet ihr direkt gemeinsam und braucht keinen zweiten Termin.", "Tipp: Ist Ihr Partner oder Ihre Partnerin gleich mit dabei, entscheiden Sie direkt gemeinsam und brauchen keinen zweiten Termin.");
      case "grosseltern":
        return a(an, "Tipp: Sind Oma oder Opa gleich mit dabei, entscheidet ihr direkt gemeinsam und braucht keinen zweiten Termin.", "Tipp: Sind Oma oder Opa gleich mit dabei, entscheiden Sie direkt gemeinsam und brauchen keinen zweiten Termin.");
      case "elternteil":
        return a(an, "Tipp: Ist der andere Elternteil gleich mit dabei, entscheidet ihr direkt gemeinsam und braucht keinen zweiten Termin.", "Tipp: Ist der andere Elternteil gleich mit dabei, entscheiden Sie direkt gemeinsam und brauchen keinen zweiten Termin.");
      default:
        return a(an, "Tipp: Ist die Person, die bei dir mitentscheidet, gleich mit dabei, entscheidet ihr direkt gemeinsam und braucht keinen zweiten Termin.", "Tipp: Ist die Person, die bei Ihnen mitentscheidet, gleich mit dabei, entscheiden Sie direkt gemeinsam und brauchen keinen zweiten Termin.");
    }
  }
  const damit = a(an, "damit ihr direkt gemeinsam entscheiden könnt.", "damit Sie direkt gemeinsam entscheiden können.");
  switch (wer) {
    case "partner":
      return `${a(an, "Wichtig: Dein Partner oder deine Partnerin sollte", "Wichtig: Ihr Partner oder Ihre Partnerin sollte")} beim Termin mit dabei sein, ${damit}`;
    case "grosseltern":
      return `Wichtig: Oma oder Opa sollten beim Termin mit dabei sein, ${damit}`;
    case "elternteil":
      return `Wichtig: Der andere Elternteil sollte beim Termin mit dabei sein, ${damit}`;
    default:
      return `${a(an, "Wichtig: Wer bei dir mitentscheidet, sollte", "Wichtig: Wer bei Ihnen mitentscheidet, sollte")} beim Termin mit dabei sein, ${damit}`;
  }
}

/** Satz am Ende des ersten Terminvorschlags, wenn der Mitentscheider schon aus dem Formular bekannt ist. */
export function mitentscheiderVorschlagSatz(an: Ansprache, wer: Mitentscheider, v: Variante = "a"): string {
  const zeit = a(an, "Wähl gern eine Zeit, zu der", "Wählen Sie gern eine Zeit, zu der");
  const basis =
    wer === "partner"
      ? `${zeit} ${a(an, "dein Partner oder deine Partnerin", "Ihr Partner oder Ihre Partnerin")} auch dabei sein kann`
      : wer === "grosseltern"
        ? `${zeit} auch Oma oder Opa dabei sein können`
        : wer === "elternteil"
          ? `${zeit} auch der andere Elternteil dabei sein kann`
          : // Ole, 30.12.2026: statt „zu der wer bei Ihnen mitentscheidet auch dabei sein kann“
            `${zeit} alle dabei sein können, die mitentscheiden`;
  return v === "b" ? `${basis}, ${a(an, "dann braucht ihr keinen zweiten Termin.", "dann brauchen Sie keinen zweiten Termin.")}` : `${basis}.`;
}

/**
 * Frage stellen? Nicht, wenn die Antwort schon bekannt ist (entscheidung, z. B. vom Assistenten festgehalten, bzw. die
 * Mitentscheider-Frage im Funnel), und nicht bei Alleinstehenden bzw. Alleinerziehenden laut Formular oder Chat.
 */
export function partnerFrageNoetig(formular: Form, angaben?: unknown): boolean {
  if (qualificationPoints(angaben).some((p) => p.key === "entscheidung")) return false;
  if (mitentscheiderAusFormular(formular)) return false;
  return !SINGLE_RE.test(lebenText(formular, angaben));
}

/** Partner bekannt (z. B. „Mit Partner“, „Familie“)? Dann direkt gefragt: „Entscheiden Sie gemeinsam mit Ihrem Partner?“ */
export function partnerBekannt(formular: Form, angaben?: unknown): boolean {
  const t = lebenText(formular, angaben);
  return PARTNER_RE.test(t) && !SINGLE_RE.test(t);
}

/** Keine Versicherung (Sparen, Anlage, Finanzierung): dann ohne „bei der Versicherung“. */
const KEINE_VERSICHERUNG_RE = /spar|anlage|invest|fonds|etf|finanzier|kredit|darlehen|immobil|bausp|teilverkauf/i;

/**
 * Die Frage (ohne Einleitung). Ja heißt in beiden Fassungen: jemand entscheidet mit. Mit „bei der Versicherung“, damit
 * klar ist, worum es geht (Ole, 22.11.2026); `source` = Produkt des Leads (ohne Angabe: Versicherung).
 */
export function partnerFrage(an: Ansprache, bekannt: boolean, source?: string | null): string {
  const vers = !(source && KEINE_VERSICHERUNG_RE.test(source));
  if (bekannt) {
    return vers
      ? a(an, "Entscheidest du bei der Versicherung gemeinsam mit deinem Partner?", "Entscheiden Sie bei der Versicherung gemeinsam mit Ihrem Partner?")
      : a(an, "Entscheidest du gemeinsam mit deinem Partner?", "Entscheiden Sie gemeinsam mit Ihrem Partner?");
  }
  return vers
    ? a(an, "Entscheidet bei der Versicherung noch jemand mit, zum Beispiel dein Partner?", "Entscheidet bei der Versicherung noch jemand mit, zum Beispiel Ihr Partner?")
    : a(an, "Entscheidet noch jemand mit, zum Beispiel dein Partner?", "Entscheidet noch jemand mit, zum Beispiel Ihr Partner?");
}

/** Erkennt die Frage in einer Nachricht von uns. */
export const PARTNER_FRAGE_RE = /Entscheidet (bei der Versicherung )?noch jemand mit|Entscheide(st du|n Sie) (bei der Versicherung )?gemeinsam mit/;

/** Antwort auf die Frage (Einleitung der nächsten Nachricht der Strecke). */
export function partnerDank(an: Ansprache, mit: boolean): string {
  if (!mit) return "Alles klar.";
  return a(
    an,
    "Prima, dann kommt am besten zu zweit zum Termin, so könnt ihr direkt gemeinsam entscheiden. Passt die Zeit nicht für euch beide, schreib mir einfach.",
    "Prima, dann kommen Sie am besten zu zweit zum Termin, so können Sie direkt gemeinsam entscheiden. Passt die Zeit nicht für Sie beide, schreiben Sie mir einfach.",
  );
}

// ─── Vor dem Terminvorschlag (Ole, 21.11.2026 spät) ────────────────────────────────────────────────────────────────
// „Als eigene Frage VOR dem Terminvorschlag, damit der Termin nicht verlegt werden muss.“ Ablauf: Antwort auf die
// Öffnungsfrage (bzw. Zwischenfrage) → „Danke! Entscheidet noch jemand mit, zum Beispiel Ihr Partner?“ [Ja, gemeinsam]
// [Nein, ich allein] → Terminvorschlag (bei „gemeinsam“ mit partnerVorschlagEinleitung). Splittest partner_vor_termin
// (lib/experimente.ts): Fassung a = diese Frage (Standard, von Ole freigegeben), Fassung b = keine eigene Frage, sondern
// partnerSatzImVorschlag im Terminvorschlag und die Frage nach der Buchung wie bisher. Steuerung bot.ts, Merker und
// Nachholen ohne Antwort termin-strecke.ts (partnerVorStand, runPartnerVorTerminNachholen).

/** Die Frage vor dem Terminvorschlag: „Danke!“ (bzw. eine kurze Antwort des Assistenten) und die Frage. */
export function partnerVorFrageText(an: Ansprache, bekannt: boolean, einleitung?: string | null, source?: string | null): string {
  return [einleitung?.replace(/\s+/g, " ").trim() || "Danke!", partnerFrage(an, bekannt, source)].join(" ");
}

/** Einleitung des Terminvorschlags nach „Ja, gemeinsam“ (vor der Frage gestellt). */
export function partnerVorschlagEinleitung(an: Ansprache): string {
  return a(an, "Prima, dann schlage ich Zeiten vor, die für euch beide passen.", "Prima, dann schlage ich Zeiten vor, die für Sie beide passen.");
}

/** Fassung b (Splittest partner_vor_termin): Halbsatz am Ende des Terminvorschlags statt eigener Frage. */
export function partnerSatzImVorschlag(an: Ansprache, bekannt: boolean, source?: string | null): string {
  return `${partnerFrage(an, bekannt, source)} ${a(an, "Dann wähl gern eine Zeit, die für euch beide passt.", "Dann wählen Sie gern eine Zeit, die für Sie beide passt.")}`;
}

/**
 * Prompt-Hinweis, solange die Frage vor dem Terminvorschlag offen ist und die Antwort nicht eindeutig war (Rückfrage,
 * Terminwunsch): Buchung geht vor, nie blockieren.
 */
export const PARTNER_VOR_HINWEIS =
  "Offen ist die Frage, ob noch jemand mitentscheidet (z. B. der Partner). Nennt der Lead, wer mitentscheidet, halte es mit record_qualification fest (angaben.entscheidung). Nennt er einen Terminwunsch, gilt die Regel zur Wunschzeit (buchen bzw. passende Zeiten anbieten). Stellt er eine Frage, beantworte sie kurz als einleitung. Dann nutze sofort termin_vorschlagen (die App schickt die Zeiten). Stell keine weitere Frage.";

/** Ausdrückliche Angabe zum Mitentscheider (nicht nur „ja“/„nein“), z. B. „mit meiner Frau, Montag 10 Uhr“. */
export const PARTNER_AUSDRUECKLICH_RE = /\b(gemeinsam|zusammen|zu zweit|beide|partner|partnerin|frau|mann|ehefrau|ehemann|freundin|freund|allein|alleine)\b/i;

/**
 * Getippte Antwort auf die Frage auswerten: „mit“ (ja, gemeinsam, meine Frau …), „allein“ (nein, ich allein …), null =
 * keine klare Antwort (z. B. eine Rückfrage; der Assistent antwortet, ohne Antwort geht es nach 1 Std. weiter). Rein.
 */
export function partnerAusText(text: string | null | undefined): "mit" | "allein" | null {
  const t = (text ?? "").trim().toLowerCase();
  if (!t || t.length > 160 || /\?\s*$/.test(t)) return null;
  if (/nicht (allein|alleine)/.test(t)) return "mit";
  if (/\b(allein|alleine|nur ich|ich selbst|ich entscheide|entscheide ich|niemand|keiner|keine)\b/.test(t)) return "allein";
  if (/^(nein|nö|ne|nee|no)\b/.test(t)) return "allein";
  if (/\b(gemeinsam|zusammen|zu zweit|beide|wir|partner|partnerin|frau|mann|ehefrau|ehemann|freundin|freund|verlobte|eltern|mutter|vater|mama|papa)\b/.test(t)) return "mit";
  if (/^(ja|jap|jo|jep|yes|genau|klar|natürlich|richtig)\b/.test(t)) return "mit";
  return null;
}

/**
 * Bei Komplettcheck „Ja“ (nach den Angebotsfragen, P2): Frage nach den bestehenden Verträgen (eigene Nachricht, ohne
 * Knöpfe). einleitung: „Super!“ direkt nach dem Knopf, „Danke!“ nach der letzten Angebotsfrage.
 */
export function vertragsFrage(an: Ansprache, familie: boolean, einleitung = "Super!", person?: { nom: string } | null): string {
  const wer = familie
    ? a(an, "Welche Versicherungen habt ihr als Familie heute schon?", "Welche Versicherungen haben Sie und Ihre Familie heute schon?")
    : a(an, "Welche Versicherungen hast du heute schon?", "Welche Versicherungen haben Sie heute schon?");
  // Grund in einem Halbsatz (Leitmotiv „doppelt zahlen“, Ole 19.11.2026): wer weiß wofür, antwortet eher
  const warum = person ? `${a(an, `Damit ${person.nom} sieht, ob du irgendwo doppelt zahlst:`, `Damit ${person.nom} sieht, ob Sie irgendwo doppelt zahlen:`)} ` : "";
  // Frage fett (Ole, 22.11.2026), damit sie zwischen Grund und Beispielen auffällt
  return `${einleitung} ${warum}*${wer}* Zum Beispiel Haftpflicht, Hausrat, Unfall, Berufsunfähigkeit, Rechtsschutz, Kfz, Kranken- oder Lebensversicherung und Altersvorsorge. Gern auch mit Versicherer.`;
}

/**
 * Angebotsfragen nach der Buchung entschlacken (Ole, 22.11.2026: „er sagt 3 x danke das notiere ich und bestätigt random
 * die Terminbuchung“). Rein.
 * - Floskel „Danke, das notiere ich.“ bzw. „Danke, notiert.“ am Anfang: höchstens ein kurzes „Danke!“, und auch das
 *   nur, wenn unsere letzte Nachricht nicht schon mit Dank begann.
 * - Wiederholte Terminbestätigung („Ihr Termin mit Herrn K. steht: Montag, 23.11., 10:00 Uhr per Video.“): raus, die
 *   Buchung ist längst bestätigt.
 * Bleibt nichts übrig, kommt der Text unverändert zurück.
 */
export function angebotsfrageEntschlackt(text: string, vorher: string | null | undefined): string {
  const DANK = /^(vielen dank|danke(schön)?|super|prima|perfekt|alles klar|gut)\b[^.!?]*?(notier|festgehalten|vermerk)[^.!?]*[.!]\s*/i;
  const DANK_KURZ = /^(vielen dank|danke(schön)?|super|prima|perfekt|alles klar)(?:[,!.]\s*|\s+)(?=\S)/i;
  let t = text.trim().replace(/\s*(Ihr|Dein) (Video|Telefon)?[Tt]ermin( mit [^:.!?]{1,60})? (steht|ist gebucht|ist bestätigt)\b.{0,80}?(Uhr|Video|Telefon|vor Ort)[^.!?]*[.!]/g, "").trim();
  const vorherDank = /^(vielen dank|danke|super|prima|perfekt|alles klar)/i.test((vorher ?? "").trim());
  if (DANK.test(t)) t = t.replace(DANK, vorherDank ? "" : "Danke! ");
  else if (vorherDank) t = t.replace(DANK_KURZ, "");
  t = t.trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : text;
}

/** Erkennt die Vertragsfrage in einer Nachricht von uns. */
export const VERTRAGSFRAGE_RE = /Welche Versicherungen ha(ben|st|bt) .*heute schon\?/;

/** Bereitlegen in einer Zeile (Schluss der Strecke): Kurzformen der Punkte aus bereitlegenListe. */
const BEREITLEGEN_KURZ: [RegExp, (an: Ansprache) => string][] = [
  [/bestehenden Verträge/, (an) => a(an, "deine bestehenden Verträge", "Ihre bestehenden Verträge")],
  [/übrigen Policen/, (an) => a(an, "deine übrigen Policen", "Ihre übrigen Policen")],
  [/aktuelle Police/, (an) => a(an, "deine aktuelle Police mit dem letzten Beitragsschreiben", "Ihre aktuelle Police mit dem letzten Beitragsschreiben")],
  [/Wohnfläche/, () => "die Wohnfläche"],
  [/Geburtsdaten/, () => "die Geburtsdaten der Mitversicherten"],
  [/Chipnummer/, () => "die Chipnummer"],
  [/IBAN/, (an) => a(an, "deine IBAN für einen direkten Abschluss", "Ihre IBAN für einen direkten Abschluss")],
];

/**
 * Bereitlegen als ein Satz (Ole, 17.11.2026 spät: die ausführliche Liste kommt in Mail und Vortags-Erinnerung):
 * „Legen Sie zum Termin gern bereit: die Geburtsdaten der Mitversicherten und Ihre IBAN für einen direkten Abschluss.“
 * null = nichts bereitzulegen.
 */
export function bereitlegenKurz(liste: string[], an: Ansprache): string | null {
  const w = liste.slice(0, MAX_BEREITLEGEN).map((x) => BEREITLEGEN_KURZ.find(([re]) => re.test(x))?.[1](an) ?? x);
  if (!w.length) return null;
  const l = w.length === 1 ? w[0] : `${w.slice(0, -1).join(", ")} und ${w.at(-1)}`;
  return a(an, `Leg zum Termin gern bereit: ${l}.`, `Legen Sie zum Termin gern bereit: ${l}.`);
}

/** Schlussfrage zur Adresse (Knöpfe EMAIL_KNOEPFE): „Zum Schluss: Die Einladung mit Kalendereintrag geht an …“ */
export function emailBestaetigenFrage(email: string): string {
  return `Zum Schluss: Die Einladung mit Kalendereintrag geht an ${email}. Stimmt die Adresse?`;
}

/** Erkennt die Schlussfrage zur Adresse in einer Nachricht von uns. */
export const EMAIL_BESTAETIGEN_RE = /Die Einladung mit Kalendereintrag geht an \S+\. Stimmt die Adresse\?/;

/** Knöpfe zur Schlussfrage (Antwort lib/whatsapp/knopf.ts → termin-strecke.ts emailBestaetigt bzw. emailAndere). */
export const EMAIL_KNOEPFE: Knopf[] = [
  { id: "email:ja", title: "Ja, stimmt" },
  { id: "email:andere", title: "Andere Adresse" },
];

/** Schlussfrage ohne bekannte Adresse (freiwillig, ohne Knöpfe). */
export function emailFrageFreiwillig(an: Ansprache): string {
  return a(
    an,
    "Zum Schluss: Möchtest du die Einladung mit Kalendereintrag per E-Mail? Dann schreib mir einfach deine Adresse.",
    "Zum Schluss: Möchten Sie die Einladung mit Kalendereintrag per E-Mail? Dann schreiben Sie mir einfach Ihre Adresse.",
  );
}

/** Nach „Andere Adresse“: Frage nach der neuen Adresse. */
export function andereAdresseFrage(an: Ansprache): string {
  return a(an, "Gern! An welche E-Mail-Adresse soll die Einladung gehen?", "Gern! An welche E-Mail-Adresse soll die Einladung gehen?");
}

/** Erkennt eine offene Frage nach der Adresse (Schluss ohne Adresse bzw. nach „Andere Adresse“) in einer Nachricht von uns. */
export const EMAIL_FRAGE_RE = /An welche E-Mail-Adresse soll die Einladung gehen\?|Dann schreib(en Sie)? mir einfach (deine|Ihre) Adresse\./;

/** Letzter Satz der Strecke: „Tragen Sie sich den Termin am besten gleich ein. Falls etwas dazwischenkommt, …“ */
export function schlussSatz(an: Ansprache): string {
  return a(
    an,
    "Trag dir den Termin am besten gleich ein. Falls etwas dazwischenkommt, schreib mir einfach hier.",
    "Tragen Sie sich den Termin am besten gleich ein. Falls etwas dazwischenkommt, schreiben Sie mir einfach hier.",
  );
}

/**
 * Nach „Die Einladung ist unterwegs“ (Ole, 18.11.2026): Frage mit Knöpfen, ob der Termin im Kalender steht. Knopftitel
 * höchstens 20 Zeichen (WhatsApp), deshalb „Nein, bitte nochmal“ statt „Nein, bitte nochmal schicken“.
 */
export function eingetragenFrage(an: Ansprache): string {
  return a(an, "Konntest du den Termin in deinem Kalender eintragen?", "Konnten Sie den Termin in Ihrem Kalender eintragen?");
}

export const EINGETRAGEN_KNOEPFE: Knopf[] = [
  { id: "eingetragen:ja", title: "Ja, eingetragen" },
  { id: "eingetragen:nein", title: "Nein, bitte nochmal" },
];

/** Antwort auf „Ja, eingetragen“: kurzer Dank, fertig. */
export function eingetragenDank(an: Ansprache, start: Date): string {
  return a(an, `Super, danke dir! Dann bis ${zeitLang(start)}.`, `Super, vielen Dank! Dann bis ${zeitLang(start)}.`);
}

/**
 * Antwort auf „Nein, bitte nochmal“: Termin als Text und Links zum Eintragen (Google-Kalender, Kalenderdatei für Apple,
 * Outlook und andere). Ohne Links (Termin nicht ladbar) nur der Text.
 */
export function kalenderNochmalText(o: { an: Ansprache; start: Date; person: { dat: string }; google?: string | null; ics?: string | null; ort?: string | null }): string {
  const kopf = a(o.an, `Kein Problem, hier ist dein Termin noch einmal: *${zeitLang(o.start)}* mit ${o.person.dat}.`, `Kein Problem, hier ist Ihr Termin noch einmal: *${zeitLang(o.start)}* mit ${o.person.dat}.`);
  const links = [o.google ? `Google-Kalender: ${o.google}` : "", o.ics ? `Apple, Outlook und andere: ${o.ics}` : ""].filter(Boolean);
  const tipp = links.length ? a(o.an, "Einfach antippen, dann öffnet sich der Kalendereintrag.", "Einfach antippen, dann öffnet sich der Kalendereintrag.") : "";
  return [kopf, o.ort ? `Adresse: ${o.ort}` : "", links.join("\n"), tipp].filter(Boolean).join("\n\n");
}

/** Antwort auf „Ja, stimmt“ bzw. eine neue Adresse: „Super, die Einladung ist unterwegs. …“ (mit Adresse bei neuer). */
export function einladungUnterwegs(an: Ansprache, email?: string | null): string {
  return `${email ? `Danke, die Einladung ist an ${email} unterwegs.` : "Super, die Einladung ist unterwegs."} ${schlussSatz(an)}`;
}

/** Adresse erkennbar gemeint (mit „@“), aber unvollständig. */
export function adresseUnvollstaendig(an: Ansprache): string {
  return a(
    an,
    "Die Adresse scheint nicht vollständig zu sein. Schreib sie mir bitte noch einmal, z. B. name@beispiel.de.",
    "Die Adresse scheint nicht vollständig zu sein. Schreiben Sie sie mir bitte noch einmal, z. B. name@beispiel.de.",
  );
}

/**
 * Schluss der Strecke (Ole, 17.11.2026 spät), kurz: „Danke, damit sind alle wichtigen Angaben für Herrn Kannapinn
 * notiert. Legen Sie zum Termin gern bereit: …“, ggf. die Policen-Bitte (P2: jeder Lead einmal), dann
 * „Zum Schluss: Die Einladung mit Kalendereintrag geht an … Stimmt die Adresse?“ (Knöpfe EMAIL_KNOEPFE) bzw. ohne
 * Adresse die freiwillige Frage danach. einleitung ersetzt den ersten Satz (nach dem Komplettcheck).
 */
export function abschlussText(o: {
  an: Ansprache;
  person: VermittlerName;
  /** Bereitlegen-Liste (bereitlegenListe), hier als ein Satz (bereitlegenKurz) */
  bereitlegen: string[];
  email: string | null;
  nachFragen: boolean;
  einleitung?: string | null;
  /** Policen-Bitte (P2: jeder Lead einmal), wenn sie noch nicht kam (lib/policen/regeln.ts policenBitteKurz/-Eng) */
  policen?: string | null;
}): string {
  const erst = o.einleitung ?? (o.nachFragen ? `Danke, damit sind alle wichtigen Angaben für ${akkVon(o.person)} notiert.` : null);
  const teile = [[erst, bereitlegenKurz(o.bereitlegen, o.an)].filter(Boolean).join(" "), o.policen ?? "", o.email ? emailBestaetigenFrage(o.email) : emailFrageFreiwillig(o.an)];
  return teile.filter(Boolean).join("\n\n");
}

/** Erster Satz des Abschlusses nach dem Komplettcheck: „Nein, danke“, Verträge genannt bzw. keine Antwort. */
export function abschlussEinleitung(an: Ansprache, person: VermittlerName, art: "komplett_nein" | "vertraege" | "ohne_antwort"): string {
  if (art === "komplett_nein") return `Alles klar, damit ist alles Wichtige für ${akkVon(person)} notiert.`;
  if (art === "vertraege") return `Danke, das schaut sich ${person.nom} im Termin mit an.`;
  return a(an, `Damit ist alles Wichtige für ${akkVon(person)} notiert.`, `Damit ist alles Wichtige für ${akkVon(person)} notiert.`);
}

/** Knöpfe, die zu einer Nachricht von uns gehören (Adresse am Schluss, Komplettcheck, Ja/Nein-Angabe). Rein. */
export function knoepfeFuerText(text: string | null | undefined, folgefragen: readonly Folgefrage[] = []): Knopf[] | null {
  const t = text ?? "";
  if (EMAIL_BESTAETIGEN_RE.test(t)) return EMAIL_KNOEPFE;
  if (KALENDER_FRAGE_RE.test(t)) return KALENDER_KNOEPFE;
  if (KOMPLETTCHECK_RE.test(t)) return KOMPLETTCHECK_KNOEPFE;
  if (ZUSAGE_FRAGE_RE.test(t)) return ZUSAGE_KNOEPFE;
  if (PARTNER_FRAGE_RE.test(t)) return PARTNER_KNOEPFE;
  const fr = folgefragen.find((f) => f.knoepfe?.length && (t.includes(f.sie) || t.includes(f.du)));
  if (fr?.knoepfe) return fr.knoepfe.map((k) => ({ id: `folge:${fr.key}:${k.toLowerCase()}`, title: k }));
  return null;
}

/**
 * Satz der Buchungsnachricht (Ole, 17.11.2026 spät), zentral zum Feilen. [Person] = „Herr Kannapinn“. Ohne erfundene
 * Knappheit und ohne Frage.
 */
export const BUCHUNG_SATZ = {
  video: {
    sie: "[Person] hält sich die Zeit nur für Sie frei und bereitet Ihre Beiträge vor.",
    du: "[Person] hält sich die Zeit nur für dich frei und bereitet deine Beiträge vor.",
  },
  phone: {
    sie: "[Person] hält sich die Zeit nur für Sie frei, ruft Sie an und bereitet Ihre Beiträge vor.",
    du: "[Person] hält sich die Zeit nur für dich frei, ruft dich an und bereitet deine Beiträge vor.",
  },
  onsite: {
    sie: "[Person] hält sich die Zeit nur für Sie frei und bereitet Ihre Beiträge vor.",
    du: "[Person] hält sich die Zeit nur für dich frei und bereitet deine Beiträge vor.",
  },
} as const;

/**
 * Buchungsnachricht, kurz (Ole, 17.11.2026 spät, höchstens 3 Zeilen): „Ihr Videotermin ist gebucht: *Mittwoch, 18.11.
 * um 11 Uhr*. Herr Kannapinn hält sich die Zeit nur für Sie frei und bereitet Ihre Beiträge vor.\nIhr Link: …“. Ohne
 * Frage, ohne E-Mail (die Adresse bestätigt der Lead am Schluss der Strecke), Telefontermin ohne Link.
 */
export function buchungsText(o: { an: Ansprache; start: Date; mode: TerminModus; meetUrl: string | null; person: VermittlerName; ort?: string | null }): string {
  const wann = `*${zeitLang(o.start)}*`;
  const satz = a(o.an, BUCHUNG_SATZ[o.mode].du, BUCHUNG_SATZ[o.mode].sie).split("[Person]").join(o.person.nom);
  const kopf =
    o.mode === "video"
      ? a(o.an, "Dein Videotermin ist gebucht:", "Ihr Videotermin ist gebucht:")
      : o.mode === "onsite"
        ? a(o.an, "Dein Termin vor Ort ist gebucht:", "Ihr Termin vor Ort ist gebucht:")
        : a(o.an, "Dein Telefontermin ist gebucht:", "Ihr Telefontermin ist gebucht:");
  const link =
    o.mode === "video" && o.meetUrl
      ? `\n${a(o.an, "Dein Link:", "Ihr Link:")} ${o.meetUrl}`
      : o.mode === "onsite" && o.ort
        ? `\nAdresse: ${o.ort}`
        : "";
  return `${kopf} ${wann}. ${satz}${link}`;
}

/**
 * Splittest termin_zusage, Fassung b (Ole, 20.11.2026, freigegeben): unter der Buchungsbestätigung nach einer Leerzeile
 * fett „*Kann Herr Kannapinn fest mit Ihnen rechnen?*“ (Du: „*Kann Thomas fest mit dir rechnen?*“), eine Nachricht mit
 * Knöpfen [Ja, sicher] [Lieber andere Zeit] (ZUSAGE_KNOEPFE). Hypothese: Wer aktiv „Ja“ sagt, erscheint öfter.
 */
export function zusageFrage(an: Ansprache, person: { nom: string }): string {
  return a(an, `*Kann ${person.nom} fest mit dir rechnen?*`, `*Kann ${person.nom} fest mit Ihnen rechnen?*`);
}

/** Buchungsbestätigung mit Zusage-Frage (Fassung b im Splittest termin_zusage). */
export function buchungsTextMitZusage(o: Parameters<typeof buchungsText>[0]): string {
  return `${buchungsText(o)}\n\n${zusageFrage(o.an, o.person)}`;
}

/** Erkennt die Zusage-Frage in einer Nachricht von uns. */
export const ZUSAGE_FRAGE_RE = /\*Kann .+ fest mit (Ihnen|dir) rechnen\?\*/;

/** Knöpfe zur Zusage-Frage (Antwort lib/whatsapp/knopf.ts → termin-strecke.ts zusageAntwort). Höchstens 20 Zeichen. */
export const ZUSAGE_KNOEPFE: Knopf[] = [
  { id: "zusage:ja", title: "Ja, sicher" },
  { id: "zusage:andere", title: "Lieber andere Zeit" },
];

/**
 * Getippte Zusage auf die offene Zusage-Frage („ja“, „passt“, „sicher“, „klar, bin dabei“, 👍): kurz, ohne Frage und ohne
 * Verneinung bzw. Wunsch nach einer anderen Zeit. Rein.
 */
export function istZusageText(text: string | null | undefined): boolean {
  const t = (text ?? "").trim();
  if (!t || t.length > 60 || t.includes("?")) return false;
  if (/\b(nein|nee|nicht|kein|keine|andere[nmr]?|anders|verschieb\w*|absag\w*|leider|vielleicht|eventuell|später|spaeter)\b/i.test(t)) return false;
  if (/^(👍|👌|✅|🙂|😊)+$/u.test(t.replace(/\s+/g, ""))) return true;
  return /^(ja|jap|jo|jep|jup|yes|klar|sicher|passt|gern|gerne|natürlich|selbstverständlich|auf jeden fall|definitiv|logo|ok|okay|okey|alles klar|bin dabei|ich bin dabei|ich komme|komme|fest zugesagt|abgemacht)\b/i.test(t);
}

/**
 * Wunschzeit (Live-Test Ole, 17.11.2026: „Mittwoch um 16h“ ist frei, trotzdem kamen zwei Zeiten zur Auswahl): Nennt der
 * Lead Tag und Uhrzeit und ist sie frei, wird direkt gebucht. Nur bei belegter Zeit oder nur Tag/Tageszeit: zwei Zeiten.
 */
export const WUNSCHZEIT_REGEL =
  "Nennt der Lead eine konkrete Zeit (Tag und Uhrzeit, z. B. „Mittwoch um 16 Uhr“) und ist genau diese Zeit unter den freien Zeiten von get_available_slots: frag nicht noch einmal nach und biete keine zweite Zeit an, sondern buche sie direkt mit book_appointment (gleiche Regeln zur E-Mail-Adresse wie unten). Nur wenn sie belegt ist oder er nur einen Tag bzw. eine Tageszeit nennt: termin_vorschlagen mit erneut=true und den zwei nächstgelegenen freien start-Werten (bei belegter Zeit als einleitung kurz: „Um 16 Uhr ist leider schon belegt.“). Nennt der Lead einen Tag oder Zeitraum, der nicht unter den freien Zeiten ist (z. B. „Dienstag“, „erst nächste Woche“): hol mit get_available_slots und ab = diesem Tag die freien Zeiten dort und schlag zwei davon vor; kann er nur später, bekommt er den späteren Termin. Liegt der Wunsch mehr als 7 Tage in der Zukunft (z. B. „in drei Wochen“, „im Dezember“): ebenfalls get_available_slots mit ab = diesem Tag, die App legt dann eine Wiedervorlage an und bestätigt sie dem Lead selbst; schlag dann keine Zeiten in den nächsten Tagen vor. Zeiten, die der Lead schon abgelehnt hat (z. B. mit „Andere Zeit“), nie noch einmal anbieten.";

/** Prompt-Block Terminvorschlag und Buchung (vor dem Termin). beispiel = terminVorschlagText mit Platzhaltern. */
export function terminRegeln(o: { an: Ansprache; person: VermittlerName; formate: TerminFormate; beispiel: string; emailBekannt: boolean }): string {
  return [
    "Terminvorschlag (sobald die Fragen vor dem Termin geklärt sind, hat Vorrang vor anderen Terminregeln):",
    "- Nutze termin_vorschlagen: Die App schickt den Vorschlag selbst, mit zwei freien Videozeiten als Knöpfe und „Andere Zeit“. Schreib dazu keinen eigenen Text und nenne keine Zeiten selbst. Schreib nie selbst einen Link und biete keine Buchungsseite an: Den Buchungslink schickt nur die App (ab dem zweiten „Andere Zeit“).",
    `- So sieht der Vorschlag aus: „${o.beispiel}“`,
    "- Hat der Lead in seiner letzten Nachricht etwas gefragt, gib die kurze Antwort als einleitung mit (ein Satz, statt „Danke!“).",
    "- Keine Floskeln wie „das Gespräch vorbereiten“, keine Versprechen zu Preisen, Ersparnis oder Ergebnissen.",
    terminArtRegel(o.an, o.formate),
    "- Passt keine der beiden Zeiten („Andere Zeit“): frag kurz nach Wunschtag oder Tageszeit und hole dann mit get_available_slots freie Zeiten. Hat die App schon den Buchungslink geschickt, verweise nicht noch einmal darauf; nennt der Lead einen Wunschtag, mach wie gewohnt weiter.",
    `- ${WUNSCHZEIT_REGEL}`,
    o.emailBekannt
      ? "- Wählt der Lead eine Zeit (Knopf oder Text): Die E-Mail-Adresse ist bekannt, frag nicht danach. Buche sofort mit book_appointment (modus video, außer bei einem erlaubten ausdrücklichen Wunsch, siehe Terminart) und genau dem start-Wert der gewählten Zeit."
      : "- Wählt der Lead eine Zeit (Knopf oder Text): Buche sofort mit book_appointment (modus video, außer bei einem erlaubten ausdrücklichen Wunsch, siehe Terminart) und genau dem start-Wert der gewählten Zeit, auch ohne E-Mail-Adresse. Frag vorher nicht danach: Die App fragt am Schluss selbst nach der Adresse für die Einladung.",
    "- Nach book_appointment schickt die App die Buchungsnachricht mit Link selbst und danach die nächste Frage. Schreib dazu nichts Eigenes.",
  ].join("\n");
}

/**
 * Prompt-Block nach der Buchung (Reihenfolge P2, Ole 17.11.2026): Komplettcheck, Angebotsfragen je eine Nachricht, bei
 * Komplettcheck „Ja“ Vertragsfrage, Schluss mit der Frage nach der E-Mail-Adresse (bestätigen bzw. freiwillig nennen).
 */
export function nachBuchungRegel(o: {
  an: Ansprache;
  person: VermittlerName;
  fragen: { text: string; feld: string }[];
  /** Frage nach der E-Mail-Adresse offen (Schluss ohne Adresse bzw. nach „Andere Adresse“) */
  emailOffen?: boolean;
  /** Schlussfrage „Stimmt die Adresse?“ offen */
  adresseBestaetigenOffen?: boolean;
  /** Komplettcheck-Frage schon gestellt (sonst schickt die App sie gleich selbst) */
  komplettcheckGestellt?: boolean;
  /** Komplettcheck-Frage schon gestellt, aber noch nicht beantwortet */
  komplettcheckOffen?: boolean;
  /**
   * Zusage-Frage (Splittest termin_zusage, Fassung b): „offen“ = „Kann … fest mit Ihnen rechnen?“ unbeantwortet,
   * „andere“ = Lead möchte eine andere Zeit (Knopf), der Termin ist noch nicht verlegt
   */
  zusage?: "offen" | "andere" | null;
  /** „Entscheidet noch jemand mit?“ offen (nach dem Komplettcheck, Ole 21.11.2026) */
  partnerOffen?: boolean;
  abschlussGesendet: boolean;
  /** Adresse bestätigt bzw. Termin zugesagt */
  zugesagt: boolean;
}): string {
  const lines = ["Nach der Buchung (der Termin steht):"];
  const gestellt = o.komplettcheckGestellt ?? true;
  if (o.emailOffen) {
    lines.push(
      "- Offen ist die Frage nach der E-Mail-Adresse für die Einladung mit Kalendereintrag. Nennt der Lead eine Adresse, nutze update_email. Möchte er keine angeben, ist das in Ordnung: kurz bestätigen (der Termin bleibt gebucht), keine weitere Frage.",
    );
  } else if (o.adresseBestaetigenOffen) {
    lines.push(
      "- Offen ist die Schlussfrage, ob die E-Mail-Adresse für die Einladung stimmt. Bestätigt der Lead (auch frei formuliert, z. B. „ja“, „passt“), nutze termin_zugesagt. Nennt er eine andere Adresse, nutze update_email. Schreib nichts dazu, die App antwortet selbst.",
    );
  } else if (o.zusage === "andere") {
    lines.push(
      "- Der Lead möchte eine andere Zeit für den Termin: Hole mit get_available_slots freie Zeiten, biete zwei konkrete an und verschiebe nach seiner Wahl mit reschedule_appointment. Frag nicht nach dem Grund. Danach schickt die App die nächste Frage selbst.",
    );
  } else if (o.zusage === "offen") {
    lines.push(
      `- Offen ist die Frage „${o.an === "du" ? `Kann ${o.person.nom} fest mit dir rechnen?` : `Kann ${o.person.nom} fest mit Ihnen rechnen?`}“. Sagt der Lead zu (auch frei formuliert, z. B. „ja“, „passt“, „sicher“, „bin dabei“), nutze termin_zugesagt und schreib nichts dazu: Die App antwortet selbst. Möchte er eine andere Zeit, hole mit get_available_slots freie Zeiten, biete zwei konkrete an und verschiebe nach seiner Wahl mit reschedule_appointment. Sonst beantworte nur kurz, was er geschrieben hat, und stell keine eigene Frage.`,
    );
  } else if (o.partnerOffen) {
    lines.push(
      "- Offen ist die Frage, ob noch jemand mitentscheidet (z. B. der Partner). Beantworte nur kurz, was der Lead geschrieben hat, und stell keine eigene Frage. Sagt er, wer mitentscheidet, halte es mit record_qualification fest (angaben.entscheidung) und bitte darum, dass beide beim Termin dabei sind. Die App schickt die nächste Nachricht selbst.",
    );
  } else if (!gestellt) {
    lines.push("- Die App schickt gleich selbst die nächste Frage. Beantworte nur kurz, was der Lead geschrieben hat, und stell keine eigene Frage.");
  } else if (o.komplettcheckOffen) {
    lines.push(
      `- Offen ist die Frage, ob ${o.person.nom} im Termin auch kurz über die übrigen Versicherungen schauen soll (Komplettcheck: wo der Lead vielleicht doppelt zahlt und sparen kann). Antwortet er darauf eindeutig (ja oder nein, auch frei formuliert), nutze komplettcheck mit ja=true bzw. ja=false. Die App schickt dann die nächste Nachricht selbst: schreib nichts dazu. Ist die Antwort nicht eindeutig (Rückfrage, Unsicherheit, andere Angaben), nutze das Werkzeug nicht, sondern antworte selbst kurz auf das, was er geschrieben hat, und frag freundlich noch einmal, ob ${o.person.nom} auch über die übrigen Versicherungen schauen soll. Schweig nie.`,
    );
  } else if (o.fragen.length) {
    lines.push(
      `- Angebotsfragen, nur für die Beitragsberechnung, genau in dieser Reihenfolge, je eine eigene Nachricht, jede Antwort mit record_qualification festhalten: ${o.fragen.map((f, i) => `${i + 1}. „${f.text}“ (angaben.${f.feld})`).join(" ")}`,
      "- Was der Lead im Chat schon beantwortet hat, überspringst du. Frag nichts anderes: keine Selbstbeteiligung, Summen oder Tarife (legt der Vermittler im Termin fest), keine Tiere ohne Tierhalterhaftpflicht, nie Gesundheitsangaben.",
      "- Kommt die Antwort per Knopf („Ja“, „Nein“), ist sie die Antwort auf genau diese Frage.",
      "- Stell die nächste Frage direkt, ohne Floskel davor (kein „Danke, das notiere ich“ bei jeder Antwort) und ohne den Termin noch einmal zu bestätigen: Er ist schon bestätigt.",
      "- Nach der Antwort auf die letzte Frage: festhalten und nichts weiter fragen. Die App schickt die nächste Nachricht selbst.",
    );
  } else if (!o.abschlussGesendet) {
    lines.push("- Alle Angaben fürs Angebot liegen vor. Die App schickt die nächsten Nachrichten (bei Komplettcheck die Frage nach den Verträgen, dann den Schluss mit der Frage nach der E-Mail-Adresse) selbst: stell keine weitere Frage.");
  } else {
    lines.push("- Alle Angaben fürs Angebot liegen vor: stell keine weiteren Fragen dazu.");
  }
  lines.push(
    o.zugesagt ? "- Die Adresse für die Einladung ist bestätigt: frag nicht mehr danach." : "- Frag nicht selbst nach der E-Mail-Adresse oder dem Kalendereintrag: Das macht die App am Schluss.",
    "- Nennt der Lead eine (andere) E-Mail-Adresse: nutze update_email, die Einladung geht dann (neu) raus.",
    `- ${o.person.nom} hält sich die Zeit nur für den Lead frei. Kommt etwas dazwischen, lieber verschieben als ausfallen lassen. Keine erfundene Knappheit.`,
    "- Schreibt der Lead nur „Danke“, „ok“ oder ein Emoji: wiederhole keine frühere Nachricht und keine offene Frage. Höchstens ein kurzes „Gern!“, sonst nichts.",
    "- Nenne nie eine konkrete Dauer des Termins in Minuten (z. B. „45 Minuten“, „60 statt 30 Minuten“): Die Dauer passt die App nur im Kalender an.",
  );
  return lines.join("\n");
}
