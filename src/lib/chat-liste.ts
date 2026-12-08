import type { Prisma } from "@/generated/prisma/client";
import { chatProduktWhere, type ProduktGruppe } from "@/lib/produkt-filter";
import { chatListeScope, type TeamCtx } from "@/lib/team";

/**
 * Bedingung für die Chatliste unter /buyer/chats: sichtbare Gespräche (chatListeScope, Mandant und Berater), dazu die
 * Filter der Liste. Alle Teile stehen im AND, damit sich Suche (OR), Berater-Sicht (OR) und Produkt nicht überschreiben.
 * - nurWartend: „Wartet auf Sie“ (?f=attention)
 * - q: Name, Nummer oder E-Mail (?q=)
 * - produkt: Produktfilter wie bei den Kontakten (?produkt=, lib/produkt-filter.ts), nach dem Produkt des Leads
 */
export function chatListeWhere(
  ctx: TeamCtx,
  opt: { nurWartend?: boolean; q?: string; produkt?: ProduktGruppe | null } = {},
): Prisma.ConversationWhereInput {
  const basis = chatListeScope(ctx);
  const and = Array.isArray(basis.AND) ? basis.AND : basis.AND ? [basis.AND] : [];
  const q = (opt.q ?? "").trim();
  const qDigits = q.replace(/\D/g, "");
  return {
    ...basis,
    AND: [
      ...and,
      ...(opt.nurWartend ? [{ needsAttention: true }] : []),
      ...(opt.produkt ? [chatProduktWhere(opt.produkt)] : []),
      ...(q
        ? [
            {
              OR: [
                { contactName: { contains: q, mode: "insensitive" as const } },
                { lead: { name: { contains: q, mode: "insensitive" as const } } },
                { contactEmail: { contains: q, mode: "insensitive" as const } },
                ...(qDigits.length >= 3 ? [{ contactPhone: { contains: qDigits } }] : []),
              ],
            },
          ]
        : []),
    ],
  };
}
