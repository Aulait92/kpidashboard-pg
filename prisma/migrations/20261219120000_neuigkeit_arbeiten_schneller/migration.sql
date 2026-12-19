-- Neuigkeit (Ole, 19.12.2026, „Feinschliff dann live“): aufgeräumte Startseite, Ergebnis-Frage im Kontakt, Filter in Kontakte. Zweite Neuigkeit dieser Woche.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_1912_arbeiten_schneller', 'Schneller durch Ihren Tag',
 'Auf **Heute** steht jeder Kontakt nur noch einmal, das Dringendste oben, und jede Zeile hat einen klaren Knopf. Nach einem Termin fragt der Kontakt oben **Wie lief der Termin?**, ein Tipp genügt. In **Kontakte** finden Sie Zeitraum und verlorene Kontakte jetzt unter **Filter**.',
 'verbessert', 'software', '2026-12-19 12:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
