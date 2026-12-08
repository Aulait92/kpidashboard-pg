-- Neuigkeit (Ole, 08.12.2026): WhatsApp-Vorlagen nennen den zuständigen Berater statt immer den Inhaber (Berater als
-- Meta-Platzhalter, templates.ts BERATER_PLATZHALTER_AB). Dritte Neuigkeit dieser Woche (Wochenlimit 3).
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0812_vorlagen_berater', 'WhatsApp nennt den zuständigen Berater',
 'Automatische WhatsApp-Nachrichten wie Terminbestätigung, Verschiebung und Nachfassen nennen jetzt die Person, die den Kontakt betreut, statt immer den Inhaber. Ist niemand zugeteilt, steht wie bisher der Inhaber darin.',
 'verbessert', 'software', '2026-12-08 14:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
