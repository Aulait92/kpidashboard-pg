-- Storno-Standard (Ole, 23.12.2026: „so muss das standardmäßig immer hinterlegt sein“, „Reklamationen automatisch
-- anerkennen auch standardmäßig ein“): bezahlte Bezüge ohne Storno-Fenster bekommen 7 Tage, die vier Standardgründe
-- und automatische Anerkennung. Bezüge mit eigenem Storno-Fenster und kostenlose Bezüge (Preis 0) bleiben unverändert.
UPDATE "LeadSubscription"
SET "stornoDays" = 7,
    "stornoReasons" = CASE WHEN cardinality("stornoReasons") = 0
      THEN ARRAY['Kontaktdaten falsch', 'Spaßanfrage', 'Im Versicherungsvertrieb tätig', 'Wohnsitz im Ausland']::text[]
      ELSE "stornoReasons" END,
    "stornoAutoApprove" = true,
    "updatedAt" = now()
WHERE "stornoDays" IS NULL AND "price" > 0;
