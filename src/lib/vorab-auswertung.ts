// Auswertung „Angaben vorab“ (Ole, 19.12.2026, Auftrag 2 Punkt 8): Fragen auf der Buchungs-Erfolgsseite gegen den
// bisherigen Weg über WhatsApp (Frage nach der Vorbereitung in der Bestätigung). Je Weg: Anteil der Buchungen mit
// vollständigen Angaben, „lieber im Termin“, Abbruch je Frage (nur Seite) und Erscheinensquote. Rein; Laden in
// loadVorabAuswertung (Merker der Strecke, lib/whatsapp/termin-strecke.ts STRECKE). Anzeige: Admin, Betreuen → Qualität.

import { erschienen } from "@/lib/erscheinensquote";

export type VorabMerker = { kind: string; appointmentId: string; art?: string | null };
export type VorabTermin = { id: string; status: string; attendance: string | null; startsAt: Date };
export type VorabWeg = {
  weg: "seite" | "whatsapp";
  buchungen: number;
  vollstaendig: number;
  imTermin: number;
  /** Seite: abgebrochen nach so vielen beantworteten Fragen (0 = gleich bei der ersten) */
  abbruchNach: Record<number, number>;
  erschienen: number;
  nichtErschienen: number;
};

export const MERKER = {
  seiteGezeigt: "seite_fragen",
  seiteFertig: "seite_fragen_fertig",
  vorbereitungFrage: "vorbereitung_frage",
  vorbereitungAntwort: "vorbereitung_antwort",
  angabeAntwort: "angabe_antwort",
  angabenRest: "angaben_rest",
} as const;

export function vorabAuswertung(merker: VorabMerker[], termine: VorabTermin[], now: Date): VorabWeg[] {
  const jeTermin = new Map<string, VorabMerker[]>();
  for (const m of merker) jeTermin.set(m.appointmentId, [...(jeTermin.get(m.appointmentId) ?? []), m]);
  const tById = new Map(termine.map((t) => [t.id, t]));
  const leer = (weg: VorabWeg["weg"]): VorabWeg => ({ weg, buchungen: 0, vollstaendig: 0, imTermin: 0, abbruchNach: {}, erschienen: 0, nichtErschienen: 0 });
  const seite = leer("seite");
  const wa = leer("whatsapp");
  for (const [id, ms] of jeTermin) {
    const hat = (k: string) => ms.some((m) => m.kind === k);
    const istSeite = hat(MERKER.seiteGezeigt);
    if (!istSeite && !hat(MERKER.vorbereitungFrage)) continue;
    const w = istSeite ? seite : wa;
    w.buchungen++;
    const rest = hat(MERKER.angabenRest) || ms.some((m) => m.kind === MERKER.vorbereitungAntwort && (m.art === "termin" || m.art === "rest"));
    const voll = istSeite ? hat(MERKER.seiteFertig) : !rest && ms.some((m) => m.kind === MERKER.vorbereitungAntwort && m.art === "ja") && hat(MERKER.angabeAntwort);
    if (voll) w.vollstaendig++;
    else if (rest) w.imTermin++;
    else if (istSeite) {
      const n = ms.filter((m) => m.kind === MERKER.angabeAntwort && (m.art ?? "").startsWith("seite")).length;
      w.abbruchNach[n] = (w.abbruchNach[n] ?? 0) + 1;
    }
    const t = tById.get(id);
    if (t && t.startsAt.getTime() < now.getTime()) {
      const e = erschienen(t);
      if (e === true) w.erschienen++;
      else if (e === false) w.nichtErschienen++;
    }
  }
  return [seite, wa];
}

/** „Worum geht es?“ (Ole, 19.12.2026): Buchungen ohne bekanntes Produkt, Auswahl gezeigt und was gewählt wurde. */
export type WorumZahlen = { gezeigt: number; produkt: number; anderes: number; jeProdukt: Record<string, number> };
export const WORUM_MERKER = { gezeigt: "seite_worum", wahl: "seite_worum_wahl" } as const;

export function worumAuswertung(merker: (VorabMerker & { produkt?: string | null })[]): WorumZahlen {
  const z: WorumZahlen = { gezeigt: 0, produkt: 0, anderes: 0, jeProdukt: {} };
  const gezeigt = new Set(merker.filter((m) => m.kind === WORUM_MERKER.gezeigt).map((m) => m.appointmentId));
  z.gezeigt = gezeigt.size;
  const gewaehlt = new Set<string>();
  for (const m of merker) {
    if (m.kind !== WORUM_MERKER.wahl || gewaehlt.has(m.appointmentId)) continue;
    gewaehlt.add(m.appointmentId);
    if (m.art === "produkt" && m.produkt) {
      z.produkt++;
      z.jeProdukt[m.produkt] = (z.jeProdukt[m.produkt] ?? 0) + 1;
    } else z.anderes++;
  }
  return z;
}

/**
 * Schritte nach den Fragen (Ole, 19.12.2026): Komplettcheck gezeigt, Police gezeigt, geschickt (Klick) bzw. „Später“,
 * am Ende Klick auf [Termin-Updates per WhatsApp] bzw. [In meinen Kalender]. Je Termin einmal gezählt.
 */
export const ABSCHLUSS_MERKER = {
  kcGezeigt: "seite_kc_gezeigt",
  policeGezeigt: "seite_police_gezeigt",
  policeKlick: "wa_police_klick",
  policeSpaeter: "seite_police_spaeter",
  wa: "wa_updates_klick",
  kalender: "kalender_klick",
} as const;
export type AbschlussZahlen = Record<keyof typeof ABSCHLUSS_MERKER, number>;

export function abschlussAuswertung(merker: VorabMerker[]): AbschlussZahlen {
  const je = (kind: string) => new Set(merker.filter((m) => m.kind === kind).map((m) => m.appointmentId)).size;
  return Object.fromEntries(Object.entries(ABSCHLUSS_MERKER).map(([k, kind]) => [k, je(kind)])) as AbschlussZahlen;
}

/**
 * Schritt „Zusage“ nach dem Komplettcheck (Ole, 20.12.2026, lib/termin-zusage.ts): gezeigt, „Ich bin dabei“, Ort je Antwort
 * (art: zuhause | buero | unterwegs) und Erscheinensquote der Termine mit Zusage gegen gezeigt, aber ohne Zusage.
 */
export const ZUSAGE_MERKER = { gezeigt: "seite_zusage_gezeigt", ja: "seite_zusage_ja", ort: "seite_zusage_ort" } as const;
export type ErschienenZahl = { erschienen: number; nichtErschienen: number };
export type ZusageZahlen = { gezeigt: number; ja: number; ort: Record<string, number>; mitZusage: ErschienenZahl; ohneZusage: ErschienenZahl };

export function zusageAuswertung(merker: VorabMerker[], termine: VorabTermin[], now: Date): ZusageZahlen {
  const ids = (kind: string) => new Set(merker.filter((m) => m.kind === kind).map((m) => m.appointmentId));
  const gezeigt = ids(ZUSAGE_MERKER.gezeigt);
  const ja = ids(ZUSAGE_MERKER.ja);
  // Ort: letzte Wahl je Termin
  const ortJe = new Map<string, string>();
  for (const m of merker) if (m.kind === ZUSAGE_MERKER.ort && m.art) ortJe.set(m.appointmentId, m.art);
  const ort: Record<string, number> = {};
  for (const o of ortJe.values()) ort[o] = (ort[o] ?? 0) + 1;
  const tById = new Map(termine.map((t) => [t.id, t]));
  const mitZusage: ErschienenZahl = { erschienen: 0, nichtErschienen: 0 };
  const ohneZusage: ErschienenZahl = { erschienen: 0, nichtErschienen: 0 };
  for (const id of new Set([...gezeigt, ...ja])) {
    const t = tById.get(id);
    if (!t || t.startsAt.getTime() >= now.getTime()) continue;
    const e = erschienen(t);
    if (e === null) continue;
    const z = ja.has(id) ? mitZusage : ohneZusage;
    if (e) z.erschienen++;
    else z.nichtErschienen++;
  }
  return { gezeigt: gezeigt.size, ja: ja.size, ort, mitZusage, ohneZusage };
}

export const quote = (a: number, b: number): number | null => (b > 0 ? a / b : null);

/**
 * Laden: Merker der letzten `tage` Tage (ohne Testkunden) und die Termine dazu. Merker aus dem Chat (interne Nachrichten)
 * und von Terminen ohne Chat (TerminMerker).
 */
export async function loadVorabAuswertung(tage = 60, now = new Date()): Promise<VorabWeg[] & { worum?: WorumZahlen; abschluss?: AbschlussZahlen; zusage?: ZusageZahlen }> {
  const { prisma } = await import("@/lib/prisma");
  const seit = new Date(now.getTime() - tage * 86_400_000);
  const kinds = [...Object.values(MERKER), ...Object.values(WORUM_MERKER), ...Object.values(ABSCHLUSS_MERKER), ...Object.values(ZUSAGE_MERKER)];
  const [rows, ohneChat] = await Promise.all([
    prisma.message.findMany({
      where: { direction: "internal", createdAt: { gte: seit }, kind: { in: kinds }, conversation: { customer: { isTest: false } } },
      select: { kind: true, body: true },
      take: 50_000,
    }),
    prisma.terminMerker
      .findMany({ where: { createdAt: { gte: seit }, kind: { in: kinds }, appointment: { customer: { isTest: false } } }, select: { kind: true, body: true }, take: 50_000 })
      .catch(() => [] as { kind: string; body: string }[]),
  ]);
  const merker: (VorabMerker & { produkt?: string | null })[] = [...rows, ...ohneChat].flatMap((r) => {
    try {
      const d = JSON.parse(r.body ?? "{}") as { appointmentId?: unknown; art?: unknown; produkt?: unknown };
      return typeof d.appointmentId === "string"
        ? [{ kind: r.kind ?? "", appointmentId: d.appointmentId, art: typeof d.art === "string" ? d.art : null, produkt: typeof d.produkt === "string" ? d.produkt : null }]
        : [];
    } catch {
      return [];
    }
  });
  const ids = [...new Set(merker.map((m) => m.appointmentId))];
  const termine = ids.length ? await prisma.appointment.findMany({ where: { id: { in: ids } }, select: { id: true, status: true, attendance: true, startsAt: true } }) : [];
  return Object.assign(vorabAuswertung(merker, termine, now), { worum: worumAuswertung(merker), abschluss: abschlussAuswertung(merker), zusage: zusageAuswertung(merker, termine, now) });
}
