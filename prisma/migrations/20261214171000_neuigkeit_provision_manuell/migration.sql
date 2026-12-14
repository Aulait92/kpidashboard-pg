-- Neuigkeit (Ole, 14.12.2026): Provision laut Abrechnung am Vertrag eintragen (statt Schätzung). Erste Neuigkeit dieser Woche.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_1412_provision_manuell', 'Provision laut Abrechnung eintragen',
 'Beim Abschluss können Sie jetzt die echte Provision und die Bestandsprovision in Euro eintragen: im Kontakt beim Vertrag auf **Bearbeiten**, dann **Provision laut Abrechnung**. Diese Werte gelten überall statt der Schätzung.',
 'neu', 'software', '2026-12-14 17:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
