"use server";

// „Mir zuteilen“ (Ole, 01.12.2026, lib/lead-ziehen.ts): Berater teilen sich Leads selbst zu. Nie in der Vorschau.

import { revalidatePath } from "next/cache";
import { getBuyerContext } from "@/lib/buyer-context";
import { leadZiehen, type ZiehErgebnis } from "@/lib/lead-ziehen-server";

export async function leadZiehenAction(leadId: string, bestaetigt = false): Promise<ZiehErgebnis> {
  try {
    const ctx = await getBuyerContext();
    if (!ctx) return { ok: false, error: "Bitte melden Sie sich an." };
    const res = await leadZiehen(ctx, String(leadId), !!bestaetigt);
    if (res.ok) {
      revalidatePath("/buyer/kontakte");
      revalidatePath("/buyer/leads");
    }
    return res;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Das hat nicht geklappt." };
  }
}
