// Sicherheitsnetz „Assistent stumm“ (Ole, 19.11.2026, nach dem Produktionsfehler der Policen-Strecke v2: ein Fehler im
// Bot-Turn ließ den Lead ganz ohne Antwort). Bleibt eine eingehende Lead-Nachricht länger als 2 Minuten ohne jede
// ausgehende Nachricht, obwohl der Assistent hätte antworten sollen, dann (genau einmal je Nachricht):
//   a) im offenen 24-Stunden-Fenster eine kurze freie Antwort an den Lead („Danke, ich habe es notiert. Herr Kannapinn
//      meldet sich dazu.“ bzw. Du mit Vorname),
//   b) Aufgabe am Lead (LeadTask, Art bot_stumm:<Nachricht>) und Hinweis „braucht dich“ mit Push an den Vermittler,
//   c) Sentry-Event mit Konversations-ID.
// Danach ist der Assistent in diesem Chat pausiert (wie bei der Übergabe an den Menschen), damit er nicht doppelt
// antwortet; der Vermittler übernimmt.
// Ausnahmen (der Assistent sollte gar nicht antworten): Support-Nummer, Chat ohne Lead, Assistent pausiert bzw. Mensch
// hat übernommen (botActive aus, Hinweis „braucht dich“ schon gesetzt), „Stopp“, gelöschter Lead, Assistent nicht
// eingerichtet bzw. aus, ruhendes Konto, laufendes Telefonat, Nachrichten ohne Antwortbedarf (Reaktionen, Sticker).
// Läuft im Minuten-Cron (api/mail-strecke/cron) und als Rückfall im WhatsApp-Cron (alle 5 Minuten). Endet ein Zug des
// Assistenten ohne Fehler, aber ohne Nachricht, antwortet die App schon im Zug selbst (antwortSicherstellen, unten).
// Diagnose: /api/ops/diagnose?q=bot-stumm&tage=7[&aufgaben=1].

import { prisma } from "@/lib/prisma";
import { reportError } from "@/lib/monitoring";
import { a, asAnsprache } from "@/lib/ansprache";
import { SUPPORT_CUSTOMER_ID } from "@/lib/whatsapp/support-inbox";
import { istNurDank } from "@/lib/whatsapp/gespraech";
/** = gateway.ts DOPPELT_MERKER (ohne Laufzeit-Import des Gateways) */
const DOPPELT_MERKER = "antwort_doppelt";

export const BOT_STUMM_MERKER = "bot_stumm";
/** Merker: Assistent hat für diese Nachricht einen zweiten Versuch bekommen */
export const BOT_NOCHMAL_MERKER = "bot_nochmal";
/** Ohne Antwort nach so vielen Millisekunden gilt eine Nachricht als unbeantwortet. */
export const BOT_STUMM_GRENZE_MS = 2 * 60 * 1000;
/** Der Cron schaut so weit zurück (ältere Fälle: Diagnose mit &aufgaben=1). */
const RUECKBLICK_MS = 3 * 60 * 60 * 1000;
/** Eingehende Arten ohne Antwortbedarf */
export const OHNE_ANTWORT_ARTEN = ["reaction", "sticker", "unsupported", "system", "errors", "ephemeral"];
/** Interne Merker: ab hier antwortet der Mensch (Übergabe, Stopp, Kalender voll) */
const MENSCH_MERKER = ["ki_handover", "handover", "opt_out", "kalender_voll"];

/** Merker „Zug läuft“ je Lead-Nachricht und Versuch (eindeutig über waMessageId) bzw. „Zug beendet“ */
export const BOT_ZUG_MERKER = "bot_zug";
export const BOT_ZUG_ENDE_MERKER = "bot_zug_ende";
/** So lange gilt ein Zug ohne Ende als laufend; danach darf der Nachholer übernehmen (Neustart, hängender Aufruf). */
export const ZUG_LAEUFT_MS = 5 * 60 * 1000;
const zugSchluessel = (messageId: string, versuch: number) => `${BOT_ZUG_MERKER}:${messageId}:${versuch}`;
const endeSchluessel = (messageId: string, versuch: number) => `${BOT_ZUG_ENDE_MERKER}:${messageId}:${versuch}`;
const eindeutigVerletzt = (e: unknown) => !!e && typeof e === "object" && (e as { code?: string }).code === "P2002";

/**
 * Zug für eine Lead-Nachricht beanspruchen (Fall Zosel, 29.11.2026: langsamer erster Zug und Zweitversuch des Nachholers
 * schrieben beide). Eindeutiger Schlüssel, also auch bei parallelen Läufen genau ein Zug je Nachricht und Versuch.
 * false = schon beansprucht (ein Zug läuft bzw. lief).
 */
export async function zugBeginnen(conversationId: string, messageId: string, versuch: 1 | 2): Promise<boolean> {
  try {
    await prisma.message.create({ data: { conversationId, direction: "internal", kind: BOT_ZUG_MERKER, waMessageId: zugSchluessel(messageId, versuch), body: JSON.stringify({ messageId, versuch }), sentBy: "system" } });
    return true;
  } catch (e) {
    if (eindeutigVerletzt(e)) return false;
    throw e;
  }
}

/** Zug beendet (mit bzw. ohne Fehler), idempotent. */
export async function zugBeenden(conversationId: string, messageId: string, versuch: 1 | 2, fehler: boolean): Promise<void> {
  await prisma.message.createMany({
    data: [{ conversationId, direction: "internal", kind: BOT_ZUG_ENDE_MERKER, waMessageId: endeSchluessel(messageId, versuch), body: JSON.stringify({ messageId, versuch, fehler }), sentBy: "system" }],
    skipDuplicates: true,
  });
}

/** Erster Zug abgelöst: Der Nachholer hat für diese Nachricht einen zweiten Versuch begonnen. */
export async function zugAbgeloest(messageId: string, versuch: 1 | 2): Promise<boolean> {
  if (versuch !== 1) return false;
  return (await prisma.message.count({ where: { waMessageId: zugSchluessel(messageId, 2) } })) > 0;
}

/** Stand des ersten Zugs für eine Nachricht: keiner, läuft (jünger als ZUG_LAEUFT_MS), beendet, mit Fehler bzw. hängt. */
export async function zugStand(messageId: string, now = new Date()): Promise<"keiner" | "laeuft" | "beendet" | "fehler" | "haengt"> {
  const [start, ende] = await Promise.all([
    prisma.message.findUnique({ where: { waMessageId: zugSchluessel(messageId, 1) }, select: { createdAt: true } }),
    prisma.message.findUnique({ where: { waMessageId: endeSchluessel(messageId, 1) }, select: { body: true } }),
  ]);
  if (!start) return "keiner";
  if (ende) {
    try {
      return (JSON.parse(ende.body ?? "{}") as { fehler?: unknown }).fehler === true ? "fehler" : "beendet";
    } catch {
      return "beendet";
    }
  }
  return now.getTime() - start.createdAt.getTime() < ZUG_LAEUFT_MS ? "laeuft" : "haengt";
}

const aufgabeArt = (messageId: string) => `${BOT_STUMM_MERKER}:${messageId}`;

/** Kurze Antwort an den Lead (keine Gedankenstriche). */
export function stummAntwort(an: "du" | "sie", person: { nom: string }): string {
  return a(an, `Danke, ich hab's notiert. ${person.nom} meldet sich dazu.`, `Danke, ich habe es notiert. ${person.nom} meldet sich dazu.`);
}

export const stummAufgabe = (leadName: string | null) => `Assistent hat nicht geantwortet: bitte ${leadName?.trim() || "dem Kontakt"} selbst antworten`;

type Zeile = { id: string; direction: string; kind: string; sentBy: string | null; createdAt: Date; body?: string | null };

/**
 * Rein: unbeantwortete eingehende Nachrichten eines Chats (chronologisch sortiert). Eine eingehende Nachricht zählt,
 * wenn binnen grenzeMs weder eine ausgehende noch eine weitere eingehende Nachricht folgt (dann gilt die spätere) und
 * vorher kein Mensch übernommen hat (Übergabe, Stopp, Antwort des Vermittlers). bisNow: Nachrichten jünger als die
 * Grenze zählen (noch) nicht. spaeterBeantwortet: irgendeine ausgehende Nachricht danach.
 */
export function unbeantwortete(zeilen: Zeile[], o: { grenzeMs?: number; now: Date }): { id: string; at: Date; spaeterBeantwortet: boolean }[] {
  const grenze = o.grenzeMs ?? BOT_STUMM_GRENZE_MS;
  const out: { id: string; at: Date; spaeterBeantwortet: boolean }[] = [];
  let mensch = false;
  for (let i = 0; i < zeilen.length; i++) {
    const m = zeilen[i];
    if (m.direction === "internal" && MENSCH_MERKER.includes(m.kind)) mensch = true;
    if (m.direction === "outbound" && m.sentBy === "agent") mensch = true;
    // Nur „Danke“, „ok“, 👍: braucht keine Antwort (Fall Zosel, 29.11.2026)
    if (m.direction !== "inbound" || mensch || OHNE_ANTWORT_ARTEN.includes(m.kind) || istNurDank(m.body)) continue;
    if (o.now.getTime() - m.createdAt.getTime() <= grenze) continue;
    const bis = m.createdAt.getTime() + grenze;
    let folge = false;
    let spaeter = false;
    for (let j = i + 1; j < zeilen.length; j++) {
      const n = zeilen[j];
      if (n.direction === "outbound") {
        spaeter = true;
        if (n.createdAt.getTime() <= bis) folge = true;
        break;
      }
      if (n.direction === "inbound" && !OHNE_ANTWORT_ARTEN.includes(n.kind) && n.createdAt.getTime() <= bis) {
        folge = true;
        break;
      }
    }
    if (!folge) out.push({ id: m.id, at: m.createdAt, spaeterBeantwortet: spaeter });
  }
  return out;
}

/** Aufgabe am Lead (eine je Nachricht, idempotent über LeadTask leadId+kind). */
export async function stummAufgabeAnlegen(o: { leadId: string; customerId: string; messageId: string; leadName: string | null }, now = new Date()): Promise<"aktiv" | "wartet" | "vorhanden"> {
  const { planeAufgabe } = await import("@/lib/lead-aufgaben");
  return planeAufgabe({ leadId: o.leadId, customerId: o.customerId, kind: aufgabeArt(o.messageId), note: stummAufgabe(o.leadName), dueAt: now }, now);
}

type Ergebnis = { geprueft: number; gemeldet: number; geantwortet: number; nachgeholt: number };

/** Im Cron: unbeantwortete Lead-Nachrichten finden und abfangen (siehe oben). */
export async function runBotStumm(now = new Date()): Promise<Ergebnis> {
  const erg: Ergebnis = { geprueft: 0, gemeldet: 0, geantwortet: 0, nachgeholt: 0 };
  // Kandidaten: jüngste eingehende Nachricht je Chat, älter als die Grenze, Lead-Chat mit aktivem Assistenten
  const eingang = await prisma.message.findMany({
    where: {
      direction: "inbound",
      kind: { notIn: OHNE_ANTWORT_ARTEN },
      createdAt: { gte: new Date(now.getTime() - RUECKBLICK_MS), lte: new Date(now.getTime() - BOT_STUMM_GRENZE_MS) },
      conversation: {
        customerId: { not: SUPPORT_CUSTOMER_ID },
        leadId: { not: null },
        botActive: true,
        needsAttention: false,
        optedOutAt: null,
        lead: { erasedAt: null },
        customer: { dormantSince: null },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, conversationId: true, createdAt: true, body: true },
  });
  const jeChat = new Map<string, { id: string; createdAt: Date }>();
  for (const m of eingang) if (!jeChat.has(m.conversationId)) jeChat.set(m.conversationId, m);
  // Jüngste Nachricht nur ein Dank: nichts abzufangen
  for (const m of eingang) if (jeChat.get(m.conversationId)?.id === m.id && istNurDank(m.body)) jeChat.delete(m.conversationId);

  for (const [conversationId, m] of jeChat) {
    erg.geprueft++;
    try {
      const r = await abfangen(conversationId, m, now);
      if (r === "nochmal") {
        erg.nachgeholt++;
        continue;
      }
      if (r) erg.gemeldet++;
      if (r === "mit_antwort") erg.geantwortet++;
    } catch (e) {
      reportError(e, "bot-stumm", { conversation: conversationId });
    }
  }
  return erg;
}

async function abfangen(conversationId: string, m: { id: string; createdAt: Date }, now: Date): Promise<"mit_antwort" | "ohne_antwort" | "nochmal" | false> {
  // Jüngere eingehende Nachricht innerhalb der Grenze: dann wird diese geprüft (nächster Lauf)
  const juenger = await prisma.message.count({ where: { conversationId, direction: "inbound", createdAt: { gt: m.createdAt } } });
  if (juenger) return false;
  // gte: Antwort in derselben Millisekunde zählt (Zug ohne messbaren Abstand)
  const antwort = await prisma.message.count({ where: { conversationId, createdAt: { gte: m.createdAt }, OR: [{ direction: "outbound" }, { direction: "internal", kind: DOPPELT_MERKER }] } });
  if (antwort) return false;
  const schon = await prisma.message.count({ where: { conversationId, direction: "internal", kind: BOT_STUMM_MERKER, body: { contains: m.id } } });
  if (schon) return false;
  const mensch = await prisma.message.count({ where: { conversationId, direction: "internal", kind: { in: MENSCH_MERKER }, createdAt: { gt: new Date(m.createdAt.getTime() - 60 * 60 * 1000) } } });
  if (mensch) return false;

  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, customerId: true, contactPhone: true, contactName: true, leadId: true, windowExpiresAt: true, lead: { select: { id: true, name: true, isTest: true } } },
  });
  if (!conv?.leadId || !conv.lead) return false;
  const agent = await prisma.agentConfig.findUnique({ where: { customerId: conv.customerId }, select: { active: true } });
  if (!agent?.active) return false;
  const { anrufPausiert } = await import("@/lib/telefonat-server");
  if (await anrufPausiert(conv.leadId, now)) return false;

  // Läuft der Zug für diese Nachricht noch (z. B. langsamer KI-Aufruf), warten: sonst antworten beide (Fall Zosel,
  // 29.11.2026). Erst nach ZUG_LAEUFT_MS ohne Ende gilt er als hängend.
  const stand = await zugStand(m.id, now);
  if (stand === "laeuft") return false;
  // Erst ein zweiter Versuch des Assistenten (Ole, 19.11.2026: Antwort ging bei einem Neustart bzw. Verbindungsfehler
  // verloren). Genau einmal je Nachricht, nur wenn kein Zug normal zu Ende lief (dann hat der Zug selbst schon
  // abgesichert, antwortSicherstellen); bleibt die Nachricht unbeantwortet, folgt im nächsten Lauf die Übergabe.
  const versucht = await prisma.message.count({ where: { conversationId, direction: "internal", kind: BOT_NOCHMAL_MERKER, body: { contains: m.id } } });
  if (!versucht && stand !== "beendet") {
    await prisma.message.create({ data: { conversationId, direction: "internal", kind: BOT_NOCHMAL_MERKER, body: JSON.stringify({ messageId: m.id, at: now.toISOString() }), sentBy: "system" } });
    try {
      const { runBotTurn } = await import("@/lib/whatsapp/bot");
      await runBotTurn(conversationId, { nachholversuch: true });
    } catch (e) {
      reportError(e, "bot-stumm-nochmal", { conversation: conversationId });
    }
    const jetztBeantwortet = await prisma.message.count({ where: { conversationId, direction: "outbound", createdAt: { gt: m.createdAt } } });
    return jetztBeantwortet ? "nochmal" : false;
  }

  // Genau einmal: Assistent pausieren (nur wenn noch aktiv; ein paralleler Lauf bekommt count 0) und Merker setzen
  const pause = await prisma.conversation.updateMany({ where: { id: conversationId, botActive: true }, data: { botActive: false } });
  if (!pause.count) return false;
  await prisma.message.create({ data: { conversationId, direction: "internal", kind: BOT_STUMM_MERKER, body: JSON.stringify({ messageId: m.id, at: m.createdAt.toISOString() }), sentBy: "system" } });

  // c) Sentry
  reportError(new Error("Assistent hat nicht geantwortet"), "bot-stumm", { conversation: conversationId, message: m.id, test: conv.lead.isTest });

  // a) kurze Antwort an den Lead (nur im offenen Fenster, freie Nachricht)
  let geantwortet = false;
  if (conv.windowExpiresAt && conv.windowExpiresAt.getTime() > now.getTime()) {
    try {
      await sendeStummAntwort(conv);
      geantwortet = true;
    } catch (e) {
      reportError(e, "bot-stumm-antwort", { conversation: conversationId });
    }
  }

  // b) Aufgabe und Push an den Vermittler
  const text = stummAufgabe(conv.lead.name ?? conv.contactName);
  await stummAufgabeAnlegen({ leadId: conv.leadId, customerId: conv.customerId, messageId: m.id, leadName: conv.lead.name ?? conv.contactName }, now).catch((e) =>
    reportError(e, "bot-stumm-aufgabe", { conversation: conversationId }),
  );
  const { flagAttention } = await import("@/lib/whatsapp/attention");
  await flagAttention(conversationId, text).catch((e) => reportError(e, "bot-stumm-push", { conversation: conversationId }));
  return geantwortet ? "mit_antwort" : "ohne_antwort";
}

type Chat = { customerId: string; contactPhone: string; contactName: string | null; leadId: string | null };

/** Kurze Antwort an den Lead („Danke, ich habe es notiert. Herr Kannapinn meldet sich dazu.“), freie Nachricht. */
async function sendeStummAntwort(conv: Chat): Promise<void> {
  const customer = await prisma.customer.findUnique({ where: { id: conv.customerId }, select: { name: true, leadAddress: true } });
  const an = asAnsprache(customer?.leadAddress);
  const { ansprechpartner } = await import("@/lib/lead-anrede");
  const { vermittlerName } = await import("@/lib/vermittler-nennung");
  const { advisorDisplayName } = await import("@/lib/advisor-name");
  const who = await ansprechpartner({ customerId: conv.customerId, leadId: conv.leadId, phone: conv.contactPhone, name: conv.contactName });
  const fallback = who.advisor || advisorDisplayName(customer?.name) || (an === "du" ? "dein Berater" : "Ihr Berater");
  const person = vermittlerName(an, { name: who.vermittler.name, anrede: who.vermittler.anrede, fallback });
  const { sendWhatsAppMessage } = await import("@/lib/whatsapp/gateway");
  await sendWhatsAppMessage({ customerId: conv.customerId, to: conv.contactPhone, body: stummAntwort(an, person), sentBy: "bot" });
}

/** Merker: Zug des Assistenten endete ohne Nachricht, die App hat sofort selbst geantwortet (body.messageId) */
export const BOT_LEER_MERKER = "bot_leer";

/**
 * Direkt nach dem Zug des Assistenten (bot.ts runBotTurn, Fall Lohmann 29.11.2026): Hat der Lead geschrieben und ging
 * seitdem keine Nachricht raus, obwohl der Zug ohne Fehler endete (z. B. getippte, unklare Antwort auf den
 * Komplettcheck, der Assistent schrieb nichts), antwortet die App sofort, auch sonntags und nachts (24-Std.-Fenster offen):
 *   1. Komplettcheck offen: einmal je Termin kurz nachfragen, mit Knöpfen (termin-strecke.ts komplettcheckNachfragen)
 *   2. sonst: kurze Antwort („Danke, ich habe es notiert. … meldet sich dazu.“), Aufgabe und Hinweis „braucht dich“ an den
 *      Vermittler, Sentry-Event. Der Assistent bleibt aktiv.
 * Genau einmal je eingehender Nachricht. Rückgabe: was passiert ist (false = nichts nötig bzw. nicht erlaubt).
 */
export async function antwortSicherstellen(conversationId: string, now = new Date()): Promise<"nachfrage" | "kurz" | false> {
  const eingang = await prisma.message.findFirst({ where: { conversationId, direction: "inbound" }, orderBy: { createdAt: "desc" }, select: { id: true, kind: true, createdAt: true, body: true } });
  // Nur „Danke“, „ok“, 👍: Schweigen ist richtig, nie nachfragen oder wiederholen (Fall Zosel, 29.11.2026)
  if (!eingang || OHNE_ANTWORT_ARTEN.includes(eingang.kind) || istNurDank(eingang.body)) return false;
  // Antwort raus bzw. als Wiederholung unterdrückt (gateway.ts DOPPELT_MERKER): beantwortet
  const antwort = await prisma.message.count({ where: { conversationId, createdAt: { gte: eingang.createdAt }, OR: [{ direction: "outbound" }, { direction: "internal", kind: DOPPELT_MERKER }] } });
  if (antwort) return false;
  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { customerId: true, contactPhone: true, contactName: true, leadId: true, botActive: true, optedOutAt: true, windowExpiresAt: true, lead: { select: { name: true, isTest: true } } },
  });
  if (!conv?.botActive || conv.optedOutAt || !conv.windowExpiresAt || conv.windowExpiresAt.getTime() <= now.getTime()) return false;
  const schon = await prisma.message.count({ where: { conversationId, direction: "internal", kind: { in: [BOT_LEER_MERKER, BOT_STUMM_MERKER] }, body: { contains: eingang.id } } });
  if (schon) return false;

  const strecke = await import("@/lib/whatsapp/termin-strecke");
  if (await strecke.komplettcheckNachfragen(conversationId, now)) return "nachfrage";

  await prisma.message.create({ data: { conversationId, direction: "internal", kind: BOT_LEER_MERKER, body: JSON.stringify({ messageId: eingang.id, at: now.toISOString() }), sentBy: "system" } });
  reportError(new Error("Assistent hat nichts geschrieben"), "bot-leer", { conversation: conversationId, message: eingang.id, test: conv.lead?.isTest ?? false });
  await sendeStummAntwort(conv);
  if (conv.leadId) {
    const name = conv.lead?.name ?? conv.contactName;
    await stummAufgabeAnlegen({ leadId: conv.leadId, customerId: conv.customerId, messageId: eingang.id, leadName: name }, now).catch((e) => reportError(e, "bot-leer-aufgabe", { conversation: conversationId }));
    const { flagAttention } = await import("@/lib/whatsapp/attention");
    await flagAttention(conversationId, stummAufgabe(name)).catch((e) => reportError(e, "bot-leer-push", { conversation: conversationId }));
  }
  return "kurz";
}

/**
 * Diagnose (q=bot-stumm): eingehende Lead-Nachrichten der letzten `tage` Tage ohne Antwort binnen 2 Minuten (Ausnahmen
 * wie oben, soweit im Verlauf erkennbar), getrennt nach Testleads und echten Leads, nur IDs und Zeit. aufgaben = true:
 * für echte Leads, die bis heute unbeantwortet sind, je eine Aufgabe beim Vermittler (idempotent).
 */
export async function botStummDiagnose(o: { tage: number; aufgaben: boolean; now?: Date }) {
  const now = o.now ?? new Date();
  const seit = new Date(now.getTime() - o.tage * 24 * 60 * 60 * 1000);
  const convs = await prisma.conversation.findMany({
    where: {
      customerId: { not: SUPPORT_CUSTOMER_ID },
      leadId: { not: null },
      lead: { erasedAt: null },
      messages: { some: { direction: "inbound", createdAt: { gte: seit } } },
    },
    select: { id: true, customerId: true, leadId: true, optedOutAt: true, contactName: true, lead: { select: { isTest: true, name: true } }, customer: { select: { agentConfig: { select: { active: true } } } } },
    take: 3000,
  });
  type Fall = { leadId: string; kundeId: string; at: Date; messageId: string; bisHeuteOffen: boolean };
  const test: Fall[] = [];
  const echt: Fall[] = [];
  const aufgabenErg = { angelegt: 0, vorhanden: 0 };
  for (const c of convs) {
    if (!c.leadId || c.customer.agentConfig?.active === false) continue;
    const zeilen = await prisma.message.findMany({
      where: { conversationId: c.id, createdAt: { gte: new Date(seit.getTime() - 24 * 60 * 60 * 1000) }, OR: [{ direction: { in: ["inbound", "outbound"] } }, { direction: "internal", kind: { in: MENSCH_MERKER } }] },
      orderBy: { createdAt: "asc" },
      select: { id: true, direction: true, kind: true, sentBy: true, createdAt: true, body: true },
      take: 2000,
    });
    for (const u of unbeantwortete(zeilen, { now })) {
      if (u.at < seit || (c.optedOutAt && c.optedOutAt <= u.at)) continue;
      const fall: Fall = { leadId: c.leadId, kundeId: c.customerId, at: u.at, messageId: u.id, bisHeuteOffen: !u.spaeterBeantwortet };
      (c.lead?.isTest ? test : echt).push(fall);
      if (o.aufgaben && !c.lead?.isTest && fall.bisHeuteOffen) {
        const r = await stummAufgabeAnlegen({ leadId: c.leadId, customerId: c.customerId, messageId: u.id, leadName: c.lead?.name ?? c.contactName }, now);
        if (r === "vorhanden") aufgabenErg.vorhanden++;
        else aufgabenErg.angelegt++;
      }
    }
  }
  if (o.aufgaben) {
    const { audit } = await import("@/lib/audit");
    await audit("ops.bot_stumm_aufgaben", { details: { tage: o.tage, ...aufgabenErg } }).catch(() => undefined);
  }
  const liste = (f: Fall[]) => f.sort((x, y) => y.at.getTime() - x.at.getTime()).map((x) => ({ leadId: x.leadId, kundeId: x.kundeId, at: x.at, bisHeuteOffen: x.bisHeuteOffen }));
  return {
    tage: o.tage,
    grenzeMinuten: BOT_STUMM_GRENZE_MS / 60000,
    echt: { anzahl: echt.length, bisHeuteOffen: echt.filter((x) => x.bisHeuteOffen).length, liste: liste(echt) },
    test: { anzahl: test.length, bisHeuteOffen: test.filter((x) => x.bisHeuteOffen).length, liste: liste(test) },
    ...(o.aufgaben ? { aufgaben: aufgabenErg } : {}),
  };
}
