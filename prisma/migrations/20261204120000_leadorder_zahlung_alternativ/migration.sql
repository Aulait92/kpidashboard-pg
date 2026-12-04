-- Ole, 04.12.2026 (Fall Kuhn): Lead-Bestellung mit fehlgeschlagener Abbuchung per Karte oder Überweisung bezahlen.
ALTER TABLE "LeadOrder" ADD COLUMN IF NOT EXISTS "invoiceNumber" TEXT;
ALTER TABLE "LeadOrder" ADD COLUMN IF NOT EXISTS "invoiceUrl" TEXT;
ALTER TABLE "LeadOrder" ADD COLUMN IF NOT EXISTS "invoiceTotal" DECIMAL(10,2);
ALTER TABLE "LeadOrder" ADD COLUMN IF NOT EXISTS "zahlungHinweisAt" TIMESTAMP(3);
