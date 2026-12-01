-- Ole, 30.11.2026: Agentur-Kalender (Google) von CL Capital Living trennen, damit Outlook verbunden werden kann
-- (Lisa Leinweber). Wie disconnectNativeCalendarAction: Tokens weg, Status pending; Termine und Buchungslink bleiben.
UPDATE "GoogleCalendarConnection"
SET "status" = 'pending', "accessTokenEnc" = NULL, "refreshTokenEnc" = NULL, "tokenExpiresAt" = NULL, "accountEmail" = NULL, "calendarId" = 'primary', "updatedAt" = CURRENT_TIMESTAMP
WHERE "customerId" = 'cmwug7vka0v085opnko0i1gn3' AND "provider" = 'google' AND "status" = 'connected';

INSERT INTO "AuditLog" ("id", "at", "actorRole", "action", "customerId", "entity", "details")
SELECT 'cl_kalender_trennen_2026_11_30', CURRENT_TIMESTAMP, 'system', 'calendar.disconnect', 'cmwug7vka0v085opnko0i1gn3', 'CalendarConnection', '{"quelle":"migration","grund":"Wechsel zu Outlook (Ole)"}'::jsonb
ON CONFLICT ("id") DO NOTHING;
