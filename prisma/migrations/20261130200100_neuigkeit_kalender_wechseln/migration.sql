-- Neuigkeit (30.11.2026, Berater trennen und wechseln den über ihr Konto verbundenen Kalender der Agentur selbst). Kein Push.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_3011_kalender_wechseln', 'Kalender selbst wechseln',
 'Läuft der Kalender der Agentur über Ihr Konto, können Sie ihn jetzt auch als Beraterin oder Berater selbst trennen und neu verbinden, zum Beispiel von Google zu Outlook: **Einstellungen → Mein Kalender**. Buchungslink und gebuchte Termine bleiben dabei erhalten.',
 'verbessert', 'software', '2026-11-30 19:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
