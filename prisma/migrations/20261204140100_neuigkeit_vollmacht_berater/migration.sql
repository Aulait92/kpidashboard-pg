-- Neuigkeit (Ole, 04.12.2026): Vollmacht-Nachricht per WhatsApp mit dem Namen des zuständigen Beraters, nicht zugestellte
-- Nachricht in der Karte mit dem Weg per E-Mail.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0412_vollmacht_berater', 'Maklervollmacht per WhatsApp mit dem Namen des Beraters',
 'In der WhatsApp-Nachricht mit dem Vollmacht-Link steht jetzt der Name des zuständigen Beraters. Kommt die Nachricht nicht an, zeigt **Kontakt → Maklervollmacht** das an und Sie senden die Vollmacht mit einem Klick per E-Mail.',
 'verbessert', 'software', '2026-12-04 14:15:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
