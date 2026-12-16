// Versand nach „Nicht erreicht“ im Vertriebs-CRM (Ole, 22.11.2026): E-Mail (Angebots-Mailweg, Antwort an Ole) und
// WhatsApp von der Support-Nummer, beide mit persönlichem Buchungslink. Regeln und Texte: lib/vertrieb/nicht-erreicht.ts.
// Lage erkennen (Ole, 24.11.2026): Text passend zum Verlauf (Video geschickt, Angebot offen, Termin verpasst …) aus
// lib/vertrieb/lage.ts; nur bei „allgemein“ gilt der bisherige Text samt Test „Nicht erreicht“. WhatsApp: im offenen
// 24-Stunden-Fenster der Text zur Lage als Freitext, sonst die freigegebene Vorlage (nicht bei geplantem Termin).

import { prisma } from "@/lib/prisma";
import { sendCustomerMail } from "@/lib/email";
import { reportError } from "@/lib/monitoring";
import { anredeZeileMail as anredeZeile } from "@/lib/ansprache";
import { vermittlerDuAus } from "@/lib/vermittler-ansprache";
import { sendeVorlageAnKontakt, vorlagenAnrede, vorlagenParams } from "@/lib/angebot-zahlungserinnerung-server";
import { whatsappHindernis } from "@/lib/vertrieb/geplante-nachrichten";
import { normalizePhone } from "@/lib/whatsapp/phone";
import { renderTemplate } from "@/lib/whatsapp/templates";
import { kontaktGesperrt } from "@/lib/vertrieb/sperrliste";
import { whatsappErlaubtStand } from "@/lib/vertrieb/bonus-erinnerung-server";
import { SUPPORT_CUSTOMER_ID } from "@/lib/whatsapp/support-inbox";
import {
  NE_AB_TEST,
  NE_FENSTER_STUNDEN,
  NE_GEWINNER,
  NE_MAIL_AKTIVITAET,
  NE_MIN_JE_FASSUNG,
  NE_TEMPLATE_NAME,
  NE_TEMPLATE_NAME_B,
  NE_WA_AKTIVITAET,
  istWarm,
  neBearbeitet,
  neBearbeitetAusNotiz,
  neFassung,
  neFassungAusNotiz,
  neFassungVermerk,
  neMailAusText,
  neMailText,
  neVorlage,
  nichtErreichtAbStand,
  nichtErreichtMail,
  nichtErreichtStopp,
  type NeAbStand,
  type NeEinheit,
  type NeFassung,
} from "@/lib/vertrieb/nicht-erreicht";
import {
  LAGE_AB_TEST,
  LAGE_GEWINNER,
  lageAusNotiz,
  lageErlaubtTerminVorlage,
  lageText,
  lageVermerk,
  lageWhatsApp,
  lageZuteilung,
  type Lage,
  type LageArt,
  type LageFassung,
} from "@/lib/vertrieb/lage";
import { lageVon } from "@/lib/vertrieb/lage-server";
import { decryptSecret } from "@/lib/encryption";

export type NichtErreichtErgebnis = { mail: "sent" | string; whatsapp: "sent" | string } | { stopp: string };

/** Bearbeitbarer Mailentwurf: Betreff und Text (Anrede und Absätze, getrennt durch Leerzeilen; Knopf darunter fest). */
export type NeMailEntwurf = { betreff: string; text: string };

/**
 * Was nach „Nicht erreicht“ rausginge (Vorschau im Fenster „Eintragen“, Ole 23.11.2026): je Kanal Text oder Grund,
 * jeweils in Sie- und Du-Form (Umschalter im Fenster, Standard duStandard).
 */
export type NichtErreichtVorschau =
  | { stopp: string; hinweis: string }
  | {
      fassung: NeFassung;
      /** Erkannte Lage (Hinweis „Erkannt: …“ im Fenster); fassung = Fassung des Tests „Nachfassen je Lage“, null bei „allgemein“ */
      lage: { art: LageArt; hinweis: string; fassung: LageFassung | null };
      /** Wie der Kontakt sonst angesprochen wird (Kunde: vermittlerDu, sonst letztes Angebot: mailDu), sonst Sie */
      duStandard: boolean;
      mail: { an: string; sie: NeMailEntwurf; du: NeMailEntwurf; knopf: string | null } | null;
      /** Warum keine Mail (z. B. keine Adresse) */
      mailGrund: string | null;
      /**
       * WhatsApp (nicht änderbar): Vorlage (du = null, solange die Du-Vorlage bei Meta nicht freigegeben ist, dann Sie)
       * oder Freitext zur Lage im offenen 24-Stunden-Fenster (freitext = true)
       */
      whatsapp: { an: string; sie: string; du: string | null; freitext: boolean } | null;
      /** Warum keine WhatsApp (Festnetz, Vorlage nicht freigegeben …) */
      waGrund: string | null;
    };

const WA_GRUND: Record<string, string> = {
  festnetz: "WhatsApp nicht möglich (Festnetz)",
  no_phone: "WhatsApp nicht möglich (keine Nummer)",
  no_template: "WhatsApp wartet auf Freigabe der Vorlage bei Meta",
  no_account: "WhatsApp nicht verbunden",
  opted_out: "WhatsApp abgemeldet",
  kein_buchungslink: "WhatsApp braucht einen Buchungslink",
  termin_geplant: "WhatsApp-Vorlage passt nicht, der Termin ist schon geplant",
  failed: "WhatsApp fehlgeschlagen",
};

type Plan =
  | { stopp: string }
  | {
      fassung: NeFassung;
      duStandard: boolean;
      buchungslink: string | null;
      kontakt: { email: string | null; name: string; salutation: string | null; firstName: string | null; lastName: string | null; phone: string | null };
      nutzbar: (name: string, version: 1 | 2) => boolean;
      lage: Lage;
      /** Text zur Lage statt des allgemeinen Textes (Lage nicht „allgemein“) */
      zurLage: boolean;
      lageFassung: LageFassung;
      /** Mobilnummer (normalisiert) und Stand des Support-Chats */
      phone: string | null;
      chat: { fensterOffen: boolean; optedOut: boolean };
    };

/** Regeln prüfen und Fassung, Buchungslink, Vorlagen bestimmen (gemeinsam für Vorschau und Versand). */
async function plane(contactId: string, now: Date): Promise<Plan> {
  const c = await prisma.salesContact.findUnique({
    where: { id: contactId },
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      salutation: true,
      firstName: true,
      lastName: true,
      customerSource: true,
      art17GeloeschtAt: true,
      customer: { select: { vermittlerDu: true } },
    },
  });
  if (!c) return { stopp: "kein Kontakt" };
  const [gesperrt, inbound, termin, angebot, mailIn, waIn, waErlaubt, letzte] = await Promise.all([
    kontaktGesperrt(contactId),
    prisma.salesInboundLead.findFirst({ where: { contactId }, select: { id: true } }),
    prisma.salesMeeting.findFirst({ where: { contactId }, select: { id: true } }),
    prisma.offer.findFirst({ where: { salesContactId: contactId, isTest: false }, orderBy: { createdAt: "desc" }, select: { id: true, mailDu: true } }),
    prisma.salesEmail.findFirst({ where: { contactId, direction: "IN", isAutoReply: false }, select: { id: true } }),
    prisma.message.findFirst({ where: { direction: "inbound", conversation: { customerId: SUPPORT_CUSTOMER_ID, salesContactId: contactId } }, select: { id: true } }),
    whatsappErlaubtStand(contactId),
    prisma.salesActivity.findFirst({
      where: { contactId, outcome: { in: [NE_MAIL_AKTIVITAET, NE_WA_AKTIVITAET] } },
      orderBy: { occurredAt: "desc" },
      select: { occurredAt: true },
    }),
  ]);
  const warm = istWarm({ inbound: !!inbound, termin: !!termin, angebot: !!angebot, antwort: !!mailIn || !!waIn, whatsappErlaubt: waErlaubt.erlaubt, source: c.customerSource });
  const stopp = nichtErreichtStopp({ gesperrt: gesperrt || !!c.art17GeloeschtAt, warm, letzteNachricht: letzte?.occurredAt ?? null }, now);
  if (stopp) return { stopp };

  const { loadFollowupSettings } = await import("@/lib/vertrieb/followup");
  const { publicSalesBookingUrl, vertriebsLinkFuerKontakt } = await import("@/lib/vertrieb/buchung");
  // Eingestellter Buchungslink (Follow-up-Einstellungen), sonst unsere Buchungsseite; persönlich, wenn online buchbar
  const eingestellt = (await loadFollowupSettings()).bookingUrl?.trim() || publicSalesBookingUrl();
  const buchungslink = await vertriebsLinkFuerKontakt(eingestellt, contactId).catch(() => eingestellt);

  // A/B-Test: Fassung fest je Kontakt, Rückfall auf A, solange nur Vorlage A freigegeben ist (lib/vertrieb/nicht-erreicht.ts)
  const { supportVorlagenNutzbar } = await import("@/lib/vertrieb/termin-whatsapp");
  const nutzbar = await supportVorlagenNutzbar().catch(() => () => false);
  const fassung: NeFassung = neFassung(contactId, { a: nutzbar(NE_TEMPLATE_NAME, 2), b: nutzbar(NE_TEMPLATE_NAME_B, 2) });
  const duStandard = vermittlerDuAus({ kunde: c.customer?.vermittlerDu, angebot: angebot?.mailDu });

  // Lage aus dem Verlauf (lib/vertrieb/lage.ts) und Support-Chat (24-Stunden-Fenster, Abmeldung)
  const lage = await lageVon(contactId, now);
  const phone = c.phone ? normalizePhone(c.phone) : null;
  const conv = phone
    ? await prisma.conversation.findUnique({ where: { customerId_contactPhone: { customerId: SUPPORT_CUSTOMER_ID, contactPhone: phone } }, select: { optedOutAt: true, windowExpiresAt: true } })
    : null;
  return {
    fassung,
    duStandard,
    buchungslink,
    kontakt: c,
    nutzbar,
    lage,
    zurLage: lage.art !== "allgemein",
    lageFassung: lageZuteilung(contactId),
    phone,
    chat: { fensterOffen: !!conv?.windowExpiresAt && conv.windowExpiresAt.getTime() > now.getTime(), optedOut: !!conv?.optedOutAt },
  };
}

type Geplant = Exclude<Plan, { stopp: string }>;

/** Vermerk im Verlauf: Text zur Lage mit „Lage …, Lagefassung A“, sonst „Fassung A“ (Test „Nicht erreicht“). */
function vermerk(p: Geplant, o: { du?: boolean; bearbeitet?: boolean }): string {
  return p.zurLage ? lageVermerk(p.lage.art, p.lageFassung, o) : neFassungVermerk(p.fassung, o);
}

/** WhatsApp-Freitext zur Lage (nur im offenen 24-Stunden-Fenster). */
function waFreitext(p: Geplant, du: boolean): string | null {
  const k = p.kontakt;
  return lageWhatsApp(p.lage, { du, anlass: "nicht_erreicht", buchungslink: p.buchungslink, fassung: p.lageFassung, anrede: vorlagenAnrede(k, du, kontaktName(k)) });
}

/** Wie geht die WhatsApp raus: Freitext zur Lage (Fenster offen), Vorlage oder gar nicht (Grund). */
function waWeg(p: Geplant): "freitext" | "vorlage" | { grund: string } {
  if (p.zurLage && p.chat.fensterOffen) return "freitext";
  if (!lageErlaubtTerminVorlage(p.lage)) return { grund: "termin_geplant" };
  if (!p.buchungslink) return { grund: "kein_buchungslink" };
  return "vorlage";
}

const mailMoeglich = (email: string | null) => !!email && !email.endsWith("@kontakt.invalid");
const kontaktName = (k: { firstName: string | null; lastName: string | null; name: string }) => [k.firstName, k.lastName].filter(Boolean).join(" ") || k.name;

type Kontakt = { salutation: string | null; firstName: string | null; lastName: string | null };
/** Mail-Vorschlag für Lage, Fassung und Form: Teile für den Versand und der bearbeitbare Entwurf. */
function mailVorschlag(k: Kontakt, p: Pick<Geplant, "buchungslink" | "fassung" | "lage" | "lageFassung">, du: boolean) {
  const t =
    lageText(p.lage, { du, anlass: "nicht_erreicht", buchungslink: p.buchungslink, fassung: p.lageFassung }) ??
    nichtErreichtMail({ buchungslink: p.buchungslink, fassung: p.fassung, du });
  const greeting = anredeZeile(du ? "du" : "sie", { salutation: k.salutation, firstName: k.firstName, lastName: k.lastName, fullName: null });
  const entwurf: NeMailEntwurf = { betreff: t.subject, text: neMailText(greeting, t.paragraphs) };
  return { ...t, greeting, entwurf };
}

/** Vorschau für das Fenster „Eintragen“: genau die Texte, die beim Speichern rausgingen. Wirft nicht. */
export async function nichtErreichtVorschau(contactId: string, now = new Date()): Promise<NichtErreichtVorschau> {
  try {
    const p = await plane(contactId, now);
    if ("stopp" in p) return { stopp: p.stopp, hinweis: ergebnisText(p) ?? "Keine Nachricht." };
    const k = p.kontakt;
    let mail: Extract<NichtErreichtVorschau, { fassung: NeFassung }>["mail"] = null;
    if (mailMoeglich(k.email)) {
      const sie = mailVorschlag(k, p, false);
      mail = { an: k.email!, sie: sie.entwurf, du: mailVorschlag(k, p, true).entwurf, knopf: sie.button?.label ?? null };
    }
    // WhatsApp: dieselben Hürden wie sendeVorlageAnKontakt (Freitext: ohne Vorlage)
    const weg = waWeg(p);
    let waGrund: string | null = typeof weg === "object" ? weg.grund : null;
    let whatsapp: Extract<NichtErreichtVorschau, { fassung: NeFassung }>["whatsapp"] = null;
    const phone = p.phone;
    if (!waGrund) {
      const { istFestnetz } = await import("@/lib/telefon-typ");
      const acc = await prisma.whatsAppAccount.findUnique({ where: { customerId: SUPPORT_CUSTOMER_ID }, select: { status: true, apiKeyEnc: true } });
      const v = neVorlage(p.fassung, false);
      waGrund = whatsappHindernis({
        phone,
        festnetz: phone ? await istFestnetz(phone) : false,
        kontoVerbunden: acc?.status === "connected" && !!acc.apiKeyEnc,
        vorlage: weg === "freitext" || p.nutzbar(v.name, 2),
        optedOut: p.chat.optedOut,
      });
      if (!waGrund && phone && weg === "freitext") {
        const sie = waFreitext(p, false);
        if (sie) whatsapp = { an: `+${phone}`, sie, du: waFreitext(p, true), freitext: true };
      } else if (!waGrund && phone) {
        const text = (vorlage: { body: string }, du: boolean) =>
          renderTemplate(vorlage.body, vorlagenParams((anrede) => [anrede, p.buchungslink!], vorlagenAnrede(k, du, kontaktName(k))));
        const vDu = neVorlage(p.fassung, true);
        whatsapp = { an: `+${phone}`, sie: text(v, false), du: p.nutzbar(vDu.name, 2) ? text(vDu, true) : null, freitext: false };
      }
    }
    return {
      fassung: p.fassung,
      lage: { art: p.lage.art, hinweis: p.lage.hinweis, fassung: p.zurLage ? p.lageFassung : null },
      duStandard: p.duStandard,
      mail,
      mailGrund: mail ? null : "Keine E-Mail-Adresse",
      whatsapp,
      waGrund: waGrund ? (WA_GRUND[waGrund] ?? waGrund) : null,
    };
  } catch (err) {
    reportError(err, "nicht-erreicht-vorschau", { contact: contactId });
    return { stopp: "Fehler", hinweis: "Vorschau gerade nicht möglich." };
  }
}

/** Eingaben aus dem Fenster: Du/Sie (fehlt = Standard des Kontakts) und der bearbeitete Mailtext (fehlt = Vorschlag). */
export type NichtErreichtEingabe = { du?: boolean; betreff?: string | null; text?: string | null };

/**
 * Nach dem Ergebnis „Nicht erreicht“ (Anruf): Mail und WhatsApp senden, wenn die Regeln es erlauben und sie im Fenster
 * angehakt sind (wahl, Standard beide). Bearbeiteter Mailtext geht so raus, der Knopf mit dem Buchungslink bleibt
 * darunter; die Sendung wird als „bearbeitet“ vermerkt und zählt nicht im A/B-Test. Wirft nicht.
 */
export async function nachNichtErreicht(
  contactId: string,
  now = new Date(),
  wahl: { mail: boolean; whatsapp: boolean } = { mail: true, whatsapp: true },
  eingabe: NichtErreichtEingabe = {},
): Promise<NichtErreichtErgebnis> {
  try {
    if (!wahl.mail && !wahl.whatsapp) return { stopp: "abgewählt" };
    const p = await plane(contactId, now);
    if ("stopp" in p) return p;
    const { fassung, buchungslink, kontakt: c, nutzbar } = p;
    const du = eingabe.du ?? p.duStandard;

    // E-Mail
    let mail = wahl.mail ? "keine_adresse" : "abgewaehlt";
    let bearbeitet = false;
    if (wahl.mail && mailMoeglich(c.email)) {
      const v = mailVorschlag(c, p, du);
      bearbeitet = neBearbeitet(v.entwurf, eingabe);
      const subject = (bearbeitet && eingabe.betreff?.trim()) || v.subject;
      const eigen = bearbeitet && eingabe.text?.trim() ? neMailAusText(eingabe.text) : null;
      const r = await sendCustomerMail({
        to: c.email!,
        subject,
        greeting: eigen ? eigen.greeting : v.greeting,
        paragraphs: eigen ? eigen.paragraphs : v.paragraphs,
        ...(v.button ? { button: v.button } : {}),
      });
      mail = r.ok ? "sent" : "failed";
      await prisma.salesActivity.create({
        data: {
          contactId,
          type: "EMAIL",
          outcome: r.ok ? NE_MAIL_AKTIVITAET : "Nicht erreicht: E-Mail fehlgeschlagen",
          note: r.ok ? `An ${c.email}, Betreff: ${subject}, ${vermerk(p, { du, bearbeitet })}` : r.error,
        },
      });
    }

    // WhatsApp: Freitext zur Lage im offenen 24-Stunden-Fenster; sonst Vorlage, nur mit Buchungslink (Pflichtfeld der
    // Vorlage), Mobilnummer und freigegebener Vorlage, nicht bei geplantem Termin (die Vorlage bietet einen Termin an)
    let whatsapp = "abgewaehlt";
    const weg = waWeg(p);
    if (wahl.whatsapp && typeof weg === "object") whatsapp = weg.grund;
    else if (wahl.whatsapp && weg === "freitext") {
      const text = waFreitext(p, du);
      whatsapp = text
        ? await sendeWaFreitext({ contactId, phone: p.phone, text, anrede: vorlagenAnrede(c, du, kontaktName(c)), note: `Freitext (24-Stunden-Fenster), ${vermerk(p, { du, bearbeitet })}`, now })
        : "failed";
    } else if (wahl.whatsapp && buchungslink) {
      // Du-Vorlage, wenn gewählt und freigegeben; sonst die Sie-Vorlage derselben Fassung (Hinweis im Fenster).
      // Ein bearbeiteter Mailtext markiert auch die WhatsApp, weil die Einheit des Tests der Kontakt ist.
      const waDu = du && nutzbar(neVorlage(fassung, true).name, 2);
      const v = neVorlage(fassung, waDu);
      whatsapp = await sendeVorlageAnKontakt({
        salesContactId: contactId,
        contactName: kontaktName(c),
        du: waDu,
        vorlage: async () => (nutzbar(v.name, 2) ? v : null),
        params: (anrede) => [anrede, buchungslink],
        activity: NE_WA_AKTIVITAET,
        activityNote: `Vorlage ${v.name}, ${vermerk(p, { du: waDu, bearbeitet })}`,
        logRef: { dealId: null, salesContactId: contactId },
        errorLabel: "nicht-erreicht-whatsapp",
        now,
      });
    }
    return { mail, whatsapp };
  } catch (err) {
    reportError(err, "nicht-erreicht", { contact: contactId });
    return { stopp: "Fehler" };
  }
}

/**
 * WhatsApp-Freitext über die Support-Nummer an einen Vertriebskontakt (nur im offenen 24-Stunden-Fenster, hier noch
 * einmal geprüft): Mobilnummer, verbundenes Konto, keine Abmeldung. Legt die Nachricht im Support-Chat ab und vermerkt
 * sie im Verlauf. Wirft nie; Ergebnis „sent“ oder der Grund.
 */
async function sendeWaFreitext(o: { contactId: string; phone: string | null; text: string; anrede: string; note: string; now: Date }): Promise<string> {
  try {
    if (!o.phone) return "no_phone";
    const { istFestnetz } = await import("@/lib/telefon-typ");
    if (await istFestnetz(o.phone)) return "festnetz";
    const acc = await prisma.whatsAppAccount.findUnique({ where: { customerId: SUPPORT_CUSTOMER_ID }, select: { id: true, status: true, apiKeyEnc: true } });
    if (acc?.status !== "connected" || !acc.apiKeyEnc) return "no_account";
    const prior = await prisma.conversation.findUnique({ where: { customerId_contactPhone: { customerId: SUPPORT_CUSTOMER_ID, contactPhone: o.phone } }, select: { optedOutAt: true, windowExpiresAt: true } });
    if (prior?.optedOutAt) return "opted_out";
    if (!prior?.windowExpiresAt || prior.windowExpiresAt.getTime() <= o.now.getTime()) return "no_template";
    const { ohneGedankenstriche } = await import("@/lib/gedankenstriche");
    const text = ohneGedankenstriche(o.text);
    const { sendText } = await import("@/lib/whatsapp/dialog360");
    const r = await sendText(decryptSecret(acc.apiKeyEnc), o.phone, text);
    const conv = await prisma.conversation.upsert({
      where: { customerId_contactPhone: { customerId: SUPPORT_CUSTOMER_ID, contactPhone: o.phone } },
      create: {
        customerId: SUPPORT_CUSTOMER_ID,
        whatsAppAccountId: acc.id,
        contactPhone: o.phone,
        contactName: o.anrede,
        botActive: false,
        status: "open",
        lastMessageAt: o.now,
        salesContactId: o.contactId,
        contactMatchedAt: o.now,
      },
      update: { lastMessageAt: o.now },
      select: { id: true },
    });
    await prisma.message.create({ data: { conversationId: conv.id, direction: "outbound", kind: "text", body: text, waMessageId: r.messageId, status: "sent", sentBy: "system" } });
    await prisma.salesActivity.create({ data: { contactId: o.contactId, type: "NOTIZ", outcome: NE_WA_AKTIVITAET, note: o.note } });
    return "sent";
  } catch (err) {
    reportError(err, "nicht-erreicht-whatsapp-freitext", { contact: o.contactId });
    return "failed";
  }
}

type ErsteSendung = { fassung: NeFassung; gesendet: Date; bearbeitet: boolean };

/**
 * Erste vermerkte „Nicht erreicht“-Sendung je Kontakt, getrennt nach Test: allgemeiner Text („Fassung A“, Test
 * „Nicht erreicht“) bzw. Text zur Lage („Lage …, Lagefassung A“, Test „Nachfassen je Lage“). Ein Kontakt zählt nur in
 * dem Test seiner ersten Sendung (Einträge vor dem Teststart haben keinen Vermerk und zählen nicht).
 */
async function ersteSendungen(): Promise<{ ne: Map<string, ErsteSendung>; lage: Map<string, ErsteSendung & { art: LageArt }> }> {
  const akt = await prisma.salesActivity.findMany({
    // „assung “ trifft „Fassung A“ und „Lagefassung A“ (contains unterscheidet Groß- und Kleinschreibung)
    where: { outcome: { in: [NE_MAIL_AKTIVITAET, NE_WA_AKTIVITAET] }, note: { contains: "assung " } },
    orderBy: { occurredAt: "asc" },
    select: { contactId: true, occurredAt: true, note: true },
  });
  const ne = new Map<string, ErsteSendung>();
  const lage = new Map<string, ErsteSendung & { art: LageArt }>();
  for (const x of akt) {
    if (ne.has(x.contactId) || lage.has(x.contactId)) continue;
    const l = lageAusNotiz(x.note);
    if (l) {
      lage.set(x.contactId, { fassung: l.fassung, gesendet: x.occurredAt, bearbeitet: l.bearbeitet, art: l.art });
      continue;
    }
    const f = neFassungAusNotiz(x.note);
    // Bearbeitete Sendungen (Mailtext im Fenster geändert) zählen nicht: der Kontakt fällt ganz aus dem Test
    if (f) ne.set(x.contactId, { fassung: f, gesendet: x.occurredAt, bearbeitet: neBearbeitetAusNotiz(x.note) });
  }
  return { ne, lage };
}

/** Antworten (Mail IN ohne Abwesenheitsnotiz, WhatsApp eingehend im Support-Chat) und gebuchte Termine je Kontakt. */
async function zuEinheiten(erste: Map<string, ErsteSendung>, now: Date): Promise<NeEinheit[]> {
  const ids = [...erste.keys()];
  const ab = new Date(Math.min(now.getTime(), ...[...erste.values()].map((e) => e.gesendet.getTime())));
  const [mails, wa, termine] = ids.length
    ? await Promise.all([
        prisma.salesEmail.findMany({ where: { contactId: { in: ids }, direction: "IN", isAutoReply: false, sentAt: { gte: ab } }, select: { contactId: true, sentAt: true } }),
        prisma.message.findMany({
          where: { direction: "inbound", createdAt: { gte: ab }, conversation: { customerId: SUPPORT_CUSTOMER_ID, salesContactId: { in: ids } } },
          select: { createdAt: true, conversation: { select: { salesContactId: true } } },
        }),
        prisma.salesMeeting.findMany({ where: { contactId: { in: ids }, createdAt: { gte: ab } }, select: { contactId: true, createdAt: true } }),
      ])
    : [[], [], []];
  return ids.map((id) => {
    const e = erste.get(id)!;
    return {
      fassung: e.fassung,
      gesendet: e.gesendet,
      bearbeitet: e.bearbeitet,
      antworten: [...mails.filter((m) => m.contactId === id).map((m) => m.sentAt), ...wa.filter((m) => m.conversation.salesContactId === id).map((m) => m.createdAt)],
      termine: termine.filter((t) => t.contactId === id).map((t) => t.createdAt),
    };
  });
}

const pct = (x: number) => Math.round(x * 1000) / 10;

function standText(st: NeAbStand, gewinnerKonstante: string) {
  return {
    fassungA: { kontakte: st.a.n, treffer: st.a.treffer, quoteProzent: pct(st.quoteA), termin: st.a.termin, terminProzent: pct(st.terminQuoteA) },
    fassungB: { kontakte: st.b.n, treffer: st.b.treffer, quoteProzent: pct(st.quoteB), termin: st.b.termin, terminProzent: pct(st.terminQuoteB) },
    nochNicht72h: st.unreif,
    bearbeitetNichtGezaehlt: st.bearbeitet,
    p: Number(st.p.toFixed(4)),
    terminP: Number(st.terminP.toFixed(4)),
    stand:
      st.entscheidung.reason === "entschieden"
        ? `Fassung ${st.entscheidung.winner?.toUpperCase()} liegt klar vorn: Gewinner in ${gewinnerKonstante} eintragen, Lernbuch nachtragen, nächsten Test anlegen`
        : st.entscheidung.reason === "zu_wenig"
          ? `läuft (ab ${NE_MIN_JE_FASSUNG} Kontakten und je 10 Treffern bzw. Nicht-Treffern je Fassung)`
          : "läuft (noch kein klarer Unterschied)",
  };
}

/**
 * Auswertung des A/B-Tests (Diagnose q=vertrieb-nicht-erreicht, nur Zahlen): je Kontakt die erste „Nicht erreicht“-
 * Nachricht mit allgemeinem Text und vermerkter Fassung, dazu Antworten und gebuchte Termine (SalesMeeting.createdAt).
 * Kontakte, deren erste Nachricht ein Text zur Lage war, zählen im Test „Nachfassen je Lage“ (lageAbDiagnose).
 */
export async function nichtErreichtAbDiagnose(now = new Date()) {
  const { ne } = await ersteSendungen();
  const st = nichtErreichtAbStand(await zuEinheiten(ne, now), now);
  return {
    test: NE_AB_TEST,
    regeln: { treffer: `Antwort oder Termin gebucht binnen ${NE_FENSTER_STUNDEN} h`, minJeFassung: NE_MIN_JE_FASSUNG, alpha: 0.01, minTrefferUndNichtTreffer: 10, nur: "Kontakte mit allgemeinem Text (Lage „allgemein“)" },
    gewinnerImCode: NE_GEWINNER,
    datenschutz: "Nur Anzahlen und Quoten je Fassung, keine Kontakt-IDs.",
    ...standText(st, "NE_GEWINNER"),
  };
}

/**
 * Auswertung des Tests „Nachfassen je Lage“ (Diagnose q=vertrieb-nachfassen-lage, nur Zahlen): gleiche Regeln wie
 * „Nicht erreicht“ (Treffer = Antwort oder Termin binnen 72 Stunden, 50 je Fassung, p unter 0,01, je 10 Treffer und
 * Nicht-Treffer), Einheit Kontakt mit erster Nachricht zur Lage. Dazu die Menge je Lage zum Ansehen.
 */
export async function lageAbDiagnose(now = new Date()) {
  const { lage } = await ersteSendungen();
  const st = nichtErreichtAbStand(await zuEinheiten(lage, now), now);
  const jeLage: Record<string, number> = {};
  for (const e of lage.values()) jeLage[e.art] = (jeLage[e.art] ?? 0) + 1;
  return {
    test: LAGE_AB_TEST,
    regeln: { treffer: `Antwort oder Termin gebucht binnen ${NE_FENSTER_STUNDEN} h`, minJeFassung: NE_MIN_JE_FASSUNG, alpha: 0.01, minTrefferUndNichtTreffer: 10 },
    gewinnerImCode: LAGE_GEWINNER,
    datenschutz: "Nur Anzahlen und Quoten je Fassung und Lage, keine Kontakt-IDs.",
    kontakteJeLage: jeLage,
    ...standText(st, "LAGE_GEWINNER"),
  };
}

/** Kurzer Satz fürs Fenster nach dem Speichern bzw. den Verlauf. */
export function ergebnisText(r: NichtErreichtErgebnis): string | null {
  if ("stopp" in r) {
    if (r.stopp === "Kaltkontakt") return "Keine Nachricht: Kaltkontakt ohne Einwilligung.";
    if (r.stopp === "schon gesendet") return "Keine Nachricht: in den letzten 7 Tagen schon gesendet.";
    if (r.stopp === "gesperrt") return "Keine Nachricht: Kontakt gesperrt.";
    return null;
  }
  const teile = [r.mail === "sent" ? "E-Mail" : null, r.whatsapp === "sent" ? "WhatsApp" : null].filter(Boolean);
  const mailGrund = r.mail === "failed" ? "E-Mail fehlgeschlagen" : r.mail === "keine_adresse" ? "keine E-Mail-Adresse" : null;
  const extra = [mailGrund, r.whatsapp !== "sent" ? WA_GRUND[r.whatsapp] : null].filter(Boolean).join(", ");
  const haupt = teile.length ? `${teile.join(" und ")} gesendet.` : "Keine Nachricht gesendet.";
  return extra ? `${haupt} ${extra[0].toUpperCase()}${extra.slice(1)}.` : haupt;
}
