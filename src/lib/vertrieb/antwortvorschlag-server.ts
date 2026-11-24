// Antwortvorschlag laden und „Senden und erledigen“ (Ole, 24.11.2026). Regeln und Texte in lib/vertrieb/antwortvorschlag.ts.
//
// Reihenfolge beim Senden (wichtig):
//   1. Antwort senden: im Instantly-Thread aus dem Postfach, das die Antwort empfangen hat; sonst über das verbundene
//      Postfach des Admins (lib/vertrieb/crm-postfach.ts). Die Antwort auf eine Anfrage ist die einzige Mail, die an einen
//      gesperrten Kontakt gehen darf (keine Werbung), und nur auf Knopfdruck.
//   2. Mail und Verlauf speichern.
//   3. Aktionen: Fall „Datenschutz und Recht“ (idempotent) mit Ereignis „antwort“ im Nachweisprotokoll (Antwortdatum),
//      „Nie kontaktieren“ samt Instantly-Blocklist und Stopp in allen Kampagnen, offene Aufgaben erledigen, Follow-up
//      stoppen, Stufe „Verloren“ mit Grund. Interesse: Antwort-Aufgabe erledigt, Nachfassen in 2 Werktagen.
//   4. Löschverlangen (Art. 17): zuletzt die bestehende Löschung (lib/vertrieb/art17.ts), damit die Antwort noch an die
//      Adresse geht und nichts danach wieder Daten anlegt. Ausnahmen (Kunde, Lead eines Kunden …) löschen nicht.
//   5. Audit „vertrieb.antwortvorschlag“ ohne Inhalte.

import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { reportError } from "@/lib/monitoring";
import { checkLimit } from "@/lib/rate-limit";
import { ohneGedankenstriche } from "@/lib/gedankenstriche";
import {
  VORSCHLAG_LABEL,
  SPERR_ARTEN,
  aktionenText,
  antwortEinordnen,
  antwortVorschlag,
  duErkannt,
  fristen,
  sendbareArt,
  type Einordnung,
  type VorschlagArt,
  type VorschlagKontext,
} from "@/lib/vertrieb/antwortvorschlag";
import { herkunftVollstaendig, istRechtsArt, rechtsAufgabeNotiz, rechtsAufgabeTitel, RECHT_AUFGABE, type Vorlage, type VorlagenArt } from "@/lib/vertrieb/datenschutz-recht";
import { AUSKUNFT_VOR_LOESCHUNG_AUFGABE, LOESCH_PRUEFEN_AUFGABE, datumDe } from "@/lib/vertrieb/nie-kontaktieren";
import { ANTWORT_AUFGABEN, NACHFASSEN_MAIL, nachfassenAm } from "@/lib/vertrieb/instantly-eigene-antwort";
import { CRM_MAIL_LIMIT } from "@/lib/vertrieb/crm-mail-server";

export const VORSCHLAG_KAMPAGNE = "Antwortvorschlag";

export type Kanal = "instantly" | "postfach";

export type VorschlagDaten =
  | {
      ok: true;
      emailId: string;
      art: VorschlagArt;
      label: string;
      rechtlich: boolean;
      loeschen: boolean;
      frist: { intern: string; gesetzlich: string } | null;
      duStandard: boolean;
      sie: Vorlage | null;
      du: Vorlage | null;
      hinweise: string[];
      aktionen: string;
      kanal: Kanal | null;
      /** z. B. „Antwort im Instantly-Thread“ */
      kanalText: string;
      beantwortet: string | null;
    }
  | { ok: false; fehler: string };

type Mail = NonNullable<Awaited<ReturnType<typeof ladeMail>>>;

function ladeMail(emailId: string) {
  return prisma.salesEmail.findUnique({
    where: { id: emailId },
    select: { id: true, contactId: true, direction: true, text: true, subject: true, sentiment: true, isAutoReply: true, rechtsArt: true, sentAt: true, instantlyId: true, eaccount: true, fromEmail: true },
  });
}

/** Unsere Antwort nach dieser Mail (gespeichert), sonst null. */
async function beantwortetAm(m: Pick<Mail, "contactId" | "sentAt">): Promise<Date | null> {
  const out = await prisma.salesEmail.findFirst({ where: { contactId: m.contactId, direction: "OUT", sentAt: { gt: m.sentAt } }, orderBy: { sentAt: "asc" }, select: { sentAt: true } });
  return out?.sentAt ?? null;
}

/** Versandweg: Instantly-Thread, sonst das Postfach des Admins, sonst keiner. */
async function kanalVon(m: Mail, userId: string): Promise<{ kanal: Kanal; eaccount?: string; replyToUuid?: string; threadId?: string | null } | null> {
  if (process.env.INSTANTLY_API_KEY) {
    const { instantlyAntwortZiel } = await import("@/lib/vertrieb/datenschutz-recht-server");
    const z = await instantlyAntwortZiel(m.contactId, m.id);
    if (z) return { kanal: "instantly", eaccount: z.eaccount, replyToUuid: z.replyToUuid, threadId: z.threadId };
  }
  const { crmPostfachVon } = await import("@/lib/vertrieb/crm-postfach");
  return (await crmPostfachVon(userId)) ? { kanal: "postfach" } : null;
}

/** Anrufe (erreicht) oder Termine laut Akte: dann steht im Auskunftstext „ein Telefonat bzw. ein Termin“. */
async function persoenlicherKontakt(contactId: string): Promise<boolean> {
  const [termine, anrufe] = await Promise.all([
    prisma.salesMeeting.count({ where: { contactId } }),
    prisma.salesActivity.findMany({ where: { contactId, type: { in: ["ANRUF", "TERMIN"] } }, select: { outcome: true } }),
  ]);
  return termine > 0 || anrufe.some((a) => !/nicht erreicht|mailbox|besetzt|keine antwort|kein anschluss/i.test(a.outcome ?? ""));
}

async function buchungslink(contactId: string): Promise<string | null> {
  const { loadFollowupSettings } = await import("@/lib/vertrieb/followup");
  const { publicSalesBookingUrl, vertriebsLinkFuerKontakt } = await import("@/lib/vertrieb/buchung");
  const eingestellt = (await loadFollowupSettings().catch(() => null))?.bookingUrl?.trim() || publicSalesBookingUrl();
  return vertriebsLinkFuerKontakt(eingestellt, contactId).catch(() => eingestellt || null);
}

async function loeschAusnahmen(contactId: string, e: Einordnung): Promise<string[]> {
  if (!e.loeschen) return [];
  const { art17Ausnahmen, ART17_AUSNAHME_LABEL } = await import("@/lib/vertrieb/art17");
  return (await art17Ausnahmen(contactId)).map((g) => ART17_AUSNAHME_LABEL[g]);
}

/** Antwortvorschlag zu einer eingehenden Antwort (Sie- und Du-Fassung, Fristen, Versandweg, Hinweise). Sendet nichts. */
export async function antwortVorschlagLaden(emailId: string, session: { userId: string }, now = new Date()): Promise<VorschlagDaten> {
  const m = await ladeMail(emailId);
  if (!m || m.direction !== "IN") return { ok: false, fehler: "Antwort nicht gefunden." };
  const c = await prisma.salesContact.findUnique({ where: { id: m.contactId }, select: { salutation: true, firstName: true, lastName: true, art17GeloeschtAt: true } });
  if (!c || c.art17GeloeschtAt) return { ok: false, fehler: "Der Kontakt wurde auf Verlangen gelöscht." };
  const e = antwortEinordnen(m);
  const ausnahmen = await loeschAusnahmen(m.contactId, e);
  const hinweise: string[] = [];
  let ctx: VorschlagKontext = { kontakt: c, du: false, betreffAntwort: m.subject, buchungslink: null, now, loeschAusnahme: ausnahmen.length > 0 };
  if (e.art === "auskunft") {
    const { auskunftAkteLaden } = await import("@/lib/vertrieb/datenschutz-recht-server");
    const akte = await auskunftAkteLaden(m.contactId);
    const pk = await persoenlicherKontakt(m.contactId);
    ctx = { ...ctx, akte, persoenlicherKontakt: pk };
    if (akte && !herkunftVollstaendig(akte.herkunft)) hinweise.push("Herkunft ohne Quelle bzw. Abrufdatum: unter „2. Herkunft“ ergänzen.");
    if (pk) hinweise.push("Laut Akte gab es ein Telefonat bzw. einen Termin: „Bisheriger Kontakt“ prüfen.");
  }
  if (e.art === "positiv" || e.art === "frage") ctx = { ...ctx, buchungslink: await buchungslink(m.contactId) };
  if (e.art === "spaeter") {
    const f = await prisma.salesFollowup.findFirst({ where: { activeFor: m.contactId }, select: { dueAt: true } });
    ctx = { ...ctx, spaeterAm: f?.dueAt ?? null };
  }
  if (ausnahmen.length) hinweise.push(`Nicht automatisch löschbar (${ausnahmen.join(", ")}): Bestätigung ohne Löschung, die Aufgabe „Löschverlangen prüfen“ bleibt.`);
  const sie = antwortVorschlag(e, { ...ctx, du: false });
  const du = antwortVorschlag(e, { ...ctx, du: true });
  if (sie.hinweis) hinweise.unshift(sie.hinweis);

  const beantwortet = await beantwortetAm(m);
  const kanal = sendbareArt(e.art) ? await kanalVon(m, session.userId) : null;
  if (sendbareArt(e.art) && !kanal) hinweise.push("Kein Instantly-Thread und kein Postfach verbunden: Text kopieren und im Postfach antworten.");
  return {
    ok: true,
    emailId: m.id,
    art: e.art,
    label: VORSCHLAG_LABEL[e.art],
    rechtlich: !!e.rechtsArt,
    loeschen: e.loeschen && !ausnahmen.length,
    frist: fristen(e, m.sentAt),
    duStandard: duErkannt(m.text),
    sie: sie.vorlage,
    du: du.vorlage,
    hinweise,
    aktionen: aktionenText(e, { loeschAusnahme: ausnahmen.length > 0 }),
    kanal: kanal?.kanal ?? null,
    kanalText: kanal?.kanal === "instantly" ? "Antwort im Instantly-Thread" : kanal?.kanal === "postfach" ? "Über Ihr Postfach" : "",
    beantwortet: beantwortet ? datumDe(beantwortet) : null,
  };
}

export type SendenErgebnis = { ok: true; hinweis: string } | { ok: false; fehler: string };

/**
 * „Senden und erledigen“: Antwort senden, dann die Aktionen je Art (Kopf der Datei). Der Text kommt aus dem Fenster
 * (bearbeitbar); die Art bestimmt der Server neu aus der gespeicherten Antwort.
 */
export async function antwortVorschlagSenden(
  input: { emailId: string; betreff: string; text: string },
  session: { userId: string; email: string },
  now = new Date(),
): Promise<SendenErgebnis> {
  const m = await ladeMail(input.emailId);
  if (!m || m.direction !== "IN") return { ok: false, fehler: "Antwort nicht gefunden." };
  const c = await prisma.salesContact.findUnique({ where: { id: m.contactId }, select: { email: true, stage: true, customerStage: true, art17GeloeschtAt: true } });
  if (!c || c.art17GeloeschtAt) return { ok: false, fehler: "Der Kontakt wurde auf Verlangen gelöscht." };
  const e = antwortEinordnen(m);
  if (!sendbareArt(e.art)) return { ok: false, fehler: e.art === "abmahnung" ? "Bei einer Abmahnung nicht selbst antworten." : "Auf eine automatische Antwort wird nicht geantwortet." };
  const schon = await beantwortetAm(m);
  if (schon) return { ok: false, fehler: `Schon beantwortet am ${datumDe(schon)}.` };
  const text = ohneGedankenstriche(String(input.text ?? "").replace(/\r/g, "").trim());
  const betreff = ohneGedankenstriche(String(input.betreff ?? "").trim()).slice(0, 200) || "Ihre Anfrage";
  if (!text) return { ok: false, fehler: "Der Text ist leer." };
  if (!checkLimit(CRM_MAIL_LIMIT, session.userId).ok) return { ok: false, fehler: "Zu viele E-Mails in kurzer Zeit. Bitte später noch einmal versuchen." };

  // 1. Senden
  const weg = await kanalVon(m, session.userId);
  if (!weg) return { ok: false, fehler: "Kein Instantly-Thread und kein Postfach verbunden. Text kopieren und im Postfach antworten." };
  let gesendet: { instantlyId: string | null; threadId: string | null; von: string | null };
  if (weg.kanal === "instantly") {
    const { replyInThread } = await import("@/lib/vertrieb/instantly");
    const { textToHtml } = await import("@/lib/vertrieb/followup");
    try {
      const r = await replyInThread({ eaccount: weg.eaccount!, replyToUuid: weg.replyToUuid!, subject: betreff, html: `<div>${textToHtml(text)}</div>`, text });
      gesendet = { instantlyId: r.id, threadId: r.threadId ?? weg.threadId ?? null, von: weg.eaccount! };
    } catch (err) {
      reportError(err, "antwortvorschlag-senden");
      return { ok: false, fehler: "Instantly hat die Antwort nicht angenommen. Bitte später noch einmal versuchen oder im Postfach antworten." };
    }
  } else {
    const an = (m.fromEmail ?? c.email ?? "").trim();
    if (!an.includes("@") || an.endsWith(".invalid")) return { ok: false, fehler: "Keine Adresse zum Antworten gefunden." };
    const { sendViaCrmPostfach } = await import("@/lib/vertrieb/crm-postfach");
    const r = await sendViaCrmPostfach(session.userId, { to: an, subject: betreff, text });
    if (!r.ok) return { ok: false, fehler: r.error };
    gesendet = { instantlyId: null, threadId: null, von: r.from };
  }

  // 2. Speichern (bei einer Löschung danach fällt das mit weg; das Nachweisprotokoll bleibt)
  const rechtlich = !!e.rechtsArt;
  try {
    await prisma.salesEmail.create({
      data: {
        contactId: m.contactId,
        campaign: rechtlich ? "Datenschutz" : VORSCHLAG_KAMPAGNE,
        direction: "OUT",
        subject: betreff,
        text,
        fromEmail: gesendet.von,
        eaccount: weg.kanal === "instantly" ? gesendet.von : null,
        threadId: gesendet.threadId,
        instantlyId: gesendet.instantlyId,
        sentAt: now,
      },
    });
    await prisma.salesActivity.create({
      data: {
        contactId: m.contactId,
        type: "EMAIL",
        outcome: rechtlich ? "Datenschutz-Antwort gesendet" : `Antwort gesendet (${weg.kanal === "instantly" ? "Instantly" : "Postfach"})`,
        note: `${betreff}\n\n${text}`,
        occurredAt: now,
      },
    });
    await prisma.salesContact.update({ where: { id: m.contactId }, data: { lastContactAt: now } });
  } catch (err) {
    reportError(err, "antwortvorschlag-speichern");
  }

  // 3. und 4. Aktionen (die Mail ist raus: Fehler melden, aber nicht als „nicht gesendet“ zurückgeben)
  let ergebnis = "";
  try {
    ergebnis = await aktionen(m, e, c, session, now);
  } catch (err) {
    reportError(err, "antwortvorschlag-aktionen");
    return { ok: true, hinweis: "Gesendet. Die Aktionen danach sind nicht vollständig gelaufen, bitte Kontakt prüfen." };
  }
  await audit("vertrieb.antwortvorschlag", { entity: "SalesContact", entityId: m.contactId, details: { art: e.art, rechtsArt: e.rechtsArt, kanal: weg.kanal, ergebnis } });
  return { ok: true, hinweis: `Gesendet.${ergebnis ? ` ${ergebnis}` : ""}` };
}

/** Vorlage im Nachweisprotokoll („antwort“) je Art. */
function protokollVorlage(e: Einordnung, geloescht: boolean): VorlagenArt {
  if (e.rechtsArt === "auskunft") return "auskunft";
  if (e.rechtsArt === "loeschung" && geloescht) return "loeschung";
  return "widerspruch";
}

async function aktionen(
  m: Mail,
  e: Einordnung,
  c: { stage: string; customerStage: string | null },
  session: { userId: string; email: string },
  now: Date,
): Promise<string> {
  const contactId = m.contactId;
  if (SPERR_ARTEN.includes(e.art)) {
    const ausnahmen = await loeschAusnahmen(contactId, e);
    const loeschen = e.loeschen && !ausnahmen.length;
    // Fall „Datenschutz und Recht“ (idempotent je Eingang) und Antwortdatum im Nachweisprotokoll
    if (e.rechtsArt) {
      const { rechtsFallAnlegen, antwortProtokollieren } = await import("@/lib/vertrieb/datenschutz-recht-server");
      const fall = await rechtsFallAnlegen(contactId, { art: e.rechtsArt, eingang: m.sentAt, quelle: "antwort", emailId: m.id, instantlyEmailId: m.instantlyId, postfach: m.eaccount, now });
      if (fall.fallId) await antwortProtokollieren(fall.fallId, { at: now, wer: session.email, detail: protokollVorlage(e, loeschen) });
    }
    // „Nie kontaktieren“ samt Instantly (Blocklist, Stopp in allen Kampagnen) und Follow-up-Stopp; idempotent
    const { nieKontaktierenSetzen } = await import("@/lib/vertrieb/nie-kontaktieren-server");
    await nieKontaktierenSetzen(contactId, e.rechtsArt ? "widerspruch" : "austragen", { at: m.sentAt, quelle: "Antwortvorschlag gesendet", now });
    await import("@/lib/vertrieb/followup").then((f) => f.stopFollowup(contactId, "Antwortvorschlag gesendet")).catch((err) => reportError(err, "followup-stop"));
    // Offene Aufgaben erledigen (außer „Löschverlangen prüfen“ bei einer Ausnahme und Abmahnungen)
    await prisma.salesTask.updateMany({
      where: { contactId, doneAt: null, NOT: [{ title: { startsWith: LOESCH_PRUEFEN_AUFGABE } }, { title: { startsWith: RECHT_AUFGABE.abmahnung } }] },
      data: { doneAt: now },
    });
    // Verloren mit Grund (nicht bei Kunden)
    if (c.stage !== "GEWONNEN" && !c.customerStage && c.stage !== "VERLOREN") {
      await prisma.salesContact.update({ where: { id: contactId }, data: { stage: "VERLOREN", lossReason: e.art === "kein_interesse" ? "KEIN_INTERESSE" : "SONSTIGES" } });
      await prisma.salesActivity.create({ data: { contactId, type: "STATUS", outcome: "Verloren", note: `${VORSCHLAG_LABEL[e.art]} (Antwortvorschlag gesendet)`, occurredAt: now } });
    }
    // Löschung zuletzt (nach dem Senden und allen Einträgen)
    if (loeschen) {
      const { vertriebArt17Loeschen } = await import("@/lib/vertrieb/art17");
      const r = await vertriebArt17Loeschen(contactId, { quelle: "antwort", eingang: m.sentAt, auskunftOffen: false, grund: "widerspruch", wer: session.email, now });
      if (r.status === "geloescht") return `Kontakt gesperrt und alle Daten gelöscht (Art. 17)${r.instantly === "fehler" ? ", Instantly bitte von Hand prüfen (Aufgabe)" : ""}.`;
      return "Kontakt gesperrt, Löschung nicht automatisch möglich (Aufgabe).";
    }
    return ausnahmen.length ? "Kontakt gesperrt, Löschverlangen bitte prüfen (Aufgabe bleibt)." : "Kontakt gesperrt und auf Verloren gesetzt.";
  }

  // Interesse, Frage, Später: Antwort-Aufgaben erledigt
  await prisma.salesTask.updateMany({ where: { contactId, doneAt: null, title: { in: ANTWORT_AUFGABEN } }, data: { doneAt: now } });
  if (e.art === "spaeter") return "Antwort-Aufgabe erledigt.";
  if (e.art === "positiv" && ["NEU", "NICHT_ERREICHT", "WIEDERVORLAGE", "SPAETER"].includes(c.stage)) {
    await prisma.salesContact.update({ where: { id: contactId }, data: { stage: "INTERESSE" } });
  }
  // Nachfassen in 2 Werktagen, außer ein Termin ist schon geplant
  const termin = await prisma.salesMeeting.findFirst({ where: { contactId, status: "GEPLANT", startAt: { gt: now } }, select: { id: true } });
  if (termin) return "Antwort-Aufgabe erledigt.";
  const dueAt = nachfassenAm(now);
  const note = `Antwortvorschlag gesendet am ${datumDe(now)}`;
  const offen = await prisma.salesTask.findFirst({ where: { contactId, doneAt: null, type: "NACHFASSEN" }, select: { id: true } });
  if (offen) await prisma.salesTask.update({ where: { id: offen.id }, data: { title: NACHFASSEN_MAIL, dueAt, note } });
  else await prisma.salesTask.create({ data: { contactId, title: NACHFASSEN_MAIL, type: "NACHFASSEN", dueAt, note } });
  return `Nachfassen am ${datumDe(dueAt)}.`;
}

/**
 * Sicherheitsnetz für „Zuerst erledigen“ (Ole, 24.11.2026): Jede unbeantwortete Antwort mit Datenschutz- bzw. Rechtsbezug
 * der letzten 60 Tage hat eine Rechtsaufgabe (Stufe „Recht“ in lib/vertrieb/aufgaben-prioritaet.ts). Fehlt sie (z. B.
 * Fehler beim Eingang, Antwort vor dem 19.11.2026 eingeordnet), wird sie angelegt. Eine erledigte Aufgabe zur selben
 * Antwort zählt (keine Wiederauferstehung). Gibt die Zahl der neuen Aufgaben zurück. Wirft nicht.
 */
export async function rechtsAufgabenSicherstellen(now = new Date()): Promise<number> {
  let n = 0;
  try {
    const mails = await prisma.salesEmail.findMany({
      where: { direction: "IN", rechtsArt: { not: null }, sentAt: { gte: new Date(now.getTime() - 60 * 86_400_000) }, contact: { art17GeloeschtAt: null } },
      orderBy: { sentAt: "desc" },
      select: { contactId: true, rechtsArt: true, sentAt: true },
    });
    const jeKontakt = new Map<string, (typeof mails)[number]>();
    for (const m of mails) if (!jeKontakt.has(m.contactId)) jeKontakt.set(m.contactId, m);
    for (const m of jeKontakt.values()) {
      if (!istRechtsArt(m.rechtsArt)) continue;
      if (await beantwortetAm(m)) continue;
      const antwort = await prisma.datenschutzFallEreignis.findFirst({ where: { contactId: m.contactId, ereignis: "antwort", at: { gte: m.sentAt } }, select: { id: true } });
      if (antwort) continue;
      const titel = [RECHT_AUFGABE[m.rechtsArt], LOESCH_PRUEFEN_AUFGABE, AUSKUNFT_VOR_LOESCHUNG_AUFGABE].map((t) => ({ title: { startsWith: t } }));
      const aufgabe = await prisma.salesTask.findFirst({
        where: { contactId: m.contactId, OR: titel, AND: [{ OR: [{ doneAt: null }, { createdAt: { gte: m.sentAt } }] }] },
        select: { id: true },
      });
      if (aufgabe) continue;
      await prisma.salesTask.create({ data: { contactId: m.contactId, title: rechtsAufgabeTitel(m.rechtsArt, m.sentAt), type: "SONSTIGES", dueAt: now, note: rechtsAufgabeNotiz(m.rechtsArt) } });
      n++;
    }
  } catch (err) {
    reportError(err, "rechtsaufgaben-sicherstellen");
  }
  return n;
}
