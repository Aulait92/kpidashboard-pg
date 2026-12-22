-- Neuigkeit (Ole, 22.12.2026): Kranken, BU und Leben kein Einrichtungsschritt mehr, Zustimmung bei der ersten Police.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_gesundheit_erste_police', 'Kranken, BU und Leben: Zustimmung erst, wenn Sie sie brauchen',
 E'Die Einrichtung ist einen Schritt kürzer. Schickt Ihnen ein Lead zum ersten Mal eine Kranken-, BU- oder Lebens-Police, fragt die App Sie direkt im Chat, ob Ihr Assistent solche Unterlagen annehmen darf. Jederzeit einschalten können Sie es unter **Einstellungen → Datenschutz**.',
 'verbessert', 'software', now(), NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
