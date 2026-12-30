import type { BuyerContext } from "@/lib/buyer-context";

/**
 * Ersatz für „@/lib/buyer-context“ in Tests: getBuyerContext und einstellungenKontext liefern dieselbe Sicht.
 * Wie im Original, solange es keine Admin-Vorschau ist (nur dort unterscheiden sich die beiden).
 */
export function kontextMock(ctx: () => Promise<unknown>) {
  return {
    getBuyerContext: ctx,
    einstellungenKontext: ctx,
    einstellungenSchreibbar: (c: Pick<BuyerContext, "preview" | "adminVorschau" | "demo">) => !c.preview || (!!c.adminVorschau && !c.demo),
  };
}
