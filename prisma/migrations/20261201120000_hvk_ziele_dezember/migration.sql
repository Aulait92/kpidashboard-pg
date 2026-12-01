-- Ole, 01.12.2026: PPL-Monatsziele Dezember wieder volle Monatswerte (November waren Restziele).
-- HvK München 15, HvK Stuttgart/Karlsruhe 30. Dennis Müller und Daniel Seidel bleiben (einmalige Storno-Nachlieferung,
-- 5 und 9); Edris, HvK Frankfurt und HvK Freiburg unverändert.
UPDATE "LeadSubscription" SET "goal" = 15, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'cmwju3svq0rn55onvi8gxpp9b' AND "period" = 'month';
UPDATE "LeadSubscription" SET "goal" = 30, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'cmwju3sxi0rnb5onv190s6f8v' AND "period" = 'month';
