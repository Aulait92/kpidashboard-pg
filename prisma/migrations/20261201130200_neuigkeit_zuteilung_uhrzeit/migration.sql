-- Neuigkeit (Ole, 01.12.2026): Inhaber teilen neue Leads im Team nach Uhrzeit und Wochentag zu.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0112_zuteilung_uhrzeit', 'Leads im Team nach Uhrzeit verteilen',
 'Legen Sie fest, wer im Team neue Leads zu welcher Uhrzeit bekommt, zum Beispiel vormittags Ihre Beraterin und am Wochenende Ihr Berater. Ist die Person abwesend, gehen Leads wie gewohnt reihum: **Einstellungen → Team → Zuteilung nach Uhrzeit**.',
 'neu', 'software', '2026-12-01 12:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
