-- Neuigkeit (Ole, 01.12.2026): Maklervollmacht nennt den Bearbeiter des Kontakts.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0112_vollmacht_bearbeiter', 'Maklervollmacht mit Ihrem Bearbeiter',
 'Maklervollmacht und Maklerauftrag nennen jetzt die Person aus Ihrem Team, die den Kontakt bearbeitet. Bevollmächtigt bleibt Ihr Unternehmen. Der Name kommt aus der Zuweisung im Kontakt.',
 'verbessert', 'software', '2026-12-01 14:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
