-- Ole, 21.12.2026: „Stoppe die kostenlosen Leads für CL Capital Living und parke sie erstmal.“
-- Bezug „Katzen über 4 Jahre (kostenlos)“ pausieren; Katzen-Leads ohne anderen Bezug werden dadurch geparkt
-- (lib/ppl/engine.ts: inaktive Bezüge bekommen nichts). Wieder einschalten: Admin › Pay-per-Lead › Bezug › aktiv.
UPDATE "LeadSubscription" SET "active" = false, "updatedAt" = now()
WHERE "id" = 'ppl_cl_katze_ueber4' AND "customerId" = 'cmwug7vka0v085opnko0i1gn3';
