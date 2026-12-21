// Zahlungssperre bei 360dialog nachholen (Ole, 21.12.2026: „360dialog-Guthaben wieder aufgeladen, welche Nachrichten
// wurden geblockt? Nochmal raussenden, wenn sie hätten rausgesendet werden sollen“).
// Während der Sperre („This number is blocked due to lack of payment“) scheiterten Antworten des Assistenten. Das
// Sicherheitsnetz (lib/whatsapp/bot-stumm.ts) hat danach den Assistenten im Chat pausiert und eine Aufgabe angelegt.
// Hier: für Lead-Nachrichten ab `seit`, die bis jetzt ohne jede ausgehende Nachricht geblieben sind und bei denen kein
// Mensch übernommen hat, den Assistenten wieder einschalten und einen Zug laufen lassen (er antwortet passend zum
// ganzen Verlauf, kein alter Text wird blind wiederholt). Nachrichten von Vermittlern selbst sind nicht gespeichert
// (die App zeigte ihnen „nicht gesendet“); die werden nur gezählt bzw. genannt.
// Vorschau ändert nichts; ausführen nur mit &ausfuehren=1.
import { prisma } from "@/lib/prisma";
import { BOT_STUMM_MERKER } from "@/lib/whatsapp/bot-stumm";

const MENSCH_MERKER = ["ki_handover", "handover", "opt_out", "kalender_voll"];

export type NachholFall = {
  conversationId: string;
  kunde: string | null;
  lead: string | null;
  letzteLeadNachricht: string;
  botAktiv: boolean;
  grund: "nachholen" | "schon_beantwortet" | "mensch" | "kein_lead" | "assistent_aus";
  ergebnis?: "beantwortet" | "ohne_antwort" | "fehler";
  fehler?: string;
};

export async function zahlungssperreNachholen(opts: { seit: Date; ausfuehren: boolean }): Promise<{ seit: string; ausfuehren: boolean; faelle: NachholFall[] }> {
  // Chats mit eingehender Lead-Nachricht seit `seit`
  const { OHNE_ANTWORT_ARTEN } = await import("@/lib/whatsapp/bot-stumm");
  const eingang = await prisma.message.findMany({
    where: { direction: "inbound", kind: { notIn: OHNE_ANTWORT_ARTEN }, createdAt: { gte: opts.seit } },
    select: { conversationId: true },
    distinct: ["conversationId"],
  });
  const faelle: NachholFall[] = [];
  for (const { conversationId } of eingang) {
    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true, customerId: true, botActive: true, leadId: true, lead: { select: { name: true } }, customer: { select: { name: true } } },
    });
    if (!conv) continue;
    const letzte = await prisma.message.findFirst({ where: { conversationId, direction: "inbound" }, orderBy: { createdAt: "desc" }, select: { id: true, createdAt: true } });
    if (!letzte) continue;
    const basis = { conversationId, kunde: conv.customer?.name ?? null, lead: conv.lead?.name ?? null, letzteLeadNachricht: letzte.createdAt.toISOString(), botAktiv: conv.botActive };
    if (!conv.leadId) {
      faelle.push({ ...basis, grund: "kein_lead" });
      continue;
    }
    const antwort = await prisma.message.count({ where: { conversationId, direction: "outbound", createdAt: { gte: letzte.createdAt } } });
    if (antwort) {
      faelle.push({ ...basis, grund: "schon_beantwortet" });
      continue;
    }
    // Nur Fälle, die das Sicherheitsnetz gemeldet hat (Assistent hätte antworten sollen), und ohne Übergabe an den Menschen
    const stumm = await prisma.message.count({ where: { conversationId, direction: "internal", kind: BOT_STUMM_MERKER, createdAt: { gte: opts.seit } } });
    const mensch = await prisma.message.count({ where: { conversationId, direction: "internal", kind: { in: MENSCH_MERKER }, createdAt: { gte: opts.seit } } });
    if (!stumm || mensch) {
      faelle.push({ ...basis, grund: "mensch" });
      continue;
    }
    const agent = await prisma.agentConfig.findUnique({ where: { customerId: conv.customerId }, select: { active: true } });
    if (!agent?.active) {
      faelle.push({ ...basis, grund: "assistent_aus" });
      continue;
    }
    const fall: NachholFall = { ...basis, grund: "nachholen" };
    if (opts.ausfuehren) {
      try {
        await prisma.conversation.update({ where: { id: conversationId }, data: { botActive: true, needsAttention: false, attentionReason: null, attentionAt: null } });
        const { runBotTurn } = await import("@/lib/whatsapp/bot");
        await runBotTurn(conversationId, { nachholversuch: true });
        const jetzt = await prisma.message.count({ where: { conversationId, direction: "outbound", createdAt: { gte: letzte.createdAt } } });
        fall.ergebnis = jetzt ? "beantwortet" : "ohne_antwort";
        if (jetzt) {
          // Aufgabe „Assistent hat nicht geantwortet“ ist erledigt
          await prisma.leadTask
            .updateMany({ where: { leadId: conv.leadId, kind: { startsWith: "bot_stumm" }, status: { not: "entfallen" } }, data: { status: "entfallen", endedReason: "nachgeholt_zahlungssperre" } })
            .catch(() => undefined);
        }
      } catch (e) {
        fall.ergebnis = "fehler";
        fall.fehler = e instanceof Error ? e.message.slice(0, 200) : String(e).slice(0, 200);
      }
    }
    faelle.push(fall);
  }
  return { seit: opts.seit.toISOString(), ausfuehren: opts.ausfuehren, faelle };
}
