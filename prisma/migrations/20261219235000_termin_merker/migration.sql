-- Fragen auf der Buchungsseite auch ohne WhatsApp-Chat (Ole, 19.12.2026): Merker der Strecke am Termin. Nur additiv.
CREATE TABLE IF NOT EXISTS "TerminMerker" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TerminMerker_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "TerminMerker_appointmentId_createdAt_idx" ON "TerminMerker"("appointmentId", "createdAt");
CREATE INDEX IF NOT EXISTS "TerminMerker_kind_createdAt_idx" ON "TerminMerker"("kind", "createdAt");
DO $$ BEGIN
  ALTER TABLE "TerminMerker" ADD CONSTRAINT "TerminMerker_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
