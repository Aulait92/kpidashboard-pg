-- Neuigkeit (Ole, 19.12.2026): Wochenzusammenfassung, weil diese Woche schon 3 Neuigkeiten erschienen sind. Kranken/BU/Leben
-- ohne Zwei-Faktor einschalten, Impressum automatisch von der Webseite, Pflichtangaben der Erstinformation per Tipp ändern.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_kw51_kleinere', 'Kleinere Verbesserungen dieser Woche',
 E'Kranken, BU und Leben schalten Sie jetzt mit einem Tipp ein, ohne vorher die Zwei-Faktor-Anmeldung einzurichten. Die brauchen Sie erst, wenn Sie eine Unterlage öffnen.\n\nIn der **Einrichtung** holt die App Ihr Impressum selbst von Ihrer Webseite und füllt Ihre Angaben damit vor. Es reicht, Ihre Webseite einzutippen.\n\nBei der Erstinformation ändern Sie Beratung, Vergütung und die übrigen Angaben direkt mit einem Tipp auf die jeweilige Zeile.',
 'verbessert', 'software', now(), NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
