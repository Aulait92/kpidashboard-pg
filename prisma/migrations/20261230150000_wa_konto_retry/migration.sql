-- Neuer Versuch nach vorübergehendem Kontofehler (Ole, 30.12.2026, Fall Valtureon, lib/whatsapp/konto-retry.ts): Das
-- Erstanschreiben bzw. die Terminbestätigung scheiterte an einem Konto- bzw. Limitfehler bei Meta (z. B. 131031 „Business
-- Account locked“). Der WhatsApp-Cron versucht es bis 72 Stunden nach Eingang alle 2 Stunden erneut (Mo bis Sa 8 bis 20 Uhr).
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "waRetryUntil" TIMESTAMP(3);
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "waRetryAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "Lead_waRetryUntil_idx" ON "Lead"("waRetryUntil");

-- Abgleich: Leads der letzten 72 Stunden, deren Erstanschreiben bzw. Terminbestätigung an einem solchen Fehler scheiterte
-- (Fehler beim Senden im outreachStatus bzw. Zustellfehler aus dem Status-Webhook an der Nachricht), vormerken. Ob noch
-- gesendet wird (neuer Lead, keine Antwort, sonst mit Termin die Bestätigung), prüft der Cron vor jedem Versuch.
UPDATE "Lead" l
SET "waRetryUntil" = l."createdAt" + interval '72 hours'
WHERE l."erasedAt" IS NULL
  AND l."phone" IS NOT NULL
  AND l."waUnavailableAt" IS NULL
  AND l."waRetryUntil" IS NULL
  AND l."createdAt" > now() - interval '72 hours'
  AND (
    l."outreachStatus" ~ '^failed:.*(^|[^0-9])(131031|131042|131057|133010|130429|131056)([^0-9]|$)'
    OR EXISTS (
      SELECT 1
      FROM "Message" m
      JOIN "Conversation" c ON c."id" = m."conversationId"
      WHERE c."leadId" = l."id"
        AND m."direction" = 'outbound'
        AND m."createdAt" > now() - interval '72 hours'
        AND (m."purpose" LIKE 'outreach%' OR m."purpose" = 'booking_confirmation')
        AND m."errorCode" IN (131031, 131042, 131057, 133010, 130429, 131056)
    )
  );
