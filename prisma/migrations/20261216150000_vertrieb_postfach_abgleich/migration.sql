-- Gesendete Mails aus dem verbundenen Postfach des Admins im Verlauf (Ole, 16.12.2026): Kennung der Mail im Postfach,
-- damit jede Mail nur einmal übernommen wird.
ALTER TABLE "SalesEmail" ADD COLUMN IF NOT EXISTS "postfachId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "SalesEmail_postfachId_key" ON "SalesEmail"("postfachId");
