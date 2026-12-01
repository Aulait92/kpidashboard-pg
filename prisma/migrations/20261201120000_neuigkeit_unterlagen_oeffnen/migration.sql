-- Neuigkeit (01.12.2026): Unterlagen vom Kunden ohne Zwei-Faktor-Login: Klick auf das Dokument führt zur Einrichtung.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0112_unterlagen_oeffnen', 'Unterlagen vom Kunden mit einem Klick öffnen',
 'Ist für Ihren Login noch kein Zwei-Faktor-Login eingerichtet, führt ein Klick auf ein Dokument jetzt direkt zur Einrichtung (etwa eine Minute) und danach zurück zu den Dokumenten: **Kontakt → Dokumente**.',
 'behoben', 'software', '2026-12-01 11:00:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
