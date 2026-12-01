// Diagnose „ppl-pipedrive“ (lesend, ohne Token): /api/ops/diagnose?q=ppl-pipedrive[&kunde=<id>]
// Verbindungen (Pipeline, Stufen, Webhook, Stand), Bezüge mit Lieferung Pipedrive, Lieferstand, letzte Fehler,
// Reklamationen und geparkte Leads mit Altersgrund (lib/ppl/tieralter.ts).
import { prisma } from "@/lib/prisma";

export async function pplPipedriveDiagnose(p: URLSearchParams) {
  const kunde = p.get("kunde") || undefined;
  const [verbindungen, bezuege, stand, fehler, reklamiert, geparkt] = await Promise.all([
    prisma.pipedriveVerbindung.findMany({
      where: kunde ? { customerId: kunde } : {},
      select: {
        customerId: true, domain: true, pipelinePrefix: true, pipelineId: true, pipelineName: true, stageNeuName: true, stageNeuId: true,
        stageReklamationName: true, stageReklamationId: true, webhookId: true, status: true, fehler: true, getestetAt: true, abgleichAt: true, createdAt: true,
      },
    }),
    prisma.leadSubscription.findMany({
      where: { OR: [{ delivery: "pipedrive" }, { tierAlterBis: { not: null } }, { tierAlterUeber: { not: null } }], ...(kunde ? { customerId: kunde } : {}) },
      select: {
        id: true, customerId: true, customer: { select: { name: true } }, productKey: true, label: true, active: true, period: true, goal: true, price: true,
        delivery: true, tagesLimit: true, tierAlterBis: true, tierAlterUeber: true, freiLeads: true, stornoErsatz: true, stornoReasons: true,
      },
    }),
    prisma.pipedriveLieferung.groupBy({ by: ["customerId", "status"], where: kunde ? { customerId: kunde } : {}, _count: { _all: true } }),
    prisma.pipedriveLieferung.findMany({ where: { status: { in: ["fehler", "aufgegeben"] }, ...(kunde ? { customerId: kunde } : {}) }, orderBy: { updatedAt: "desc" }, take: 20, select: { leadId: true, customerId: true, status: true, versuche: true, fehler: true, naechsterVersuch: true, gemeldetAt: true } }),
    prisma.pipedriveLieferung.findMany({ where: { reklamiertAt: { not: null }, ...(kunde ? { customerId: kunde } : {}) }, orderBy: { reklamiertAt: "desc" }, take: 20, select: { leadId: true, dealId: true, reklamiertAt: true, lead: { select: { stornoState: true, ersatz: { select: { id: true } } } } } }),
    prisma.poolLead.groupBy({ by: ["productKey", "reason"], where: { status: "parked", reason: { contains: "Alter" } }, _count: { _all: true } }),
  ]);
  return {
    verbindungen,
    bezuege: bezuege.map((b) => ({ ...b, kunde: b.customer.name, customer: undefined, price: Number(b.price) })),
    stand,
    fehler,
    reklamiert: reklamiert.map((r) => ({ leadId: r.leadId, dealId: r.dealId, reklamiertAt: r.reklamiertAt, storno: r.lead.stornoState, ersatzGeliefert: !!r.lead.ersatz })),
    geparktAlter: geparkt,
    pplFormulare: await prisma.leadSource.findMany({ where: { pplPool: true }, select: { formId: true, formName: true, productKey: true, active: true, lastLeadAt: true, lastConsentState: true } }),
  };
}
