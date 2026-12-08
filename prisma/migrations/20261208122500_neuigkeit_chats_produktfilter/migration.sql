-- Neuigkeit (Ole, 08.12.2026): Produktfilter in den Chats wie bei den Kontakten.
INSERT INTO "ProductUpdate" ("id", "title", "body", "kind", "audience", "publishedAt", "pushedAt", "createdAt", "updatedAt") VALUES
('upd_0812_chats_produktfilter', 'Chats nach Produkt filtern',
 'Haben Sie mehrere Produkte, zeigen Sie unter **Nachrichten → Produkt** mit einem Tipp nur die Chats eines Produkts, zum Beispiel nur Kfz-Versicherung. Das klappt auch zusammen mit „Wartet auf Sie“ und der Suche.',
 'verbessert', 'software', '2026-12-08 12:25:00', NULL, now(), now())
ON CONFLICT ("id") DO NOTHING;
