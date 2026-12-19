-- Ersatzkette für Termin-Nachrichten (Ole, 19.12.2026, Fall Barg): „kein WhatsApp“ je Nummer statt je Lead und je
-- Termin-Nachricht ein Eintrag für den Ersatz per E-Mail bzw. SMS (kein Doppelversand, SMS-Zählung je Kunde). Nur additiv.
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "waUnavailablePhone" TEXT;

CREATE TABLE IF NOT EXISTS "TerminErsatz" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "leadId" TEXT,
    "art" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "grund" TEXT,
    "mailStatus" TEXT,
    "mailAt" TIMESTAMP(3),
    "smsStatus" TEXT,
    "smsAt" TIMESTAMP(3),
    "smsId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TerminErsatz_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "TerminErsatz_appointmentId_art_startsAt_key" ON "TerminErsatz"("appointmentId", "art", "startsAt");
CREATE INDEX IF NOT EXISTS "TerminErsatz_customerId_smsAt_idx" ON "TerminErsatz"("customerId", "smsAt");
