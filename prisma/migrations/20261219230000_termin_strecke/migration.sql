-- Terminstrecke (Ole, 19.12.2026): Anrufnummer je Berater für Telefontermine, Nachricht „Nicht erreicht“ höchstens
-- einmal je Termin. Nur additiv.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "anrufnummer" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "nichtErreichtAt" TIMESTAMP(3);
