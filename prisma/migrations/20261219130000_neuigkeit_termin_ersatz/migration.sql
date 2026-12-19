-- Neuigkeit (Ole, 19.12.2026): Terminerinnerungen per E-Mail und SMS, wenn WhatsApp nicht geht. Dritte Neuigkeit dieser Woche.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_1912_termin_ersatz', 'Terminerinnerungen kommen auch ohne WhatsApp an',
 'Kann ein Kontakt keine WhatsApp empfangen, gehen Terminbestätigung und Erinnerungen automatisch per E-Mail raus und am Tag des Termins zusätzlich per SMS, mit Link zum Videoraum. Welcher Weg genutzt wurde, sehen Sie im **Verlauf des Kontakts**. Bucht ein Kontakt mit einer anderen Handynummer, gehen die Nachrichten an diese Nummer.',
 'verbessert', 'software', now(), NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
