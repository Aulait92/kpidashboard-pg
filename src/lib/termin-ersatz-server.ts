// Ersatzkette für Termin-Nachrichten, Datenbank-Teil (Ole, 19.12.2026, Fall Barg). Regeln und Texte: lib/termin-ersatz.ts.
//
// Aufrufer, wenn WhatsApp nicht ging:
//   - vor dem Versand (Fehler beim Senden): lib/whatsapp/reminders.ts (Bestätigung, Verschiebung, 1 Stunde, 15 Minuten,
//     Vortag) und lib/showup-server.ts („wartet im Videoraum“),
//   - nach dem Versand (Status „failed“ im Webhook): lib/whatsapp/kein-whatsapp.ts handleFailedStatus → ersatzNachZustellfehler.
// Ein Eintrag je Termin, Nachricht und Terminzeit (TerminErsatz, eindeutig): nie doppelt, auch wenn beide Wege auslösen.
// SMS: nur Handynummern, nicht bei Daten-Sperre, Abmeldung der Nummer oder von WhatsApp („STOPP“), nicht für reine
// Pay-per-Lead-Kunden (wie bisher die SMS-Erinnerung, Rechtsgrundlage docs/recht/2026-11-25-sms-terminerinnerung.md).
// Guthaben bei seven.io leer: nur E-Mail, Hinweis an die Admins (Aufgabe auf „Mein Tag“ und Push, einmal je Tag). Wirft nie.

import { prisma } from "@/lib/prisma";
import { reportError } from "@/lib/monitoring";
import {
  ERSATZ_LABEL,
  GRUND_TEXT,
  UEBERSPRUNGEN_KEY,
  ersatzArtVonZweck,
  ersatzPlan,
  ersatzSmsFuerVerlauf,
  ersatzSmsText,
  smsGuthabenLeer,
  type ErsatzArt,
} from "@/lib/termin-ersatz";

export type ErsatzErgebnis =
  | { status: "uebersprungen"; grund: string }
  | { status: "schon" }
  | { status: "erledigt"; mail: string; sms: string; zugestellt: boolean };

/** Hinweis an die Admins, wenn das SMS-Guthaben leer ist (Titel = Entprellung, einmal je 12 Stunden). */
export const GUTHABEN_TITEL = "SMS-Guthaben bei seven.io leer";

type Deps = {
  sendSms?: (to: string, text: string, opts?: { from?: string | null }) => Promise<{ status: "sent" | "blocked" | "no_key" | "failed"; id?: string | null; error?: string | null; code?: string | null }>;
  sendLeadEmail?: (appointmentId: string, kind: "stunde" | "gleich" | "wartet", opts?: { now?: Date }) => Promise<{ sent: boolean; reason?: string }>;
};

/**
 * WhatsApp für diese Termin-Nachricht ging nicht: Ersatz per E-Mail und (am Termintag) SMS. grund: warum WhatsApp nicht
 * ging (lib/termin-ersatz.ts ersatzGrund bzw. „zustellung“), „abgemeldet“ = nur E-Mail.
 */
export async function terminErsatz(appointmentId: string, art: ErsatzArt, opts: { now?: Date; grund?: string | null; deps?: Deps } = {}): Promise<ErsatzErgebnis> {
  const now = opts.now ?? new Date();
  const grund = opts.grund ?? "fehler";
  try {
    const t = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      select: { id: true, customerId: true, leadId: true, conversationId: true, mode: true, startsAt: true, meetUrl: true, ort: true, manageToken: true, status: true, einladungAt: true, erinnerungenUebersprungen: true },
    });
    if (!t) return { status: "uebersprungen", grund: "kein_termin" };
    if (t.status !== "booked") return { status: "uebersprungen", grund: "nicht_gebucht" };
    // „wartet im Videoraum“ kommt nach Beginn, alle anderen vorher
    if (art !== "wartet" && art !== "nicht_erreicht" && t.startsAt.getTime() <= now.getTime()) return { status: "uebersprungen", grund: "vorbei" };
    const key = UEBERSPRUNGEN_KEY[art];
    if (key && t.erinnerungenUebersprungen.includes(key)) return { status: "uebersprungen", grund: "vom_vermittler" };
    const customer = await prisma.customer.findUnique({ where: { id: t.customerId }, select: { leadAddress: true, dormantSince: true, archived: true, dataDeletedAt: true } });
    if (!customer || customer.dormantSince || customer.archived || customer.dataDeletedAt) return { status: "uebersprungen", grund: "kunde" };
    const lead = t.leadId
      ? await prisma.lead.findUnique({ where: { id: t.leadId }, select: { id: true, name: true, phone: true, email: true, erasedAt: true, nachrichtenPausiertAt: true } })
      : null;
    if (lead?.erasedAt) return { status: "uebersprungen", grund: "geloescht" };
    if (lead?.nachrichtenPausiertAt) return { status: "uebersprungen", grund: "pausiert" };
    const conv = t.conversationId
      ? await prisma.conversation.findUnique({ where: { id: t.conversationId }, select: { contactPhone: true, contactName: true, optedOutAt: true } })
      : null;

    // Genau einmal je Termin, Nachricht und Zeit
    let ersatzId: string;
    try {
      ersatzId = (await prisma.terminErsatz.create({ data: { customerId: t.customerId, appointmentId: t.id, leadId: t.leadId, art, startsAt: t.startsAt, grund }, select: { id: true } })).id;
    } catch (err) {
      if ((err as { code?: string }).code === "P2002") return { status: "schon" };
      throw err;
    }

    const plan = ersatzPlan(art, { startsAt: t.startsAt, now });
    const mail = await mailErsatz(t, art, plan.mail, now, opts.deps);
    const sms = plan.sms
      ? await smsErsatz({ t, art, grund, lead, conv, leadAddress: customer.leadAddress, now, deps: opts.deps })
      : { status: "nicht_termintag" as string, id: null as string | null, text: null as string | null, nummer: null as string | null };
    await prisma.terminErsatz
      .update({
        where: { id: ersatzId },
        data: { mailStatus: mail, mailAt: mail === "gesendet" ? now : null, smsStatus: sms.status, smsAt: sms.status === "gesendet" ? now : null, smsId: sms.id },
      })
      .catch(() => null);

    if (lead) {
      const { logLeadHistory } = await import("@/lib/lead-history");
      await logLeadHistory(lead.id, "status", verlaufText(art, grund, mail, sms), { customerId: t.customerId, userId: null }).catch(() => null);
    }
    const zugestellt = mail === "gesendet" || mail === "schon" || mail === "vorhanden" || sms.status === "gesendet";
    return { status: "erledigt", mail, sms: sms.status, zugestellt };
  } catch (err) {
    reportError(err, "termin-ersatz", { appointment: appointmentId, art });
    return { status: "uebersprungen", grund: "fehler" };
  }
}

/** Verlaufszeile beim Lead: Kanal und Status je Ersatz (die E-Mail steht zusätzlich mit Zustellstatus im Verlauf). */
export function verlaufText(art: ErsatzArt, grund: string, mail: string, sms: { status: string; text: string | null; nummer: string | null }): string {
  const kopf = `${ERSATZ_LABEL[art]}: WhatsApp nicht möglich (${GRUND_TEXT[grund] ?? GRUND_TEXT.fehler}).`;
  const teile: string[] = [];
  if (mail === "gesendet") teile.push("per E-Mail gesendet");
  else if (mail === "schon") teile.push("E-Mail war schon raus");
  if (sms.status === "gesendet") teile.push(`per SMS gesendet an ${sms.nummer ?? "die Handynummer"}: ${ersatzSmsFuerVerlauf(sms.text ?? "")}`);
  else if (sms.status === "guthaben") teile.push("SMS nicht möglich (Guthaben leer)");
  if (!teile.length) {
    if (mail === "vorhanden") {
      const g = smsGrund(sms.status);
      return `${kopf} Ersatz ist die E-Mail dazu (siehe Verlauf)${g ? `; ${g}` : ""}.`;
    }
    return `${kopf} Kein Ersatz möglich (${[mailGrund(mail), smsGrund(sms.status)].filter(Boolean).join(", ")}): bitte anrufen.`;
  }
  return `${kopf} Ersatz: ${teile.join("; ")}.`;
}

function mailGrund(m: string): string | null {
  return m === "keine_adresse" ? "keine E-Mail-Adresse" : m === "vorhanden" ? null : m === "fehler" ? "E-Mail fehlgeschlagen" : null;
}
function smsGrund(s: string): string | null {
  const t: Record<string, string> = {
    nicht_termintag: "SMS nur am Termintag",
    keine_handynummer: "keine Handynummer",
    gesperrt: "SMS gesperrt",
    abgemeldet: "von WhatsApp abgemeldet",
    pay_per_lead: "keine SMS",
    aus: "SMS nicht eingerichtet",
    guthaben: "SMS-Guthaben leer",
    fehler: "SMS fehlgeschlagen",
  };
  return t[s] ?? null;
}

type TerminDaten = { id: string; customerId: string; leadId: string | null; einladungAt: Date | null };

async function mailErsatz(t: TerminDaten, art: ErsatzArt, plan: "senden" | "einladung" | "vorhanden" | "keine", now: Date, deps?: Deps): Promise<string> {
  if (plan === "vorhanden") return "vorhanden";
  if (plan === "keine") return "keine";
  try {
    if (plan === "einladung") {
      if (t.einladungAt) return "schon";
      const { einladungSenden } = await import("@/lib/calendar/einladung");
      const r = await einladungSenden(t.id, now);
      return r === "gesendet" ? "gesendet" : r === "schon" ? "schon" : r === "keine_adresse" ? "keine_adresse" : "fehler";
    }
    const send = deps?.sendLeadEmail ?? (await import("@/lib/calendar/lead-email")).sendLeadEmail;
    const r = await send(t.id, art as "stunde" | "gleich" | "wartet", { now });
    return r.sent ? "gesendet" : r.reason === "no_email" ? "keine_adresse" : r.reason === "not_configured" ? "aus" : "fehler";
  } catch (err) {
    reportError(err, "termin-ersatz-mail", { appointment: t.id, art });
    return "fehler";
  }
}

async function smsErsatz(o: {
  t: { id: string; customerId: string; mode: string; startsAt: Date; meetUrl: string | null; ort: string | null; manageToken: string | null };
  art: ErsatzArt;
  grund: string;
  lead: { id: string; name: string | null; phone: string | null; email: string | null } | null;
  conv: { contactPhone: string; contactName: string | null; optedOutAt: Date | null } | null;
  leadAddress: unknown;
  now: Date;
  deps?: Deps;
}): Promise<{ status: string; id: string | null; text: string | null; nummer: string | null }> {
  const leer = (status: string) => ({ status, id: null, text: null, nummer: null });
  const { t, lead, conv } = o;
  try {
    // „STOPP“ bei WhatsApp: keine SMS (nur E-Mail)
    if (o.grund === "abgemeldet" || conv?.optedOutAt) return leer("abgemeldet");
    const { NUR_PPL_WHERE } = await import("@/lib/customer-package");
    if (await prisma.customer.count({ where: { id: t.customerId, ...NUR_PPL_WHERE } })) return leer("pay_per_lead");
    // Nummer aus der Buchung (Chat des Termins), sonst aus dem Formular
    const phone = conv?.contactPhone || lead?.phone || null;
    const { istMobil } = await import("@/lib/telefon-typ");
    if (!phone || !(await istMobil(phone))) return leer("keine_handynummer");
    const { sperreFuer } = await import("@/lib/dsgvo/server");
    if (await sperreFuer(t.customerId, { email: lead?.email ?? null, phone })) return leer("gesperrt");
    const { optOutHash } = await import("@/lib/bestand/links");
    if (await prisma.bestandOptOut.count({ where: { customerId: t.customerId, kind: "phone", hash: optOutHash("phone", phone), scope: "all" } })) return leer("gesperrt");
    const seven = await import("@/lib/sms/seven");
    if (!o.deps?.sendSms && !seven.smsAktiv()) return leer("aus");

    const [{ asAnsprache }, { ansprechpartner }, { vermittlerName }, { manageUrlFor }, { smsAbsenderFuer }] = await Promise.all([
      import("@/lib/ansprache"),
      import("@/lib/lead-anrede"),
      import("@/lib/vermittler-nennung"),
      import("@/lib/public-url"),
      import("@/lib/mail-strecke/texte"),
    ]);
    const an = asAnsprache(o.leadAddress);
    const who = await ansprechpartner({ customerId: t.customerId, leadId: lead?.id ?? null, phone, name: lead?.name ?? conv?.contactName ?? null });
    const person = vermittlerName(an, { name: who.vermittler.name, anrede: who.vermittler.anrede, fallback: who.advisor || who.firm });
    const verwalten = t.manageToken ? manageUrlFor(t.manageToken) : null;
    // Angaben vollständig (Ole, 20.12.2026): Vortag und 1 Stunde nennen das Angebot (wie WhatsApp und E-Mail)
    const angebot =
      o.art === "vortag" || o.art === "stunde"
        ? !!(await import("@/lib/termin-zusage-server")
            .then(async (m) => {
              const z = await prisma.appointment.findUnique({ where: { id: t.id }, select: { id: true, conversationId: true, leadId: true, zugesagtAt: true, preparedAt: true } });
              return z ? m.angebotFuerErinnerung(z, o.now) : null;
            })
            .catch(() => null))
        : false;
    const anrufnummer = o.art === "nicht_erreicht" ? await import("@/lib/termin-strecke-server").then((m) => m.anrufnummerFuer({ customerId: t.customerId, leadId: lead?.id ?? null, calendarKey: null })).catch(() => null) : null;
    const text = ersatzSmsText({
      angebot,
      anrufnummer,
      art: o.art,
      an,
      person,
      startsAt: t.startsAt,
      now: o.now,
      mode: t.mode,
      meetUrl: t.meetUrl,
      ort: t.ort,
      manageUrl: verwalten && /^https?:\/\//.test(verwalten) ? verwalten : null,
    });
    const send = o.deps?.sendSms ?? seven.sendSms;
    const r = await send(phone, text, { from: smsAbsenderFuer(who.vermittler.name ?? who.advisor) });
    const nummer = `+${phone.replace(/\D/g, "").replace(/^00/, "")}`;
    if (r.status === "sent") return { status: "gesendet", id: r.id ?? null, text, nummer };
    if (r.status === "blocked") return leer("blocked");
    if (r.status === "no_key") return leer("aus");
    if (smsGuthabenLeer(r)) {
      await guthabenHinweis(o.now).catch((err) => reportError(err, "sms-guthaben-hinweis"));
      return leer("guthaben");
    }
    reportError(new Error(`Termin-SMS (Ersatz) fehlgeschlagen: ${r.error ?? ""}`), "termin-ersatz-sms", { appointment: t.id });
    return leer("fehler");
  } catch (err) {
    reportError(err, "termin-ersatz-sms", { appointment: t.id });
    return leer("fehler");
  }
}

/** SMS-Guthaben leer: Aufgabe für die Admins („Mein Tag“) und Push, höchstens einmal je 12 Stunden. */
export async function guthabenHinweis(now = new Date()): Promise<"neu" | "schon"> {
  const schon = await prisma.salesTask.findFirst({ where: { title: GUTHABEN_TITEL, doneAt: null, createdAt: { gte: new Date(now.getTime() - 12 * 3600_000) } }, select: { id: true } });
  if (schon) return "schon";
  await prisma.salesTask.create({
    data: {
      contactId: null,
      type: "SONSTIGES",
      title: GUTHABEN_TITEL,
      note: "Termin-SMS (Ersatz für WhatsApp) wurden abgelehnt, weil das Guthaben bei seven.io nicht reicht. Bis zum Aufladen gehen Termin-Nachrichten nur per E-Mail.",
      dueAt: now,
    },
  });
  const { sendToAdmins } = await import("@/lib/push");
  await sendToAdmins({ title: `⚠️ ${GUTHABEN_TITEL}`, body: "Termin-SMS gehen gerade nicht raus. Bitte Guthaben aufladen.", url: "/admin/neu/vertrieb/aufgaben", tag: "sms-guthaben" }).catch(() => {});
  return "neu";
}

/** SMS der Ersatzkette je Kunde seit einem Zeitpunkt (Verbrauch, z. B. für die Abrechnung). */
export async function smsVerbrauch(customerId: string, seit: Date): Promise<number> {
  return prisma.terminErsatz.count({ where: { customerId, smsStatus: "gesendet", smsAt: { gte: seit } } });
}

/**
 * Termin zu einer Nachricht finden (Bestätigung bzw. Verschiebung ohne Termin-ID): gebuchter Termin des Kunden zur
 * Startzeit, vom Lead bzw. über den Chat dieser Nummer.
 */
export async function terminZu(o: { customerId: string; leadId?: string | null; to?: string | null; startsAt: Date; appointmentId?: string | null }): Promise<string | null> {
  if (o.appointmentId) return o.appointmentId;
  const conv = o.to ? await prisma.conversation.findUnique({ where: { customerId_contactPhone: { customerId: o.customerId, contactPhone: o.to } }, select: { id: true } }).catch(() => null) : null;
  const or = [...(o.leadId ? [{ leadId: o.leadId }] : []), ...(conv ? [{ conversationId: conv.id }] : [])];
  if (!or.length) return null;
  const t = await prisma.appointment.findFirst({ where: { customerId: o.customerId, status: "booked", startsAt: o.startsAt, OR: or }, select: { id: true } });
  return t?.id ?? null;
}

/**
 * Status „failed“ einer Termin-Nachricht im Webhook (lib/whatsapp/kein-whatsapp.ts): Ersatz für den Termin dieser Nachricht.
 * Nicht bei Abmeldung (131050), die sperrt ohnehin.
 */
export async function ersatzNachZustellfehler(waMessageId: string, now = new Date()): Promise<ErsatzErgebnis | null> {
  try {
    const msg = await prisma.message.findUnique({
      where: { waMessageId },
      select: { direction: true, purpose: true, createdAt: true, conversation: { select: { id: true, customerId: true, leadId: true } } },
    });
    if (!msg || msg.direction !== "outbound") return null;
    const conv = msg.conversation;
    const termin = await prisma.appointment.findFirst({
      where: {
        customerId: conv.customerId,
        status: "booked",
        // „wartet im Videoraum“ kommt nach Beginn
        startsAt: { gt: new Date(now.getTime() - (msg.purpose === "appt_waiting" ? 3 * 3600_000 : 0)) },
        OR: [{ conversationId: conv.id }, ...(conv.leadId ? [{ leadId: conv.leadId }] : [])],
      },
      orderBy: { startsAt: "asc" },
      select: { id: true, startsAt: true },
    });
    if (!termin) return null;
    const art = ersatzArtVonZweck(msg.purpose, { gesendetAt: msg.createdAt, startsAt: termin.startsAt });
    if (!art) return null;
    return terminErsatz(termin.id, art, { now, grund: "zustellung" });
  } catch (err) {
    reportError(err, "termin-ersatz-webhook", { waMessageId });
    return null;
  }
}

/**
 * Kanäle der Bestätigung für die Buchungs-Erfolgsseite: WhatsApp (ausgehende Nachricht seit der Buchung ohne Fehler),
 * E-Mail (Einladung raus bzw. Adresse da), SMS (Ersatz gesendet). nummer: Handynummer der Buchung, wenn sie von der Nummer
 * aus dem Formular abweicht.
 */
export async function bestaetigungsKanaele(t: { id: string; leadId: string | null; conversationId: string | null; createdAt: Date; einladungAt: Date | null }): Promise<{ whatsapp: boolean; email: boolean; sms: boolean; nummer: string | null; telefon: string | null; mail: string | null }> {
  const seit = new Date(t.createdAt.getTime() - 60_000);
  const [wa, conv, lead, ersatz] = await Promise.all([
    t.conversationId ? prisma.message.count({ where: { conversationId: t.conversationId, direction: "outbound", createdAt: { gte: seit }, errorCode: null, purpose: { in: ["booking_confirmation", "reschedule"] } } }) : 0,
    t.conversationId ? prisma.conversation.findUnique({ where: { id: t.conversationId }, select: { contactPhone: true, contactEmail: true } }) : null,
    t.leadId ? prisma.lead.findUnique({ where: { id: t.leadId }, select: { phone: true, email: true } }) : null,
    prisma.terminErsatz.findFirst({ where: { appointmentId: t.id, art: "bestaetigung" }, select: { smsStatus: true } }),
  ]);
  const { phoneKey } = await import("@/lib/vertrieb/dubletten");
  const { formatPhone } = await import("@/lib/format");
  const nummer = conv?.contactPhone && lead?.phone && phoneKey(conv.contactPhone) !== phoneKey(lead.phone) ? formatPhone(conv.contactPhone) : null;
  // Terminstrecke (Ole, 19.12.2026): Nummer und Adresse für „Die Bestätigung geht an … und an …“
  const telefon = conv?.contactPhone ? formatPhone(conv.contactPhone) : lead?.phone ? formatPhone(lead.phone) : null;
  const mail = conv?.contactEmail || lead?.email || null;
  return { whatsapp: wa > 0, email: !!t.einladungAt || !!mail, sms: ersatz?.smsStatus === "gesendet", nummer, telefon, mail };
}
