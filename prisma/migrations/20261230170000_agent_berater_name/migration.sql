-- Berater gegenüber Leads (Ole, 30.12.2026): eigener Name und Anrede für den Assistenten und Nachrichten an Leads,
-- unabhängig von der Erstinformation (Pflichtangaben § 15 VersVermV bleiben unverändert). Additiv.
ALTER TABLE "AgentConfig" ADD COLUMN IF NOT EXISTS "beraterName" TEXT;
ALTER TABLE "AgentConfig" ADD COLUMN IF NOT EXISTS "beraterAnrede" TEXT;

-- Kunde Valtureon (cmxyp00o717j65prypg44kya9): Verkäufer ist Dennis Wendt, Vermittler laut Erstinformation bleibt Ingo Gritz.
UPDATE "AgentConfig"
SET "beraterName" = 'Dennis Wendt', "beraterAnrede" = 'Herr'
WHERE "customerId" = 'cmxyp00o717j65prypg44kya9' AND "beraterName" IS NULL;
