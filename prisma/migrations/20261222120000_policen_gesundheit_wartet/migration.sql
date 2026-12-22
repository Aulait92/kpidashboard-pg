-- Erste Police mit Gesundheitsbezug ohne Freigabe: Zustimmung im Moment der ersten Police (Ole, 22.12.2026)
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "policenGesundheitWartetAt" TIMESTAMP(3);
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "policenGesundheitWartetLeadId" TEXT;
