-- Mehrere Produkte in der ersten Bestellung eines Angebots (Ole, 04.12.2026): weitere Lead-Produkte neben
-- pplProductKey/pplLabel/pplPrice/pplQuantity. Additiv, alte Angebote bleiben unverändert (NULL = nur ein Produkt).
ALTER TABLE "Offer" ADD COLUMN "pplWeitere" JSONB;
