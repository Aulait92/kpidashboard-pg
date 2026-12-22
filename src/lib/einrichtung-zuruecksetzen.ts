// „Einrichtung zurücksetzen“ (Ole, 19.12.2026): nur für interne Testkunden (Customer.plan "internal", gesetzt über
// „Als Testkunde markieren“ in der Kundenakte). Zweck: die Einrichtung (/buyer/einrichtung, lib/einrichtung-ablauf.ts)
// noch einmal von vorne durchgehen, z. B. im Konto „Agentur Peter Pan“.
//
// Zurückgesetzt wird alles, was der Ablauf als erledigt wertet (lib/onboarding.ts onboardingChecklist, customerExtras):
//   Angaben (questionnaire, questionnaireAt, bestätigte Fragen), Ansprache (Standard „sie“), Termine vor Ort (aus),
//   Provisionen (eigene Sätze, provisionCheckedAt), Erstinformation (Pflichtangaben, Bestätigung, eigenes PDF; Adresse
//   bleibt), Maklervollmacht, Service-Mails (Standardablauf), Kranken/BU/Leben (Zustimmung, „Später“-Zähler),
//   Beratungsdokumentation, App (übersprungen, App-Anmeldung, Geräte für Mitteilungen), Überspringen der Selbst-Schritte
//   und der Livegang (sonst gelten Service-Mails, Beratungsdoku und Maklervollmacht als erledigt).
// Bleibt: Vorausfüllquellen (websiteInfo, Impressum), Verbindungen und ihre Haken (Meta, WhatsApp, Kalender, Postfach,
// mailFeaturesOff), Leads, Nachrichten, Nachweise (PolicenNachweis), Kennzeichen isTest/policenIntern.
// Vorher-Werte stehen im Änderungsprotokoll (einrichtung.zurueckgesetzt), damit sich alles wiederherstellen lässt.

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { SELBST_KEYS } from "@/lib/einrichtung-ablauf";

/** Nur interne Testkunden (Kennzeichnung wie „Als Testkunde markieren“). */
export const darfZuruecksetzen = (c: { plan?: string | null } | null | undefined) => c?.plan === "internal";

/** Überspringen-Einträge der Selbst-Schritte (dazu frühere Schritte, z. B. Kranken/BU/Leben bis 22.12.2026) fallen weg, die übrigen bleiben. */
const SELBST_SKIPS = new Set<string>([...SELBST_KEYS, "assistent", "einwaende", "policenGesundheit"]);

export function skipsOhneSelbst(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rest = Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([k]) => !SELBST_SKIPS.has(k)));
  return Object.keys(rest).length ? rest : null;
}

/** Erstinformation ohne Pflichtangaben und Bestätigung (Token, also die Adresse für Leads, bleibt). */
export const ERSTINFO_LEER = {
  registerNummer: null,
  statusAt: null,
  name: null,
  anrede: null,
  firma: null,
  anschrift: null,
  telefon: null,
  email: null,
  versicherer: [],
  erlaubnis: null,
  beratung: true,
  beteiligungen: null,
  verguetung: [],
  zuwendungen: false,
  ihk: null,
  bestaetigtAt: null,
  url: null,
  fileName: null,
  contentType: null,
  size: null,
  data: null,
} satisfies Prisma.ErstinformationUpdateInput;

/** Felder am Kunden, die der Ablauf als erledigt wertet (dazu provisionRates und mailAblauf auf leer). */
export const KUNDE_LEER = {
  provisionCheckedAt: null,
  vollmachtVersand: null,
  policenAvvZugestimmtAt: null,
  policenAvvVersion: null,
  policenAvvUserId: null,
  policenAvvSpaeter: 0,
  policenGesundheitWartetAt: null,
  policenGesundheitWartetLeadId: null,
  beratungsdokuAn: false,
  beratungsdokuAnAt: null,
  beratungsdokuGefragtAt: null,
} satisfies Prisma.CustomerUpdateInput;

export type ZuruecksetzenErgebnis =
  | { ok: true; offen: number; gesamt: number; nochErledigt: string[] }
  | { ok: false; error: string };

export async function einrichtungZuruecksetzen(customerId: string, actor: { id: string | null; email?: string | null }): Promise<ZuruecksetzenErgebnis> {
  const c = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      name: true,
      plan: true,
      leadAddress: true,
      provisionCheckedAt: true,
      provisionRates: true,
      vollmachtVersand: true,
      mailAblauf: true,
      policenAvvZugestimmtAt: true,
      policenAvvVersion: true,
      beratungsdokuAn: true,
      onboarding: { select: { id: true, liveAt: true, status: true, stepSkips: true, questionnaire: true, questionnaireAt: true, appSkippedAt: true } },
    },
  });
  if (!c) return { ok: false, error: "Kunde nicht gefunden." };
  // Hart geprüft: nie bei echten Kunden
  if (!darfZuruecksetzen(c)) return { ok: false, error: "Nur für interne Testkunden. Bitte zuerst als Testkunde markieren." };
  const ob = c.onboarding;
  if (!ob) return { ok: false, error: "Kein Onboarding für diesen Kunden." };
  const buyer = await prisma.user.findMany({ where: { customerId, role: "BUYER" }, select: { id: true } });
  const ids = buyer.map((u) => u.id);
  const nullJson = Prisma.DbNull;

  await prisma.$transaction([
    prisma.onboarding.update({
      where: { id: ob.id },
      data: {
        questionnaire: nullJson,
        questionnaireAt: null,
        appSkippedAt: null,
        stepSkips: (skipsOhneSelbst(ob.stepSkips) as Prisma.InputJsonValue | null) ?? nullJson,
        liveAt: null,
        status: ob.status === "cancelled" ? ob.status : "running",
      },
    }),
    prisma.customer.update({ where: { id: customerId }, data: { ...KUNDE_LEER, provisionRates: nullJson, mailAblauf: nullJson } }),
    prisma.erstinformation.updateMany({ where: { customerId }, data: ERSTINFO_LEER }),
    prisma.agentConfig.updateMany({ where: { customerId }, data: { allowPhone: true, allowOnsite: false } }),
    prisma.user.updateMany({ where: { id: { in: ids } }, data: { appLoginAt: null } }),
    prisma.deviceToken.deleteMany({ where: { userId: { in: ids } } }),
    prisma.pushSubscription.deleteMany({ where: { userId: { in: ids } } }),
  ]);
  // Ansprache auf den Standard „sie“, Vorlagen ziehen mit (wie in der Einrichtung)
  if (c.leadAddress !== "sie") {
    await prisma.customer.update({ where: { id: customerId }, data: { leadAddress: "sie" } });
    await (await import("@/lib/mail/vorlagen")).vorlagenAufAnsprache(customerId, "sie").catch(() => 0);
  }

  const danach = await stand(customerId);
  await audit("einrichtung.zurueckgesetzt", {
    entity: "Customer",
    entityId: customerId,
    customerId,
    details: {
      vorher: {
        liveAt: ob.liveAt?.toISOString() ?? null,
        status: ob.status,
        questionnaireAt: ob.questionnaireAt?.toISOString() ?? null,
        questionnaire: ob.questionnaire ?? null,
        stepSkips: ob.stepSkips ?? null,
        appSkippedAt: ob.appSkippedAt?.toISOString() ?? null,
        leadAddress: c.leadAddress,
        provisionCheckedAt: c.provisionCheckedAt?.toISOString() ?? null,
        provisionRates: c.provisionRates ?? null,
        vollmachtVersand: c.vollmachtVersand,
        mailAblauf: c.mailAblauf ?? null,
        policenAvvZugestimmtAt: c.policenAvvZugestimmtAt?.toISOString() ?? null,
        policenAvvVersion: c.policenAvvVersion,
        beratungsdokuAn: c.beratungsdokuAn,
      },
      nachher: danach,
    },
    actor: { id: actor.id, email: actor.email ?? null, role: "ADMIN" },
  });
  return { ok: true, ...danach };
}

/** Stand der Selbst-Schritte danach (was trotzdem noch als erledigt gilt, z. B. internes Konto bei Kranken/BU/Leben). */
async function stand(customerId: string) {
  const { loadOnboarding, onboardingChecklist, customerExtras, customerSetupProgress } = await import("@/lib/onboarding");
  const { einrichtungGruppen } = await import("@/lib/einrichtung-ablauf");
  const ob = await loadOnboarding({ customerId });
  if (!ob) return { offen: 0, gesamt: 0, nochErledigt: [] as string[] };
  const offer = ob.offerId ? await prisma.offer.findUnique({ where: { id: ob.offerId }, select: { paymentStatus: true, paidAt: true, isTest: true } }) : null;
  const p = customerSetupProgress(onboardingChecklist(ob, offer), await customerExtras(customerId));
  const { selbst } = einrichtungGruppen(p.steps.map((s) => ({ key: s.key, done: s.done })));
  return { offen: selbst.filter((s) => !s.done).length, gesamt: selbst.length, nochErledigt: selbst.filter((s) => s.done).map((s) => s.key) };
}
