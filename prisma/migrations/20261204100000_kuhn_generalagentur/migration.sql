-- Ole, 04.12.2026: Kunde heißt „Signal Iduna Generalagentur Manfred Kuhn“ statt „… Generalvertretung …“.
-- Kundenname, Partnerliste (Customer.partnerFirma), Erstinformation und Vertriebskontakt; angenommene Angebote bleiben
-- als Vertragsstand unverändert.
UPDATE "Customer" SET "name" = REPLACE("name", 'Generalvertretung', 'Generalagentur')
  WHERE "id" = 'cmx3c5n0913075oqsyouvfeon' AND "name" LIKE '%Generalvertretung%';
UPDATE "Customer" SET "partnerFirma" = REPLACE("partnerFirma", 'Generalvertretung', 'Generalagentur')
  WHERE "id" = 'cmx3c5n0913075oqsyouvfeon' AND "partnerFirma" LIKE '%Generalvertretung%';
UPDATE "Erstinformation" SET "firma" = REPLACE("firma", 'Generalvertretung', 'Generalagentur')
  WHERE "customerId" = 'cmx3c5n0913075oqsyouvfeon' AND "firma" LIKE '%Generalvertretung%';
UPDATE "SalesContact" SET "name" = REPLACE("name", 'Generalvertretung', 'Generalagentur')
  WHERE "customerId" = 'cmx3c5n0913075oqsyouvfeon' AND "name" LIKE '%Generalvertretung%';
