-- Neuigkeit (Ole, 03.12.2026): klarer Stand je Versicherer nach der Unterschrift, WhatsApp zur Vollmacht ohne festen Namen.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0312_vollmacht_klarer', 'Maklervollmacht: klarer Stand je Versicherer',
 'Unter **Kontakt → Maklervollmacht** sehen Sie je Versicherer, ob Ihr Schreiben noch nicht gesendet ist oder seit wann es auf die Bestätigung der Gesellschaft wartet. Die WhatsApp-Nachricht mit dem Vollmacht-Link spricht für Ihr Team statt für eine feste Person.',
 'verbessert', 'software', '2026-12-03 09:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
