-- Ole, 01.12.2026: Bezug Marco Rutsch (TKV Katze, Pipedrive) und CL „Katzen über 4 Jahre (kostenlos)“ einschalten.
-- Ole trägt den Pipedrive-Schlüssel für Marco ein; ohne Verbindung liefert der Bezug nichts (Grund „Pipedrive nicht verbunden“).
UPDATE "LeadSubscription" SET "active" = true, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" IN ('cmwju3sxb0rna5onvu1f2v63k', 'ppl_cl_katze_ueber4') AND "active" = false;
