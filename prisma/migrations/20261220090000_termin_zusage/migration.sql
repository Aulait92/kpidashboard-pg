-- Zusage auf der Erfolgsseite der Buchung und persönliche Nachricht am Termintag (Ole, 20.12.2026). Nur additiv.
-- zugesagtAt: Lead hat „Ich bin dabei“ getippt; zusageOrt: zuhause | buero | unterwegs; morgenNachrichtAt: Nachricht am
-- Termintag morgens beansprucht bzw. gesendet (einmal je Termin).
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "zugesagtAt" TIMESTAMP(3);
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "zusageOrt" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "morgenNachrichtAt" TIMESTAMP(3);
