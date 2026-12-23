-- Ole, 23.12.2026:
-- 1) „Stoppe die Erinnerungsmails an die Einrichtung bei Valtureon“: Tag 1/3/7 als schon gesendet markieren
--    (lib/selbst-einrichtung.ts runSetupReminders sendet je Tag nur einmal).
UPDATE "Onboarding"
SET "setupReminders" = '{"1":"2026-12-23T13:00:00.000Z","3":"2026-12-23T13:00:00.000Z","7":"2026-12-23T13:00:00.000Z"}'::jsonb,
    "lastReminderAt" = now()
WHERE "customerId" = 'cmxyp00o717j65prypg44kya9';

-- 2) Heinrich von Kleist: „bis zum 22.01. keine Leads aus dem PLZ-Bereich 80000-85999, der Makler macht Urlaub“.
--    Bezug „HvK München“ erst ab 23.01.2027 00:00 Berlin wieder beliefern (lib/ppl/engine.ts: startDate in der Zukunft
--    = keine Lieferung). Danach läuft er von selbst weiter.
UPDATE "LeadSubscription"
SET "startDate" = '2027-01-22T23:00:00.000Z', "updatedAt" = now()
WHERE "id" = 'cmwju3svq0rn55onvi8gxpp9b' AND "customerId" = 'cmrnjzme3qqng1mp3x6ntzde2';
