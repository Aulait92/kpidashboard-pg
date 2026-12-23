-- Marco Rutsch (23.12.2026): Leads wieder direkt in Pipedrive, die E-Mail je Lead läuft zusätzlich weiter
-- (deliveryEmail bleibt; lib/ppl/delivery.ts schickt bei Pipedrive zusätzlich die Lead-Mail).
UPDATE "LeadSubscription" SET "delivery" = 'pipedrive', "updatedAt" = now()
WHERE "id" = 'cmwju3sxb0rna5onvu1f2v63k' AND "customerId" = 'cmrb8j37nadmp1mobdj0mhuvt' AND "deliveryEmail" IS NOT NULL;
