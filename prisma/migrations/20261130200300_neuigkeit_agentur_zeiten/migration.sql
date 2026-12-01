-- Neuigkeit (Ole, 30.11.2026): Beraterin/Berater pflegt die Zeiten des Agentur-Kalenders, der über ihr Konto läuft.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_3011_agentur_zeiten', 'Zeiten der Agentur selbst einstellen',
 'Läuft der Kalender der Agentur über Ihr Konto, legen Sie als Beraterin oder Berater jetzt selbst fest, wann Leads Termine buchen dürfen, blockieren Zeiten und hinterlegen einen Kalender-Link: **Einstellungen → Mein Kalender**.',
 'verbessert', 'software', '2026-11-30 12:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
