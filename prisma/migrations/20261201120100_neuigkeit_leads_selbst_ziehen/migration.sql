-- Neuigkeit (Ole, 01.12.2026): Berater im Team übernehmen freie Leads selbst („Mir zuteilen“).
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0112_leads_selbst_ziehen', 'Freie Leads selbst übernehmen',
 'Im Team teilen sich Beraterinnen und Berater freie Leads jetzt selbst zu: **Kontakte → Team-Leads → Mir zuteilen**. Als Inhaber legen Sie unter **Einstellungen → Team** fest, ob das erlaubt ist.',
 'neu', 'software', '2026-12-01 12:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
