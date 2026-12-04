-- Neuigkeit (Ole, 04.12.2026): Lead-Bestellung nach fehlgeschlagener Abbuchung per Karte oder Überweisung bezahlen.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0412_zahlung_alternativ', 'Lead-Bestellung: per Karte oder Überweisung bezahlen',
 'Klappt die Abbuchung einer Lead-Bestellung nicht, bezahlen Sie sie unter **Leads bestellen** direkt per Karte oder per Überweisung. Sobald die Zahlung da ist, startet die Lieferung.',
 'verbessert', 'alle', '2026-12-04 12:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
