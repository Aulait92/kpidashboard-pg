-- Neuigkeit (Ole, 08.12.2026): Verlorene Kontakte in der Kontaktliste ausblenden.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0812_kontakte_ohne_verlorene', 'Kontakte ohne Verlorene',
 'Unter **Kontakte** sehen Sie jetzt nur offene Kontakte, verlorene (Kein Interesse, Disqualifiziert) sind ausgeblendet. Mit einem Tipp auf **Ohne Verlorene** blenden Sie sie wieder ein, unter **Verlorene → Nur verlorene zeigen** sehen Sie nur diese. Bei der Suche finden Sie weiterhin jeden Kontakt.',
 'verbessert', 'software', '2026-12-08 13:15:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
