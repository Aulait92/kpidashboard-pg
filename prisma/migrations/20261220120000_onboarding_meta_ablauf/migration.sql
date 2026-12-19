-- Geführter Ablauf „Meta-Konto freigeben“: Antworten und erledigte Bildschirme (additiv)
ALTER TABLE "Onboarding" ADD COLUMN IF NOT EXISTS "metaAblauf" JSONB;
