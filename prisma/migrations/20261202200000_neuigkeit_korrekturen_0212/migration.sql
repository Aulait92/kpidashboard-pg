-- Neuigkeit (Wochentest 02.12.2026): Korrekturen Wachstum, Kontakte-Zeitraum und Startkarte in einem Eintrag. Kein Push.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0212_korrekturen', 'Zahlen und Kontakte passen zusammen',
 'Auf **Wachstum** zählen Neue Kunden, Trichter und Team jetzt dieselben Abschlüsse. Unter **Kontakte** gilt der gewählte Zeitraum für die Liste und alle Zähler, ältere wartende Kontakte zeigt ein Hinweis mit Link. Die Startkarte auf **Heute** zeigt nach dem Starttag kein vergangenes Datum mehr.',
 'behoben', 'alle', '2026-12-02 20:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
