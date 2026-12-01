-- Leads selbst übernehmen (Ole, 01.12.2026): Berater teilen sich Leads selbst zu. Additiv, Standard an.
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "leadsSelbstZiehen" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "leadsFremdUebernahme" TEXT NOT NULL DEFAULT 'bestaetigen';
