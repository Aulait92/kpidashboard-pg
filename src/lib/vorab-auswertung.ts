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

export const quote = (a: number, b: number): number | null => (b > 0 ? a / b : null);

/** Laden: Merker der letzten `tage` Tage (ohne Testkunden) und die Termine dazu. */
export async function loadVorabAuswertung(tage = 60, now = new Date()): Promise<VorabWeg[]> {
  const { prisma } = await import("@/lib/prisma");
  const seit = new Date(now.getTime() - tage * 86_400_000);
  const rows = await prisma.message.findMany({
    where: { direction: "internal", createdAt: { gte: seit }, kind: { in: Object.values(MERKER) }, conversation: { customer: { isTest: false } } },
    select: { kind: true, body: true },
    take: 50_000,
  });
  const merker: VorabMerker[] = rows.flatMap((r) => {
    try {
      const d = JSON.parse(r.body ?? "{}") as { appointmentId?: unknown; art?: unknown };
      return typeof d.appointmentId === "string" ? [{ kind: r.kind ?? "", appointmentId: d.appointmentId, art: typeof d.art === "string" ? d.art : null }] : [];
    } catch {
      return [];
    }
  });
  const ids = [...new Set(merker.map((m) => m.appointmentId))];
  const termine = ids.length ? await prisma.appointment.findMany({ where: { id: { in: ids } }, select: { id: true, status: true, attendance: true, startsAt: true } }) : [];
  return vorabAuswertung(merker, termine, now);
}
