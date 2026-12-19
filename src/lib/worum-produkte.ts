// „Worum geht es?“ auf der Erfolgsseite der Buchung (Ole, 19.12.2026): Buchung ohne bekanntes Produkt (allgemeiner
// Terminlink der Agentur, z. B. aus Signatur oder Webseite). Auswahl = Produkte, die die Agentur tatsächlich anbietet:
// Produkte mit Werbebudget (Angebot bzw. „Budget ändern“, lib/budget.ts currentBudgets) und die Produkte des Kunden
// (lib/testlead.ts kundenProdukte: gebuchte Produkte, eigene Leadformulare, Angebot, Lead-Bezüge, zuletzt genutzte).
// Als Knopf nur Produkte mit Fragen auf der Seite (gleiche Engine wie zur Laufzeit); alles andere ist „Etwas anderes“.
// Gesundheitsprodukte (Zahn, PKV, BU, Tierkranken) haben keine Fragen auf der Seite und erscheinen deshalb nicht.

import { produktHatSeitenFragen } from "@/lib/whatsapp/termin-strecke";

/** Höchstens so viele Produktknöpfe (plus „Etwas anderes“), damit die Auswahl auf dem Handy überschaubar bleibt. */
export const WORUM_MAX = 5;

/** Rein: Kandidaten filtern (Fragen vorhanden), doppelte Schreibweisen zusammenlegen, Reihenfolge = Vorrang. */
export function worumAuswahl(kandidaten: string[], hatFragen: (produkt: string) => boolean, max = WORUM_MAX): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const roh of kandidaten) {
    const name = roh.replace(/\s+/g, " ").trim();
    const key = name.toLowerCase();
    if (!name || name.length > 60 || seen.has(key)) continue;
    seen.add(key);
    if (!hatFragen(name)) continue;
    out.push(name);
    if (out.length >= max) break;
  }
  return out;
}

/** Produkte der Agentur als Auswahl für „Worum geht es?“ (leer = keine Frage zeigen). */
export async function worumProdukte(customerId: string): Promise<string[]> {
  const [{ currentBudgets }, { kundenProdukte }] = await Promise.all([import("@/lib/budget"), import("@/lib/testlead")]);
  const [budget, kunde] = await Promise.all([
    currentBudgets(customerId)
      .then((r) => r.lines.filter((l) => l.dailyBudget > 0).map((l) => l.product))
      .catch(() => [] as string[]),
    kundenProdukte(customerId).catch(() => [] as string[]),
  ]);
  return worumAuswahl([...budget, ...kunde], (p) => produktHatSeitenFragen(p, customerId));
}
