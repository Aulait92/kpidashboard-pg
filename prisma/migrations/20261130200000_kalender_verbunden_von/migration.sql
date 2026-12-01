-- Wer hat den Agentur-Kalender verbunden (Ole, 30.11.2026): Berater dürfen einen über ihr Konto verbundenen
-- Kalender selbst trennen und wechseln. Additiv, kein Fremdschlüssel.
ALTER TABLE "GoogleCalendarConnection" ADD COLUMN IF NOT EXISTS "connectedByUserId" TEXT;
